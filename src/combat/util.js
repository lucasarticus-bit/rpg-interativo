(function (RPG) {
  'use strict';

  // Funcoes internas compartilhadas pelo motor de combate.
  const combat = (RPG.combat = RPG.combat || {});
  const X = (combat.internal = combat.internal || {});

  const ABILITIES = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'];
  const SHORT = { strength: 'str', dexterity: 'dex', constitution: 'con', intelligence: 'int', wisdom: 'wis', charisma: 'cha' };
  const ABILITY_NAMES = {
    strength: 'Força', dexterity: 'Destreza', constitution: 'Constituição',
    intelligence: 'Inteligência', wisdom: 'Sabedoria', charisma: 'Carisma',
  };

  X.ABILITIES = ABILITIES;
  X.abilityName = (id) => ABILITY_NAMES[id] || id;

  X.row = (table, id) => ((RPG.data && RPG.data[table]) || []).find((r) => r.id === id) || null;
  X.rowName = (table, id) => {
    const r = X.row(table, id);
    return r ? r.name : id;
  };
  X.damageName = (type) => X.rowName('damage_types', type).toLowerCase();
  X.conditionName = (id) => X.rowName('conditions', id);
  X.skillCheckName = (id) => X.rowName('proficiencies', id);

  X.P = (state, pid) => state.participants[pid];
  X.name = (state, pid) => (state.participants[pid] ? state.participants[pid].name : pid);
  X.all = (state) => state.order.map((id) => state.participants[id])
    .concat(Object.keys(state.participants).filter((id) => !state.order.includes(id)).map((id) => state.participants[id]));
  X.present = (p) => Boolean(p) && p.status !== 'dead' && p.status !== 'fled';
  X.conscious = (p) => Boolean(p) && p.status === 'ok';
  X.sameTeam = (state, a, b) => state.participants[a].team === state.participants[b].team;
  X.isMonster = (p) => Boolean(p.sheet.is_npc);
  X.currentPid = (state) => (state.status === 'active' ? state.order[state.turnIndex] || null : null);

  X.nextId = (state, prefix) => {
    state.seq = (state.seq || 0) + 1;
    return `${prefix}${state.seq}`;
  };

  X.defaultNow = () => new Date().toISOString();

  // Registro: cada entrada do log gera um evento com o mesmo texto.
  X.log = (ctx, action_type, pid, text, extra) => {
    const e = extra || {};
    const entry = {
      id: X.nextId(ctx.state, 'log'),
      round: ctx.state.round,
      pid: pid || null,
      action_type,
      text,
      dice_result: e.dice_result === undefined ? null : e.dice_result,
      damage: e.damage === undefined ? null : e.damage,
      timestamp: ctx.now(),
    };
    ctx.state.log.push(entry);
    const event = { type: action_type, pid: entry.pid, text };
    for (const key of Object.keys(e)) {
      if (e[key] !== undefined) event[key] = e[key];
    }
    ctx.events.push(event);
    return entry;
  };

  X.recordRoll = (ctx, pid, context, roll) => {
    const rec = {
      id: X.nextId(ctx.state, 'roll'),
      pid: pid || null,
      context,
      expression: roll.expression,
      dice: roll.dice.map((d) => ({ ...d })),
      modifier: roll.modifier,
      total: roll.total,
      timestamp: ctx.now(),
    };
    ctx.state.rolls.push(rec);
    return rec;
  };

  X.roll = (ctx, pid, context, expr, opts) => {
    const r = RPG.core.dice.roll(expr, { ...(opts || {}), rng: ctx.rng });
    X.recordRoll(ctx, pid, context, r);
    return r;
  };

  X.diceText = (roll) => {
    if (!roll.dice.length) return String(roll.total);
    const values = roll.dice.map((d) => (d.raw !== undefined ? `${d.raw}→${d.value}` : String(d.value))).join(', ');
    return `${roll.expression} [${values}] = ${roll.total}`;
  };

  X.d20Text = (r) => {
    const dice = r.rolls.length > 1 ? `[${r.rolls.join(', ')}] usa ${r.natural}` : `[${r.natural}]`;
    const mode = r.mode === 'advantage' ? ' com vantagem' : r.mode === 'disadvantage' ? ' com desvantagem' : '';
    const mod = r.mod >= 0 ? ` + ${r.mod}` : ` - ${-r.mod}`;
    const bonus = r.bonus.map((b) => ` ${b.value >= 0 ? '+' : '-'} ${Math.abs(b.value)} (${b.label})`).join('');
    return `d20 ${dice}${mode}${mod}${bonus} = ${r.total}`;
  };

  X.vars = (state, pid, extra) => {
    const p = state.participants[pid];
    const sheet = p.sheet;
    const v = {};
    for (const a of ABILITIES) v[`${SHORT[a]}_mod`] = sheet.abilities[a] ? sheet.abilities[a].mod : 0;
    v.pb = sheet.proficiency_bonus;
    v.level = sheet.level || 0;
    v.class_level = sheet.level || 0;
    v.spell_mod = sheet.spellcasting ? sheet.spellcasting.mod : 0;
    v.spell_dc = sheet.spellcasting ? sheet.spellcasting.save_dc : 0;
    v.slot_level = 0;
    return Object.assign(v, extra || {});
  };

  // Efeitos passivos e de habilidades da ficha, por tipo.
  X.sheetEffects = (p, type) => (p.sheet.effects || []).filter((e) => e.type === type);
  X.hasSheetEffect = (p, type) => X.sheetEffects(p, type).length > 0;
  X.sheetSkill = (p, skillId) => (p.sheet.skills || []).find((s) => s.skill_id === skillId && s.unlocked !== false) || null;
  // Habilidade desbloqueada que carrega um efeito do tipo pedido.
  X.skillWithEffect = (p, type) => {
    for (const s of p.sheet.skills || []) {
      if (s.unlocked === false) continue;
      const effects = X.skillEffects(p, s.skill_id);
      const effect = effects.find((e) => e.type === type);
      if (effect) return { skill: s, effect };
    }
    return null;
  };
  X.skillEffects = (p, skillId) => {
    const s = (p.sheet.skills || []).find((x) => x.skill_id === skillId);
    if (s && Array.isArray(s.effects) && s.effects.length) return s.effects;
    const fromSheet = (p.sheet.effects || []).filter((e) => e.origin_id === skillId);
    if (fromSheet.length) return fromSheet;
    const row = X.row('skills', skillId);
    return row ? row.effects || [] : [];
  };

  X.resource = (p, key) => (p.resources[key] ? p.resources[key] : null);
  X.resourceLeft = (p, key) => (p.resources[key] ? p.resources[key].current : 0);
  X.spendResource = (p, key, amount) => {
    const r = p.resources[key];
    if (!r || r.current < amount) return false;
    r.current -= amount;
    return true;
  };

  X.invByItem = (p, itemId) => p.inventory.filter((i) => i.item_id === itemId && i.quantity > 0);
  X.invById = (p, invId) => p.inventory.find((i) => i.inventory_id === invId) || null;
  X.itemCount = (p, itemId) => X.invByItem(p, itemId).reduce((acc, i) => acc + i.quantity, 0);

  X.itemType = (itemId) => {
    const r = X.row('items', itemId);
    return r ? r.item_type : null;
  };

  X.shieldEntry = (p) => p.inventory.find((i) => i.equipped && i.quantity > 0 && X.itemType(i.item_id) === 'shield') || null;
  X.shieldBonus = (itemId) => {
    const armor = X.row('armors', itemId);
    const item = X.row('items', itemId);
    return (armor ? armor.base_ac : 0) + (item ? item.magic_bonus || 0 : 0);
  };

  X.list = (names) => {
    if (names.length <= 1) return names.join('');
    return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
  };
})(globalThis.RPG = globalThis.RPG || {});
