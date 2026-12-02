(function (RPG) {
  'use strict';

  // Icones proprios em traco simples (24 x 24).
  const PATHS = Object.freeze({
    d20: ['M12 2 21 7v10l-9 5-9-5V7z', 'M12 6.5 17 15H7z', 'M12 2v4.5M3 7l4 8M21 7l-4 8M7 15l5 7 5-7'],
    save: ['M4 4h12l4 4v12H4z', 'M8 4v5h7V4', 'M7 20v-6h10v6'],
    menu: ['M4 7h16', 'M4 12h16', 'M4 17h16'],
    close: ['M6 6l12 12', 'M18 6 6 18'],
  });

  function icon(name) {
    const { svg } = RPG.ui.dom;
    return svg('svg', {
      viewBox: '0 0 24 24', class: 'icon', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.7',
      'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false',
    }, (PATHS[name] || []).map((d) => svg('path', { d })));
  }

  const ui = (RPG.ui = RPG.ui || {});
  (ui.components = ui.components || {}).icon = icon;
})(globalThis.RPG = globalThis.RPG || {});
