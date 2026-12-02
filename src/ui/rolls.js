(function (RPG) {
  'use strict';

  // Rolagens das telas: chama character/core, mostra o resultado e grava no historico.

  // Resultado de d20Test -> formato do historico (o total vem pronto do motor).
  function fromTest(result) {
    let used = false;
    const dice = result.rolls.map((entry) => {
      const value = typeof entry === 'number' ? entry : entry.value;
      const keep = !used && value === result.natural;
      if (keep) used = true;
      return keep ? { sides: 20, value, sign: 1 } : { sides: 20, value, sign: 1, dropped: true };
    });
    for (const bonus of result.bonus || []) if (bonus.dice) dice.push(...bonus.dice);
    const rolled = dice.filter((d) => !d.dropped).reduce((acc, d) => acc + d.sign * d.value, 0);
    const modifier = result.total - rolled;
    const flat = modifier > 0 ? ` + ${modifier}` : modifier < 0 ? ` - ${-modifier}` : '';
    const extra = (result.bonus || []).filter((b) => b.dice).map((b) => ` + ${b.expression}`).join('');
    return { expression: `1d20${extra}${flat}`, dice, modifier, total: result.total, mode: result.mode };
  }

  // Resultado de checks.damage -> uma linha do historico.
  function fromDamage(damage, db) {
    const text = RPG.ui.text;
    const parts = damage.rolls.map((r) => (r.damage_type
      ? `${r.expression} ${text.damageType(db, r.damage_type)}` : r.expression));
    return {
      expression: parts.join(' + '),
      dice: damage.rolls.flatMap((r) => r.roll.dice),
      modifier: damage.rolls.reduce((acc, r) => acc + r.roll.modifier, 0),
      total: damage.total,
    };
  }

  // Texto e cor do resultado de um d20.
  function outcome(result) {
    const list = [];
    const attack = result.kind === 'attack';
    const hasDc = result.dc !== null && result.dc !== undefined;
    if (attack && result.crit) list.push({ label: 'Acerto crítico', tone: 'success' });
    else if (attack && result.autoMiss) list.push({ label: 'Falha crítica: 1 natural sempre erra', tone: 'danger' });
    else if (hasDc && result.success !== null) {
      const good = attack ? `Acerto (CA ${result.dc})` : `Sucesso (CD ${result.dc})`;
      const bad = attack ? `Erro (CA ${result.dc})` : `Falha (CD ${result.dc})`;
      list.push({ label: result.success ? good : bad, tone: result.success ? 'success' : 'danger' });
    }
    if (!attack && (result.natural === 20 || result.natural === 1)) {
      list.push({ label: `${result.natural} natural`, tone: result.natural === 20 ? 'success' : 'danger' });
    }
    return list;
  }

  async function record(ctx, entry, context, characterId) {
    const saved = await ctx.recordRoll(entry, { context, characterId });
    if (!saved.ok && ctx.store.status() !== 'error') ctx.toast.result(saved);
  }

  // spec: o mesmo de character.checks.roll. extra.damage: spec de dano oferecido apos um ataque.
  function check(ctx, characterId, spec, extra) {
    const rolled = RPG.character.checks.roll(characterId, spec, ctx.db, { rng: ctx.rng() });
    if (!ctx.toast.result(rolled)) return Promise.resolve(rolled);
    const entry = fromTest(rolled.result);
    RPG.ui.rollCard.show({
      title: rolled.label,
      subtitle: ctx.character ? ctx.character.name : null,
      entry,
      badges: [
        ...(rolled.result.mode !== 'normal'
          ? [{ label: RPG.ui.diceLogic.MODE_LABELS[rolled.result.mode], tone: 'info' }] : []),
        ...outcome(rolled.result),
      ],
      details: (rolled.result.bonus || []).map((b) => `${b.label}: ${RPG.ui.format.signed(b.value)}`),
      follow: extra && extra.damage ? {
        label: rolled.result.crit ? 'Rolar dano crítico' : 'Rolar dano',
        onClick: () => damage(ctx, characterId, { ...extra.damage, crit: rolled.result.crit }),
      } : null,
    });
    return record(ctx, entry, rolled.label, characterId).then(() => rolled);
  }

  function damage(ctx, characterId, spec) {
    const db = ctx.store.db();
    const rolled = RPG.character.checks.damage(characterId, spec, db, { rng: ctx.rng() });
    if (!ctx.toast.result(rolled)) return Promise.resolve(rolled);
    const entry = fromDamage(rolled, db);
    RPG.ui.rollCard.show({
      title: rolled.label,
      subtitle: ctx.character ? ctx.character.name : null,
      entry,
      badges: spec.crit ? [{ label: 'Crítico: dados dobrados', tone: 'success' }] : [],
      details: rolled.rolls.map((r) => `${r.label}: ${r.expression} = ${Math.max(0, r.roll.total)}${r.damage_type
        ? ` de dano ${RPG.ui.text.damageType(db, r.damage_type)}` : ''}`),
    });
    return record(ctx, entry, rolled.label, characterId).then(() => rolled);
  }

  // Cura descrita pelos dados ({dice, bonus}), sem aplicar PV nem gastar recurso.
  function heal(ctx, characterId, { label, dice, bonus, vars }) {
    const expression = bonus ? `${dice} + ${bonus}` : dice;
    const out = RPG.core.dice.roll(expression, { rng: ctx.rng(), vars });
    const entry = { expression: out.expression, dice: out.dice, modifier: out.modifier, total: out.total };
    RPG.ui.rollCard.show({
      title: `Cura: ${label}`,
      subtitle: ctx.character ? ctx.character.name : null,
      entry,
      badges: [{ label: 'Só a rolagem', tone: 'info' }],
      details: ['Os PV e os usos não são alterados por esta rolagem.'],
    });
    return record(ctx, entry, `Cura: ${label}`, characterId);
  }

  (RPG.ui = RPG.ui || {}).rolls = { fromTest, fromDamage, outcome, check, damage, heal };
})(globalThis.RPG = globalThis.RPG || {});
