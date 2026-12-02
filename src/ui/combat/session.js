(function (RPG) {
  'use strict';

  // Combate sem DOM: onde o estado e guardado, montagem de intencoes e a vez da IA.
  // O estado de verdade e o blob salvo no encontro; nada de regra e decidido aqui.

  const KEEP_ENCOUNTERS = 3; // encontros com historico guardado
  const CHILD_TABLES = ['combat_participants', 'combat_logs', 'participant_conditions', 'active_effects', 'dice_rolls'];
  const ENDED = ['victory', 'defeat'];

  const encounters = (db) => (db && db.combat_encounters) || [];
  const activeRow = (db) => encounters(db).find((e) => e.status === 'active' && e.state) || null;

  function latestRow(db) {
    return encounters(db).filter((e) => e.state)
      .sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')))[0] || null;
  }

  // So o encontro atual guarda o blob de estado; os mais antigos perdem o blob e,
  // alem do limite, todas as linhas. Rolagens avulsas (encounter_id nulo) nao sao tocadas.
  function prune(db, currentId) {
    const others = encounters(db).filter((e) => e.id !== currentId)
      .sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')));
    const kept = new Set([currentId, ...others.filter((e) => e.status !== 'active')
      .slice(0, KEEP_ENCOUNTERS - 1).map((e) => e.id)]);
    const out = { ...db };
    out.combat_encounters = encounters(db).filter((e) => kept.has(e.id))
      .map((e) => (e.id === currentId ? e : { ...e, state: null }));
    const removed = new Set(encounters(db).filter((e) => !kept.has(e.id)).map((e) => e.id));
    for (const table of CHILD_TABLES) {
      out[table] = (db[table] || []).filter((r) => !removed.has(r.encounter_id));
    }
    return out;
  }

  // Junta as tabelas do encontro (por encounter_id) sem substituir o restante.
  function mergeTables(db, state) {
    const tables = RPG.combat.persist.toTables(state);
    const out = { ...db };
    for (const [table, rows] of Object.entries(tables)) {
      const same = table === 'combat_encounters' ? (r) => r.id === state.id : (r) => r.encounter_id === state.id;
      out[table] = (db[table] || []).filter((r) => !same(r)).concat(rows);
    }
    return out;
  }

  // Estado novo -> db novo. No fim do combate, engine.finish aplica o resultado aos personagens:
  // ele so escreve enquanto o encontro salvo ainda esta "active", por isso e idempotente.
  function applyState(db, state) {
    if (!ENDED.includes(state.status)) return prune(mergeTables(db, state), state.id);
    let out = RPG.combat.engine.finish(state, db);
    if (RPG.character && typeof RPG.character.sync === 'function') {
      for (const id of Object.keys(state.participants)) out = RPG.character.sync(id, out);
    }
    return prune(out, state.id);
  }

  const save = (store, state) => store.replace(applyState(store.db(), state), 'combat');

  // Abandonar: nada do combate e aplicado aos personagens.
  function abandon(db, encounterId) {
    return {
      ...db,
      combat_encounters: encounters(db).map((e) => (e.id === encounterId
        ? { ...e, status: 'abandoned', state: null } : e)),
    };
  }

  // Motivos pelos quais um participante nao esta "inteiro" para outra luta.
  function readiness(db, characterId) {
    const sheet = RPG.character.derive(characterId, db);
    const list = [];
    if (sheet.status === 'dead') list.push('Está morto.');
    else if (sheet.status !== 'ok') list.push('Está inconsciente ou fora de ação.');
    if (sheet.hp.current < sheet.hp.max) list.push(`PV em ${sheet.hp.current} de ${sheet.hp.max}.`);
    const spent = sheet.resources.filter((r) => r.current < r.max
      && !(r.recharge && r.recharge.short === 0 && r.recharge.long === 0));
    if (spent.length) list.push(`Recursos gastos: ${spent.map((r) => r.name).join(', ')}.`);
    if (sheet.is_npc) {
      const seed = ((RPG.data && RPG.data.character_inventory) || []).filter((r) => r.character_id === characterId);
      const used = seed.some((row) => {
        const now = (db.character_inventory || []).find((r) => r.id === row.id);
        return !now || now.quantity < row.quantity;
      });
      if (used) list.push('Já usou itens em uma luta anterior.');
    }
    return list;
  }

  // restore para cada participante, em sequencia, sobre o mesmo db.
  function restoreAll(db, ids) {
    let current = db;
    const log = [];
    for (const id of ids) {
      const result = RPG.character.progression.restore(id, current);
      if (!result.ok) return result;
      current = result.db;
      log.push(...(result.log || []));
    }
    return { ok: true, db: current, log };
  }

  // Quem decide por esse participante e uma pessoa (no modo mestre, todos; senao, os que nao sao do sistema).
  const isHuman = (state, pid) => {
    const p = state.participants[pid];
    return Boolean(p) && (Boolean(state.options && state.options.master) || p.controller !== 'ai');
  };

  const usesTargetList = (type) => type === 'cast' || type === 'use_skill';

  // Quantos alvos a acao aceita com a opcao de pagamento escolhida.
  function targetLimit(action, selection) {
    const slot = (action.slotOptions || []).find((s) => s.id === selection.slot) || (action.slotOptions || [])[0];
    if (slot && slot.maxTargets) return slot.maxTargets;
    return action.targeting.count || 1;
  }

  // Copia action.intent e completa com o que o jogador escolheu.
  function buildIntent(action, selection) {
    const s = selection || {};
    const intent = structuredClone(action.intent);
    const targets = s.targets || [];
    const kind = action.targeting.kind;
    if (kind === 'creature') {
      if (usesTargetList(intent.type)) intent.targets = targets.slice();
      else if (targets.length) intent.targetId = targets[0];
    } else if (kind === 'none' && intent.type === 'cast') {
      intent.targets = action.targeting.validTargets.slice();
    }
    if (action.slotOptions && action.slotOptions.length) {
      const slot = action.slotOptions.find((o) => o.id === s.slot) || action.slotOptions[0];
      delete intent.free;
      delete intent.slotLevel;
      if (slot.free) intent.free = true;
      else intent.slotLevel = slot.slotLevel;
    }
    if (kind === 'area') {
      intent.options = { ...(intent.options || {}), shape: s.shape, direction: s.direction };
    }
    const key = action.optionKey;
    if (key === 'cure') {
      const amount = s.amount === undefined || s.amount === '' ? 0 : Number(s.amount);
      intent.options = { amount, cure: (s.cure || []).slice() };
    } else if (key === 'attackId') {
      if (s.option) intent.options = { ...(intent.options || {}), attackId: s.option };
    } else if (key && s.option) {
      intent[key] = s.option; // mode, option, skill
    }
    return intent;
  }

  // Acao que executa direto, sem painel de configuracao.
  const isImmediate = (action) => (action.targeting.kind === 'none')
    && !(action.slotOptions || []).length && !(action.optionList || []).length;

  // ---------- vez da IA ----------

  let timer = null;
  let blocked = null;

  const stamp = (state) => `${state.id}:${state.seq}`;

  function cancel() {
    if (timer !== null) globalThis.clearTimeout(timer);
    timer = null;
  }

  // env: { store, isActive(), onError(reason) }. Nunca ha duas rotinas ao mesmo tempo.
  function ensureAI(env) {
    if (timer !== null) return false;
    const row = activeRow(env.store.db());
    if (!row || blocked === stamp(row.state) || !RPG.combat.ai.next(row.state)) return false;
    timer = globalThis.setTimeout(() => {
      timer = null;
      return step(env);
    }, api.delay);
    return true;
  }

  async function step(env) {
    if (!env.isActive()) return; // a tela foi trocada: retoma quando voltar
    if (RPG.ui.modal && RPG.ui.modal.isOpen()) {
      ensureAI(env);
      return;
    }
    const row = activeRow(env.store.db());
    const intent = row && RPG.combat.ai.next(row.state);
    if (!intent) return;
    let result;
    try {
      result = RPG.combat.engine.dispatch(row.state, intent);
    } catch (error) {
      result = { ok: false, reason: (error && error.message) || String(error) };
    }
    if (!result.ok) {
      blocked = stamp(row.state);
      env.onError(`A vez controlada pelo sistema falhou: ${result.reason}`);
      return;
    }
    // Ataque do sistema: o golpe aparece antes do resultado ir ao tabuleiro.
    const fx = RPG.ui.slash.fromAttack(row.state, result);
    if (fx) await RPG.ui.slash.attack(fx);
    await save(env.store, result.state);
  }

  const api = {
    KEEP_ENCOUNTERS,
    delay: 900,
    activeRow, latestRow, prune, mergeTables, applyState, save, abandon, readiness, restoreAll,
    buildIntent, targetLimit, isImmediate, ensureAI, cancel, isHuman,
    busy: () => timer !== null,
  };
  (RPG.ui = RPG.ui || {}).combatSession = api;
})(globalThis.RPG = globalThis.RPG || {});
