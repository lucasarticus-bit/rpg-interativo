(function (RPG) {
  'use strict';

  // Apoio as acoes que alteram o personagem.

  // character nao bloqueia mudancas durante um combate salvo como ativo: a tela bloqueia.
  function combatLock(db, ...characterIds) {
    const active = ((db && db.combat_encounters) || []).filter((e) => e.status === 'active');
    for (const encounter of active) {
      for (const id of characterIds) {
        const listed = (db.combat_participants || [])
          .some((p) => p.encounter_id === encounter.id && p.character_id === id);
        const inState = Boolean(encounter.state && encounter.state.participants && encounter.state.participants[id]);
        if (listed || inState) {
          const character = RPG.ui.format.find(db, 'characters', id);
          return `${character ? character.name : id} está em um combate ativo. Termine o combate para alterar o personagem.`;
        }
      }
    }
    return null;
  }

  // Ficha calculada ou o motivo de nao haver uma.
  function sheetOf(db, characterId) {
    if (!RPG.character || typeof RPG.character.derive !== 'function') {
      return { ok: false, reason: 'O módulo de personagem não está disponível nesta versão.' };
    }
    try {
      return { ok: true, sheet: RPG.character.derive(characterId, db) };
    } catch (error) {
      return { ok: false, reason: `Não foi possível calcular a ficha (${(error && error.message) || error}).` };
    }
  }

  // Motivo que a funcao de dominio daria agora (sem alterar nada), ou null.
  // As funcoes sao puras; o gerador usado aqui e descartado.
  function refusal(run) {
    const result = run(RPG.core.rng.seeded(0));
    return result.ok ? null : result.reason;
  }

  // Executa uma acao de dominio { ok, reason?, db } sobre o estado atual e salva.
  // options: { ids: personagens afetados, reason, success }
  async function perform(ctx, run, options) {
    const { ids, reason, success } = options || {};
    const db = ctx.store.db();
    const locked = combatLock(db, ...(ids || [ctx.characterId]));
    if (locked) {
      ctx.toast.error(locked);
      return { ok: false, reason: locked };
    }
    const result = run(db);
    if (!result.ok) {
      ctx.toast.result(result);
      return result;
    }
    if (options && options.before) options.before(result);
    const saved = await ctx.store.apply(result, reason || 'character');
    // Falha de gravacao ja aparece no aviso fixo; o estado continua valendo.
    if (!saved.ok && ctx.store.status() !== 'error') {
      ctx.toast.result(saved);
      return saved;
    }
    if (success) ctx.toast.success(typeof success === 'function' ? success(result) : success);
    return result;
  }

  // Diferencas visiveis entre duas fichas (impacto de equipar, usar etc.).
  function sheetChanges(db, before, after) {
    const changes = [];
    const compare = (label, a, b) => { if (a !== b) changes.push(`${label}: ${a} → ${b}`); };
    const { signed } = RPG.ui.format;
    compare('Classe de Armadura', before.ac.value, after.ac.value);
    compare('Pontos de Vida', `${before.hp.current}/${before.hp.max}`, `${after.hp.current}/${after.hp.max}`);
    compare('Deslocamento (pés)', before.speed.value, after.speed.value);
    compare('Iniciativa', signed(before.initiative.mod), signed(after.initiative.mod));
    for (const [id, value] of Object.entries(after.abilities)) {
      compare(`Resistência de ${RPG.ui.text.abilityName(id)}`, signed(before.abilities[id].save), signed(value.save));
    }
    const describe = (a) => `${signed(a.attack_bonus)}, ${damageText(db, a)}`;
    const old = new Map(before.attacks.map((a) => [a.id, a]));
    for (const attack of after.attacks) {
      const previous = old.get(attack.id);
      if (!previous) changes.push(`Novo ataque: ${attack.name} (${describe(attack)})`);
      else compare(`Ataque ${attack.name}`, describe(previous), describe(attack));
      if (previous && previous.versatile_available !== attack.versatile_available) {
        changes.push(`${attack.name}: uso com duas mãos ${attack.versatile_available ? 'liberado' : 'bloqueado'}`);
      }
      old.delete(attack.id);
    }
    for (const attack of old.values()) changes.push(`Ataque removido: ${attack.name}`);
    return changes;
  }

  // "1d8 + 2 Cortante" a partir de attack.damage.
  function damageText(db, attack, dice) {
    return attack.damage.map((d, index) => {
      const die = index === 0 && dice ? dice : d.dice;
      const bonus = d.bonus || 0;
      const base = !die ? String(bonus) : bonus ? `${die} ${bonus > 0 ? '+' : '-'} ${Math.abs(bonus)}` : die;
      return `${base} ${RPG.ui.text.damageType(db, d.type)}`;
    }).join(' + ');
  }

  (RPG.ui = RPG.ui || {}).actions = { combatLock, sheetOf, refusal, perform, sheetChanges, damageText };
})(globalThis.RPG = globalThis.RPG || {});
