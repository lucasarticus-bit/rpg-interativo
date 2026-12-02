(function (RPG) {
  'use strict';

  const MAX_PIPS = 10;

  // Lista somente leitura de recursos: [{ key, name, current, max }]
  function resourceList(resources, options) {
    const { h } = RPG.ui.dom;
    const { testid, emptyText } = options || {};
    if (!resources || !resources.length) {
      return h('p', { class: 'muted', testid }, emptyText || 'Nenhum recurso limitado.');
    }
    return h('ul', { class: 'resources', testid },
      resources.map((r) => {
        const pips = Number.isInteger(r.max) && r.max > 0 && r.max <= MAX_PIPS;
        return h('li', { class: 'resource', testid: testid ? `${testid}-${r.key}` : null },
          h('span', { class: 'resource-name' }, r.name || r.key),
          h('span', { class: 'resource-value' },
            pips ? h('span', { class: 'pips', 'aria-hidden': 'true' },
              Array.from({ length: r.max }, (_, i) => h('span', { class: ['pip', i < r.current && 'is-full'] }))) : null,
            h('span', { class: 'resource-count' }, `${r.current}/${r.max}`)));
      }));
  }

  const ui = (RPG.ui = RPG.ui || {});
  (ui.components = ui.components || {}).resourceList = resourceList;
})(globalThis.RPG = globalThis.RPG || {});
