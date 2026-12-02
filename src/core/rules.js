(function (RPG) {
  'use strict';

  // Constantes universais do SRD 5.2.1 (paginas em docs/REGRAS.md).
  const constants = Object.freeze({
    SQUARE_FEET: 5,
    MELEE_REACH: 5,
    ADJACENT_FEET: 5,
    DIFFICULT_TERRAIN_COST: 2,
    COVER_BONUS: Object.freeze({ none: 0, half: 2, three_quarters: 5 }),
    NATURAL_MISS: 1,
    NATURAL_HIT: 20,
    CONCENTRATION_MIN_DC: 10,
    CONCENTRATION_MAX_DC: 30,
    DEATH_SAVE_DC: 10,
    DEATH_SAVE_SUCCESSES: 3,
    DEATH_SAVE_FAILURES: 3,
    STABILIZE_DC: 10,
    UNARMED_DC_BASE: 8,
    UNARMED_DAMAGE_BASE: 1,
    SHOVE_DISTANCE: 5,
    ROUNDS_PER_MINUTE: 10,
    STAND_UP_SPEED_FRACTION: 0.5,
    HEAVY_MIN_SCORE: 13,
    ATTUNEMENT_LIMIT: 3,
    MAX_LEVEL: 20,
  });

  function abilityMod(score) {
    return Math.floor((score - 10) / 2);
  }

  // Vale para nivel de personagem e para ND (p. 8).
  function proficiencyBonus(level) {
    const n = Math.max(1, Math.ceil(Number(level) || 1));
    return 2 + Math.floor((n - 1) / 4);
  }

  function squares(feet) {
    return Math.floor((Number(feet) || 0) / constants.SQUARE_FEET);
  }

  function evalFormula(formula, vars) {
    const parsed = RPG.core.dice.parse(formula, vars);
    if (parsed.terms.length) throw new Error(`evalFormula: formula com dados nao permitida (${formula})`);
    return Math.floor(parsed.flat);
  }

  const truthy = (v) => (Array.isArray(v) ? v.length > 0 : Boolean(v));

  function d20Mode(adv, dis) {
    const a = truthy(adv);
    const d = truthy(dis);
    if (a && !d) return 'advantage';
    if (d && !a) return 'disadvantage';
    return 'normal';
  }

  // Resultado de um teste ja rolado. Usado tambem quando um dado e rerrolado ou um bonus e somado depois.
  function evaluateD20({ kind, natural, mod = 0, bonus = [], dc = null, critRange }) {
    const total = natural + mod + bonus.reduce((acc, b) => acc + b.value, 0);
    const target = dc === null || dc === undefined ? (kind === 'death' ? constants.DEATH_SAVE_DC : null) : dc;
    let success = target === null ? null : total >= target;
    let crit = false;
    let autoMiss = false;
    const range = critRange || constants.NATURAL_HIT;
    if (kind === 'attack') {
      if (natural === constants.NATURAL_MISS) {
        success = false;
        autoMiss = true;
      } else if (natural === constants.NATURAL_HIT) {
        success = true;
        crit = true;
      } else if (success && natural >= range) {
        crit = true; // S-16: margem ampliada so e critico se acertar
      }
    } else if (kind === 'death') {
      if (natural === constants.NATURAL_MISS) {
        success = false;
        autoMiss = true;
      } else if (natural >= range) {
        success = true;
        crit = true;
      }
    }
    return { total, success, crit, autoMiss };
  }

  function d20Test(opts) {
    const {
      kind = 'check', mod = 0, dc = null, adv = false, dis = false, critRange,
      bonusDice = [], flat = [], rng,
    } = opts || {};
    if (!rng) throw new Error('d20Test: rng obrigatorio');
    const mode = d20Mode(adv, dis);
    const rolls = [rng.die(20)];
    if (mode !== 'normal') rolls.push(rng.die(20));
    let natural = rolls[0];
    if (mode === 'advantage') natural = Math.max(rolls[0], rolls[1]);
    if (mode === 'disadvantage') natural = Math.min(rolls[0], rolls[1]);
    const bonus = [];
    for (const f of flat) {
      if (f && f.value) bonus.push({ label: f.label, value: f.value });
    }
    for (const b of bonusDice) {
      const r = RPG.core.dice.roll(b.expr, { rng });
      bonus.push({ label: b.label, value: r.total, expression: r.expression, dice: r.dice });
    }
    const outcome = evaluateD20({ kind, natural, mod, bonus, dc, critRange });
    return { kind, rolls, natural, mode, mod, bonus, dc, critRange: critRange || constants.NATURAL_HIT, ...outcome };
  }

  // Ordem (p. 17, S-20): ajustes -> resistencia -> vulnerabilidade; cada tipo separado, depois soma.
  // ctx: { half?:bool (sucesso na resistencia), adjust?:[{value,type?,label}] }
  function applyDamage(target, parts, ctx) {
    const options = ctx || {};
    const resistances = target.resistances || [];
    const vulnerabilities = target.vulnerabilities || [];
    const immunities = target.immunities || [];
    const has = (list, type) => list.includes(type) || list.includes('all');
    const byType = new Map();
    for (const part of parts) {
      byType.set(part.type, (byType.get(part.type) || 0) + part.amount);
    }
    const steps = [];
    const events = [];
    let final = 0;
    let first = true;
    for (const [type, amount] of byType) {
      let value = Math.max(0, Math.floor(amount));
      steps.push({ label: 'Dano rolado', type, before: amount, after: value });
      if (options.half) {
        const after = Math.floor(value / 2);
        steps.push({ label: 'Metade (sucesso na resistência)', type, before: value, after });
        value = after;
      }
      for (const adj of options.adjust || []) {
        if (adj.type ? adj.type !== type : !first) continue;
        const after = Math.max(0, value + adj.value);
        steps.push({ label: adj.label || 'Ajuste', type, before: value, after });
        value = after;
      }
      if (has(immunities, type)) {
        steps.push({ label: 'Imunidade', type, before: value, after: 0 });
        events.push({ type: 'immune', damage_type: type });
        value = 0;
      } else {
        if (has(resistances, type)) {
          const after = Math.floor(value / 2);
          steps.push({ label: 'Resistência', type, before: value, after });
          events.push({ type: 'resisted', damage_type: type, before: value, after });
          value = after;
        }
        if (has(vulnerabilities, type)) {
          const after = value * 2;
          steps.push({ label: 'Vulnerabilidade', type, before: value, after });
          events.push({ type: 'vulnerable', damage_type: type, before: value, after });
          value = after;
        }
      }
      final += value;
      first = false;
    }
    const tempBefore = target.temp_hp || 0;
    const absorbed = Math.min(tempBefore, final);
    const temp_hp = tempBefore - absorbed;
    const rest = final - absorbed;
    if (absorbed > 0) events.push({ type: 'temp_hp_absorbed', amount: absorbed });
    const hpBefore = target.hp;
    const hp = Math.max(0, hpBefore - rest);
    const overflow = Math.max(0, rest - hpBefore);
    if (hpBefore > 0 && hp === 0) events.push({ type: 'dropped_to_0', overflow });
    if (hp === 0 && rest > 0 && target.max_hp !== undefined && overflow >= target.max_hp) {
      events.push({ type: 'massive_damage', overflow });
    }
    return { final, hp, temp_hp, overflow, absorbed, steps, events };
  }

  function heal(target, amount) {
    const hp = Math.min(target.max_hp, target.hp + Math.max(0, Math.floor(amount)));
    return { hp, healed: Math.max(0, hp - target.hp) };
  }

  function concentrationDC(damage) {
    return Math.min(constants.CONCENTRATION_MAX_DC,
      Math.max(constants.CONCENTRATION_MIN_DC, Math.floor(damage / 2)));
  }

  const rules = {
    constants, abilityMod, proficiencyBonus, squares, evalFormula,
    d20Mode, d20Test, evaluateD20, applyDamage, heal, concentrationDC,
  };
  (RPG.core = RPG.core || {}).rules = rules;
})(globalThis.RPG = globalThis.RPG || {});
