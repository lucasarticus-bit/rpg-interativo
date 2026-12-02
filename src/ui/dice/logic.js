(function (RPG) {
  'use strict';

  // Parte sem DOM do rolador. Os dados e a vantagem sao resolvidos por RPG.core.
  const SIDES = Object.freeze([4, 6, 8, 10, 12, 20]);
  const MODES = Object.freeze(['normal', 'advantage', 'disadvantage']);
  const MODE_LABELS = Object.freeze({ normal: 'Normal', advantage: 'Vantagem', disadvantage: 'Desvantagem' });
  // Limites de interface (nao sao regra de jogo).
  const LIMITS = Object.freeze({
    count: Object.freeze({ min: 1, max: 100 }),
    modifier: Object.freeze({ min: -999, max: 999 }),
    history: 200,
  });
  const MISSING = 'O motor de dados não está disponível nesta versão.';

  const defaults = () => ({ sides: 20, count: 1, modifier: 0, mode: 'normal', characterId: null, label: null });

  // Mantem o formulario coerente: vantagem/desvantagem so vale para um unico d20.
  function change(form, patch) {
    const next = { ...form, ...patch };
    if (patch.mode && patch.mode !== 'normal') next.count = 1;
    if (next.sides !== 20) next.mode = 'normal';
    if (next.mode !== 'normal') next.count = 1;
    return next;
  }

  const integer = (value) => {
    if (typeof value === 'string' && value.trim() === '') return NaN;
    const n = Number(value);
    return Number.isInteger(n) ? n : NaN;
  };

  function validate(input) {
    const sides = integer(input.sides);
    const count = integer(input.count);
    const modifier = integer(input.modifier);
    const mode = input.mode || 'normal';
    const { count: c, modifier: m } = LIMITS;
    if (!SIDES.includes(sides)) return { ok: false, reason: 'Escolha um dos dados: d4, d6, d8, d10, d12 ou d20.' };
    if (!(count >= c.min && count <= c.max)) {
      return { ok: false, reason: `A quantidade precisa ser um número inteiro de ${c.min} a ${c.max}.` };
    }
    if (!(modifier >= m.min && modifier <= m.max)) {
      return { ok: false, reason: `O modificador precisa ser um número inteiro de ${m.min} a ${m.max}.` };
    }
    if (!MODES.includes(mode)) return { ok: false, reason: 'Modo de rolagem desconhecido.' };
    if (mode !== 'normal' && (sides !== 20 || count !== 1)) {
      return { ok: false, reason: 'Vantagem e desvantagem valem apenas para a rolagem de um d20.' };
    }
    return { ok: true, request: { sides, count, modifier, mode } };
  }

  function expression(request) {
    const { sides, count, modifier } = request;
    const flat = modifier > 0 ? ` + ${modifier}` : modifier < 0 ? ` - ${-modifier}` : '';
    return `${count}d${sides}${flat}`;
  }

  function available(core, mode) {
    const base = core && core.rng && typeof core.rng.seeded === 'function'
      && core.dice && typeof core.dice.roll === 'function';
    if (!base) return { ok: false, reason: MISSING };
    if (mode && mode !== 'normal' && !(core.rules && typeof core.rules.d20Test === 'function')) {
      return { ok: false, reason: 'Vantagem e desvantagem não estão disponíveis nesta versão.' };
    }
    return { ok: true };
  }

  function roll(input, options) {
    const { core, rng } = options;
    const checked = validate(input);
    if (!checked.ok) return checked;
    const request = checked.request;
    const ready = available(core, request.mode);
    if (!ready.ok) return ready;
    if (!rng) return { ok: false, reason: MISSING };
    try {
      if (request.mode !== 'normal') {
        const test = core.rules.d20Test({
          kind: 'check', mod: request.modifier,
          adv: request.mode === 'advantage', dis: request.mode === 'disadvantage', rng,
        });
        let used = false;
        const dice = test.rolls.map((entry) => {
          const value = typeof entry === 'number' ? entry : entry.value;
          const keep = !used && value === test.natural;
          if (keep) used = true;
          return keep ? { sides: 20, value, sign: 1 } : { sides: 20, value, sign: 1, dropped: true };
        });
        return {
          ok: true,
          result: {
            expression: expression(request), dice, modifier: request.modifier, total: test.total,
            mode: request.mode, natural: test.natural,
          },
        };
      }
      const out = core.dice.roll(expression(request), { rng });
      return {
        ok: true,
        result: {
          expression: out.expression, dice: out.dice, modifier: out.modifier, total: out.total, mode: 'normal',
          natural: request.sides === 20 && request.count === 1 ? out.dice[0].value : null,
        },
      };
    } catch (error) {
      return { ok: false, reason: `Não foi possível rolar (${(error && error.message) || error}).` };
    }
  }

  // Linha da tabela dice_rolls.
  function record(result, meta) {
    const m = meta || {};
    const suffix = result.mode && result.mode !== 'normal' ? ` (${MODE_LABELS[result.mode].toLowerCase()})` : '';
    return {
      id: m.id,
      encounter_id: m.encounterId || null,
      character_id: m.characterId || null,
      context: `${m.context || 'Rolador'}${suffix}`,
      expression: result.expression,
      dice: result.dice,
      modifier: result.modifier,
      total: result.total,
      timestamp: m.timestamp,
    };
  }

  const isLoose = (row) => !row.encounter_id;

  // Acrescenta ao historico, descartando as rolagens avulsas mais antigas.
  function appendRoll(rows, row, limit) {
    const max = limit || LIMITS.history;
    const next = [...(rows || []), row];
    let extra = next.filter(isLoose).length - max;
    if (extra <= 0) return next;
    return next.filter((r) => {
      if (extra > 0 && isLoose(r)) {
        extra -= 1;
        return false;
      }
      return true;
    });
  }

  const clearLoose = (rows) => (rows || []).filter((r) => !isLoose(r));

  // Mais recentes primeiro.
  function history(rows, limit) {
    return (rows || []).map((row, index) => ({ row, index }))
      .sort((a, b) => String(b.row.timestamp || '').localeCompare(String(a.row.timestamp || '')) || b.index - a.index)
      .slice(0, limit || 20)
      .map((entry) => entry.row);
  }

  // Aceita dados como numero ou como { sides, value, sign, raw?, dropped? }.
  function diceList(dice) {
    if (!Array.isArray(dice)) return [];
    return dice.map((d) => (typeof d === 'number'
      ? { sides: null, value: d, sign: 1 }
      : { sides: d.sides, value: d.value, sign: d.sign || 1, raw: d.raw, dropped: Boolean(d.dropped) }));
  }

  const ui = (RPG.ui = RPG.ui || {});
  ui.diceLogic = {
    SIDES, MODES, MODE_LABELS, LIMITS, MISSING, defaults, change, validate, expression, available,
    roll, record, appendRoll, clearLoose, history, diceList,
  };
})(globalThis.RPG = globalThis.RPG || {});
