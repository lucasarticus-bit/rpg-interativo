(function (RPG) {
  'use strict';

  const number = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  // Somente apresentacao: proporcoes e cor da barra.
  function hpModel(current, max, temp) {
    const top = Math.max(0, number(max));
    const value = clamp(number(current), 0, top);
    const extra = Math.max(0, number(temp));
    const pct = top ? (value / top) * 100 : 0;
    const tempPct = top ? Math.min(100, (extra / top) * 100) : 0;
    const tempStart = Math.min(pct, 100 - tempPct);
    let tone = 'high';
    if (pct <= 0) tone = 'empty';
    else if (pct <= 25) tone = 'low';
    else if (pct <= 50) tone = 'mid';
    const text = `${value} de ${top} pontos de vida${extra ? `, mais ${extra} temporários` : ''}`;
    return { current: value, max: top, temp: extra, pct, tempPct, tempStart, tone, text };
  }

  function hpBar({ current, max, temp, label, testid, compact }) {
    const { h } = RPG.ui.dom;
    const m = hpModel(current, max, temp);
    return h('div', { class: ['hp', `hp-${m.tone}`, compact && 'hp-compact'], testid },
      h('div', { class: 'hp-text', 'aria-hidden': 'true' },
        h('span', { class: 'hp-label' }, 'PV'),
        h('span', null, h('strong', null, m.current), ` / ${m.max}`,
          m.temp ? h('span', { class: 'hp-temp-text' }, ` +${m.temp} temp.`) : null)),
      h('div', {
        class: 'hp-track', role: 'meter', 'aria-label': label || 'Pontos de vida',
        'aria-valuemin': 0, 'aria-valuemax': m.max, 'aria-valuenow': m.current, 'aria-valuetext': m.text,
      },
      h('span', { class: 'hp-fill', style: { width: `${m.pct}%` } }),
      m.temp ? h('span', { class: 'hp-temp', style: { left: `${m.tempStart}%`, width: `${m.tempPct}%` } }) : null));
  }

  const ui = (RPG.ui = RPG.ui || {});
  Object.assign(ui.components = ui.components || {}, { hpModel, hpBar });
})(globalThis.RPG = globalThis.RPG || {});
