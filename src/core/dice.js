(function (RPG) {
  'use strict';

  // Expressoes de dados e formulas: numeros, variaveis, NdM, + - * e parenteses.
  // Ex.: "2d6 + 3", "1d10 + class_level", "5 * class_level", "cha_mod + pb".

  const TOKEN = /\s*(?:(\d*)d(\d+)(?![A-Za-z_])|(\d+(?:\.\d+)?)|([A-Za-z_][A-Za-z0-9_]*)|([+\-*()]))/y;

  function tokenize(expr) {
    const text = String(expr).trim();
    const tokens = [];
    let index = 0;
    while (index < text.length) {
      TOKEN.lastIndex = index;
      const m = TOKEN.exec(text);
      if (!m) throw new Error(`dice: expressao invalida "${expr}" na posicao ${index}`);
      if (m[2] !== undefined) {
        tokens.push({ t: 'dice', count: m[1] === '' ? 1 : Number(m[1]), sides: Number(m[2]) });
      } else if (m[3] !== undefined) {
        tokens.push({ t: 'num', value: Number(m[3]) });
      } else if (m[4] !== undefined) {
        tokens.push({ t: 'var', name: m[4] });
      } else {
        tokens.push({ t: 'op', value: m[5] });
      }
      index = TOKEN.lastIndex;
    }
    return tokens;
  }

  function variable(vars, name, expr) {
    if (vars && Object.prototype.hasOwnProperty.call(vars, name) && typeof vars[name] === 'number') {
      return vars[name];
    }
    throw new Error(`dice: variavel desconhecida "${name}" em "${expr}"`);
  }

  // Cada valor intermediario e { terms:[{count,sides,sign}], flat }.
  function parse(expr, vars) {
    if (typeof expr === 'number') return { terms: [], flat: expr };
    if (typeof expr !== 'string' || expr.trim() === '') {
      throw new Error(`dice: expressao vazia ou invalida (${expr})`);
    }
    const tokens = tokenize(expr);
    let pos = 0;
    const peekOp = (ops) => {
      const tk = tokens[pos];
      return tk && tk.t === 'op' && ops.includes(tk.value) ? tk.value : null;
    };
    const negate = (v) => ({ terms: v.terms.map((x) => ({ ...x, sign: -x.sign })), flat: -v.flat });

    function factor() {
      const tk = tokens[pos++];
      if (!tk) throw new Error(`dice: expressao incompleta "${expr}"`);
      if (tk.t === 'num') return { terms: [], flat: tk.value };
      if (tk.t === 'var') return { terms: [], flat: variable(vars, tk.name, expr) };
      if (tk.t === 'dice') {
        if (tk.sides < 1) throw new Error(`dice: dado invalido em "${expr}"`);
        return { terms: [{ count: tk.count, sides: tk.sides, sign: 1 }], flat: 0 };
      }
      if (tk.value === '-') return negate(factor());
      if (tk.value === '+') return factor();
      if (tk.value === '(') {
        const inner = sum();
        if (!peekOp([')'])) throw new Error(`dice: falta ")" em "${expr}"`);
        pos++;
        return inner;
      }
      throw new Error(`dice: simbolo inesperado "${tk.value}" em "${expr}"`);
    }

    function product() {
      let left = factor();
      while (peekOp(['*'])) {
        pos++;
        const right = factor();
        if (left.terms.length && right.terms.length) {
          throw new Error(`dice: multiplicacao entre dados em "${expr}"`);
        }
        if (!left.terms.length && !right.terms.length) {
          left = { terms: [], flat: left.flat * right.flat };
        } else {
          const dicePart = left.terms.length ? left : right;
          const k = left.terms.length ? right.flat : left.flat;
          left = {
            terms: dicePart.terms.map((x) => ({ count: x.count * Math.abs(k), sides: x.sides, sign: k < 0 ? -x.sign : x.sign })),
            flat: dicePart.flat * k,
          };
        }
      }
      return left;
    }

    function sum() {
      let acc = product();
      let op = peekOp(['+', '-']);
      while (op) {
        pos++;
        let right = product();
        if (op === '-') right = negate(right);
        acc = { terms: acc.terms.concat(right.terms), flat: acc.flat + right.flat };
        op = peekOp(['+', '-']);
      }
      return acc;
    }

    const result = sum();
    if (pos !== tokens.length) throw new Error(`dice: sobra de simbolos em "${expr}"`);
    return result;
  }

  function formatParsed(parsed) {
    const parts = [];
    for (const term of parsed.terms) {
      if (term.count <= 0) continue;
      const text = `${term.count}d${term.sides}`;
      if (!parts.length) parts.push(term.sign < 0 ? `-${text}` : text);
      else parts.push(`${term.sign < 0 ? '-' : '+'} ${text}`);
    }
    const flat = parsed.flat;
    if (!parts.length) return String(flat);
    if (flat > 0) parts.push(`+ ${flat}`);
    if (flat < 0) parts.push(`- ${-flat}`);
    return parts.join(' ');
  }

  function format(expr, vars) {
    return formatParsed(parse(expr, vars));
  }

  // opts: { rng, vars, crit (dobra a quantidade de dados), minDie (valores menores viram minDie) }
  function roll(expr, opts) {
    const { rng, vars, crit = false, minDie = 0 } = opts || {};
    if (!rng || typeof rng.die !== 'function') throw new Error('dice.roll: rng obrigatorio');
    const parsed = parse(expr, vars);
    const terms = parsed.terms.map((t) => ({ ...t, count: crit ? t.count * 2 : t.count }));
    const dice = [];
    let total = parsed.flat;
    for (const term of terms) {
      for (let i = 0; i < term.count; i++) {
        const raw = rng.die(term.sides);
        const value = minDie && raw < minDie ? Math.min(minDie, term.sides) : raw;
        const die = { sides: term.sides, value, sign: term.sign };
        if (value !== raw) die.raw = raw;
        dice.push(die);
        total += term.sign * value;
      }
    }
    return {
      expression: formatParsed({ terms, flat: parsed.flat }),
      dice,
      modifier: parsed.flat,
      total,
    };
  }

  function average(expr, vars) {
    const parsed = parse(expr, vars);
    return parsed.terms.reduce((acc, t) => acc + t.sign * t.count * (t.sides + 1) / 2, parsed.flat);
  }

  const dice = { parse, roll, average, format };
  (RPG.core = RPG.core || {}).dice = dice;
})(globalThis.RPG = globalThis.RPG || {});
