(function (RPG) {
  'use strict';

  // Consultas de condicoes, auras, deslocamento, resistencias e imunidades (p. 177-191).
  const combat = (RPG.combat = RPG.combat || {});
  const X = (combat.internal = combat.internal || {});

  const INCAPACITATING = ['incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious'];
  const IMMOBILE = ['grappled', 'restrained', 'paralyzed', 'petrified', 'unconscious'];
  const SIZE_RANK = { tiny: 0, small: 1, medium: 2, large: 3, huge: 4, gargantuan: 5 };

  X.sizeRank = (p) => (SIZE_RANK[p.sheet.size] === undefined ? 2 : SIZE_RANK[p.sheet.size]);

  function effectsOf(p, key) {
    return p.effects.filter((e) => e.key === key);
  }
  X.effectsOf = effectsOf;
  X.effect = (p, key) => p.effects.find((e) => e.key === key) || null;

  // Raio atual da Aura de Protecao (0 se nao tiver).
  function protectionRadius(p) {
    let radius = 0;
    for (const e of p.sheet.effects || []) {
      if (e.type === 'aura' && e.effect && e.effect.type === 'save_bonus' && typeof e.radius === 'number') {
        radius = Math.max(radius, e.radius);
      }
    }
    if (!radius) return 0;
    for (const e of X.sheetEffects(p, 'aura_radius')) radius = Math.max(radius, e.value);
    return radius;
  }
  X.protectionRadius = protectionRadius;

  // Quadrado do alvo dentro da emanacao da origem (S-34).
  function inAura(state, sourcePid, targetPid, radius) {
    if (sourcePid === targetPid) return true;
    const s = state.participants[sourcePid];
    const t = state.participants[targetPid];
    return combat.grid.distance(s, t) <= radius && combat.grid.lineOfSight(state, sourcePid, targetPid);
  }
  X.inAura = inAura;

  // Fontes de uma aura que alcancam o alvo: aliados conscientes, nao Incapacitados.
  function auraSources(state, targetPid, match) {
    const target = state.participants[targetPid];
    const out = [];
    for (const source of Object.values(state.participants)) {
      if (source.team !== target.team || !X.present(source)) continue;
      for (const e of source.sheet.effects || []) {
        if (e.type !== 'aura' || !e.effect || !match(e.effect)) continue;
        const radius = Math.max(typeof e.radius === 'number' ? e.radius : 0, protectionRadius(source));
        if (!radius || incapacitated(state, source.id) || !inAura(state, source.id, targetPid, radius)) continue;
        out.push({ source, aura: e });
      }
    }
    return out;
  }

  // Bonus em resistencias da melhor aura (nao acumulam, p. 55).
  X.auraSaveBonus = (state, targetPid) => {
    let best = null;
    for (const { source, aura } of auraSources(state, targetPid, (f) => f.type === 'save_bonus')) {
      let value = RPG.core.rules.evalFormula(aura.effect.value, X.vars(state, source.id));
      if (aura.effect.min !== undefined) value = Math.max(value, aura.effect.min);
      if (!best || value > best.value) {
        best = { value, label: `${aura.origin_name || 'Aura'} de ${source.name}`, source_pid: source.id };
      }
    }
    return best;
  };

  function conditionImmune(state, pid, conditionId, sourcePid) {
    const p = state.participants[pid];
    if ((p.sheet.condition_immunities || []).includes(conditionId)) return true;
    const source = sourcePid ? state.participants[sourcePid] : null;
    for (const effect of p.effects) {
      const data = effect.data || {};
      for (const imm of data.immunities || []) {
        if (imm.condition !== conditionId) continue;
        if (!imm.vs_creature_types) return true;
        if (source && imm.vs_creature_types.includes(source.sheet.creature_type)) return true;
      }
    }
    return auraSources(state, pid, (f) => f.type === 'condition_immunity' && f.condition === conditionId).length > 0;
  }
  X.conditionImmune = conditionImmune;

  // Instancias de condicao que valem agora (as suprimidas por imunidade ficam de fora).
  function activeConditions(state, pid, id) {
    return state.participants[pid].conditions.filter((c) =>
      (!id || c.id === id) && !conditionImmune(state, pid, c.id, c.source_pid));
  }
  X.activeConditions = activeConditions;
  const has = (state, pid, id) => activeConditions(state, pid, id).length > 0;
  X.has = has;

  function incapacitated(state, pid) {
    const p = state.participants[pid];
    if (p.status !== 'ok') return true;
    return p.conditions.some((c) => INCAPACITATING.includes(c.id) && !conditionImmune(state, pid, c.id, c.source_pid));
  }
  X.incapacitated = incapacitated;

  // Deslocamento efetivo em pes.
  X.speed = (state, pid) => {
    const p = state.participants[pid];
    if (p.status !== 'ok') return 0;
    if (p.conditions.some((c) => IMMOBILE.includes(c.id) && !conditionImmune(state, pid, c.id, c.source_pid))) return 0;
    let speed = p.sheet.speed.value;
    let reduction = 0;
    for (const e of p.effects) {
      const data = e.data || {};
      if (data.speed_reduction) reduction = Math.max(reduction, data.speed_reduction);
    }
    return Math.max(0, speed - reduction);
  };

  X.movementMax = (state, pid) => X.speed(state, pid) * (1 + state.participants[pid].turn.dashes);
  X.movementLeft = (state, pid) =>
    Math.max(0, X.movementMax(state, pid) - state.participants[pid].turn.movement_used);

  X.draggedBy = (state, pid) => Object.values(state.participants)
    .filter((t) => X.present(t) && t.conditions.some((c) => c.id === 'grappled' && c.source_pid === pid))
    .map((t) => t.id);
  X.isLightToDrag = (state, grappler, target) => {
    const a = X.sizeRank(state.participants[grappler]);
    const b = X.sizeRank(state.participants[target]);
    return b === 0 || a - b >= 2;
  };

  X.fearSources = (state, pid) => Array.from(new Set(activeConditions(state, pid, 'frightened')
    .map((c) => c.source_pid)
    .filter((id) => id && state.participants[id] && X.present(state.participants[id]))));

  X.frightenedInSight = (state, pid) => activeConditions(state, pid, 'frightened').some((c) =>
    !c.source_pid || (X.present(state.participants[c.source_pid]) && combat.grid.lineOfSight(state, pid, c.source_pid)));

  X.charmedBy = (state, pid, otherPid) => activeConditions(state, pid, 'charmed').some((c) => c.source_pid === otherPid);

  // Alcance ameacado para Ataques de Oportunidade: o da arma corpo a corpo empunhada, senao 5 pes.
  X.threatReach = (state, pid) => {
    const p = state.participants[pid];
    const attack = (p.sheet.attacks || []).find((a) => a.id === p.wielded);
    if (attack && attack.kind === 'melee') return attack.reach;
    return RPG.core.rules.constants.MELEE_REACH;
  };

  // Inimigos que ainda podem reagir a um movimento de pid.
  X.threats = (state, pid) => {
    const mover = state.participants[pid];
    return Object.values(state.participants)
      .filter((t) => t.team !== mover.team && X.conscious(t) && !incapacitated(state, t.id)
        && t.turn.reaction_available && !X.charmedBy(state, t.id, pid) && !has(state, pid, 'invisible')
        && !has(state, t.id, 'blinded'))
      .map((t) => ({ pid: t.id, x: t.x, y: t.y, reach: X.threatReach(state, t.id) }));
  };

  // Meia cobertura concedida por Castigo Protetor (p. 57).
  X.auraCover = (state, targetPid) => {
    const target = state.participants[targetPid];
    for (const source of Object.values(state.participants)) {
      if (source.team !== target.team || !X.present(source)) continue;
      const effect = X.effect(source, 'smite_of_protection');
      if (!effect || incapacitated(state, source.id)) continue;
      const radius = protectionRadius(source);
      const inside = source.id === targetPid || (radius && inAura(state, source.id, targetPid, radius));
      if (inside) return (effect.data && effect.data.cover) || 'half';
    }
    return 'none';
  };

  X.resistances = (state, pid) => {
    const p = state.participants[pid];
    const list = new Set(p.sheet.resistances || []);
    for (const e of p.effects) {
      if (e.data && e.data.resistance) list.add(e.data.resistance);
    }
    if (has(state, pid, 'petrified')) list.add('all');
    return Array.from(list);
  };

  X.armorClass = (state, pid) => {
    const p = state.participants[pid];
    const breakdown = [{ label: 'CA da ficha', value: p.sheet.ac.value }];
    if (p.shield_delta) breakdown.push({ label: 'Escudo (troca em combate)', value: p.shield_delta });
    let bestByName = new Map();
    for (const e of p.effects) {
      if (e.data && e.data.ac_bonus) {
        const prev = bestByName.get(e.key) || 0;
        bestByName.set(e.key, Math.max(prev, e.data.ac_bonus));
      }
    }
    for (const [key, value] of bestByName) {
      const effect = X.effect(p, key);
      breakdown.push({ label: effect.name, value });
    }
    return { value: breakdown.reduce((acc, b) => acc + b.value, 0), breakdown };
  };

  // Dodge so vale se nao estiver Incapacitado nem com Deslocamento 0 (p. 181).
  X.isDodging = (state, pid) => {
    const p = state.participants[pid];
    return Boolean(X.effect(p, 'dodge')) && !incapacitated(state, pid) && X.speed(state, pid) > 0;
  };
})(globalThis.RPG = globalThis.RPG || {});
