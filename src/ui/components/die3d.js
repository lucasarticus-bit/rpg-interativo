(function (RPG) {
  'use strict';

  // Dados 3D animados (d4, d6, d8, d10, d12, d20), so visual.
  // O valor mostrado vem sempre do motor de regras; a animacao nunca sorteia nada.
  // Baseado em "die-3d" 1.1.6, de Randy Vroegop (MIT). Aviso em docs/LICENCAS_TERCEIROS.md.
  const FACES = Object.freeze({ 4: 8, 6: 6, 8: 8, 10: 10, 12: 12, 20: 20 });
  const MAX_DICE = 8; // acima disso so a lista textual
  const BASE_TIME = 1.1; // segundos
  const STEP_TIME = 0.18; // cada dado para um pouco depois do anterior

  const reducedMotion = () => Boolean(globalThis.matchMedia && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function faceNodes(sides) {
    const { h } = RPG.ui.dom;
    const out = [];
    for (let n = 1; n <= FACES[sides]; n += 1) {
      out.push(h('div', { class: `face face-${n}` }, sides === 6 ? String(n) : null));
    }
    return out;
  }

  // Um dado. `final` e o valor (1..sides) que ele deve mostrar.
  function create(sides, final, options) {
    const { h } = RPG.ui.dom;
    const opts = options || {};
    const time = opts.animate === false ? 0 : (opts.time || BASE_TIME);
    const body = h('div', { class: 'die3d-body' }, faceNodes(sides));
    const apply = () => body.setAttribute('data-face', String(final));
    // Opacidade e filtro achatariam o 3D: estados viram cores do proprio dado.
    let palette = ['var(--c-surface-3)', 'var(--c-surface-2)', 'var(--c-accent-strong)'];
    if (opts.dropped) palette = ['var(--c-bg-2)', 'var(--c-bg)', 'var(--c-text-muted)'];
    else if (opts.natural === 20) palette = ['var(--c-success-bg)', '#1f4026', 'var(--c-success)'];
    else if (opts.natural === 1) palette = ['var(--c-danger-bg)', '#2c1411', 'var(--c-danger)'];
    const el = h('div', {
      class: ['die3d', `die3d-d${sides}`, opts.dropped && 'is-dropped', opts.natural && `is-natural-${opts.natural}`],
      style: {
        '--die-size': `${opts.size || 56}px`,
        '--roll-time': `${time}s`,
        '--total-rolls': '0turn',
        '--die-color-even': palette[0],
        '--die-color-odd': palette[1],
        '--value-color': palette[2],
        '--contrast-active': '1.6',
      },
    }, body);
    const raf = globalThis.requestAnimationFrame;
    // Sem animacao (ou fora do navegador) o dado ja nasce na posicao final.
    if (!time || typeof raf !== 'function') apply();
    else raf(() => raf(apply));
    return el;
  }

  // dice: lista como a de diceList ({ sides, value, sign, dropped }). options: { size, animate }
  // Devolve null quando nao ha o que desenhar (dados sem faces, ou muitos dados).
  function stage(dice, options) {
    const { h } = RPG.ui.dom;
    const opts = options || {};
    const list = RPG.ui.diceLogic.diceList(dice)
      .filter((d) => FACES[d.sides] && Number.isInteger(d.value) && d.value >= 1 && d.value <= d.sides);
    if (!list.length || list.length > MAX_DICE) return null;
    const animate = opts.animate !== false && !reducedMotion();
    return h('div', { class: 'die3d-stage', 'aria-hidden': 'true', testid: opts.testid || 'dice-stage' },
      list.map((d, index) => create(d.sides, d.value, {
        size: opts.size,
        animate,
        time: BASE_TIME + STEP_TIME * index,
        dropped: d.dropped,
        natural: d.sides === 20 && (d.value === 20 || d.value === 1) ? d.value : null,
      })));
  }

  const ui = (RPG.ui = RPG.ui || {});
  ui.die3d = { FACES, MAX_DICE, create, stage };
  (ui.components = ui.components || {}).diceStage = stage;
})(globalThis.RPG = globalThis.RPG || {});
