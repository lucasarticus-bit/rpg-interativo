(function (RPG) {
  'use strict';

  // Retratos vetoriais proprios (96 x 96), descritos como dados: [tag, atributos].
  const p = (d, fill, extra) => ['path', { d, fill, ...(extra || {}) }];
  const line = (d, stroke, width) => ['path', {
    d, fill: 'none', stroke, 'stroke-width': width || 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
  }];
  const dot = (cx, cy, r, fill) => ['circle', { cx, cy, r, fill }];
  const background = (fill, ring) => [
    ['rect', { x: 0, y: 0, width: 96, height: 96, fill }],
    ['circle', { cx: 48, cy: 44, r: 34, fill: 'none', stroke: ring, 'stroke-width': 1.5, opacity: 0.55 }],
  ];

  const DESIGNS = {
    // Cavaleiro com elmo e sol no peito.
    paladin: () => [
      ...background('#1d2742', '#e2b552'),
      line('M48 3v8M20 11l6 6M76 11l-6 6M8 36h8M88 36h-8', '#e2b552', 2),
      p('M10 96c2-20 16-29 38-29s36 9 38 29z', '#7d8798'),
      p('M26 71c8 8 36 8 44 0l4 4c-10 14-42 14-52 0z', '#c9d0da'),
      p('M25 42C25 22 35 13 48 13s23 9 23 29v17c-5 10-13 15-23 15s-18-5-23-15z', '#aeb7c4'),
      p('M32 38h32v8H52v22h-8V46H32z', '#15181f'),
      dot(39, 42, 2.2, '#9fd8ff'), dot(57, 42, 2.2, '#9fd8ff'),
      p('M45 13h6v25h-6z', '#e2b552'),
      dot(48, 85, 6, '#e2b552'),
      line('M48 74v4M48 92v4M37 85h4M55 85h4M40 77l3 3M56 77l-3 3', '#e2b552', 1.6),
    ],
    // Draconato vermelho.
    dragonborn: () => [
      ...background('#3a1714', '#f08a4b'),
      p('M10 96c3-18 17-27 38-27s35 9 38 27z', '#5a626e'),
      p('M28 33 8 9c15 3 25 10 29 20zM68 33 88 9c-15 3-25 10-29 20z', '#e6d3ab'),
      p('M22 40 9 44l15 8zM74 40l13 4-15 8z', '#8e2a22'),
      p('M48 17c17 0 28 12 28 28 0 12-7 17-11 22-4 7-8 12-17 12s-13-5-17-12c-4-5-11-10-11-22 0-16 11-28 28-28z', '#b8382c'),
      p('M36 53c4-4 20-4 24 0 3 7-2 20-12 20s-15-13-12-20z', '#cf5a3c'),
      p('M29 40l14 4-3 6c-6 0-10-3-11-10zM67 40l-14 4 3 6c6 0 10-3 11-10z', '#ffd257'),
      p('M36 42.500l2 0 0 6-2-1zM60 42.500l-2 0 0 6 2-1z', '#25100c'),
      line('M25 37l18 5M71 37l-18 5M40 25l8 6 8-6M43 33l5 4 5-4', '#6d1d17', 2.4),
      dot(43, 58, 1.8, '#3a1210'), dot(53, 58, 1.8, '#3a1210'),
      line('M39 66c6 3 12 3 18 0', '#3a1210', 2),
      p('M41 66.500l2.500 6 2.500-5zM55 66.500l-2.500 6-2.500-5z', '#f4ead3'),
    ],
    // Orc com topete e presas.
    orc: () => [
      ...background('#1c2a19', '#9dbd6a'),
      p('M10 96c3-19 17-28 38-28s35 9 38 28z', '#6b4a2f'),
      line('M24 76l12 20M72 76 60 96', '#3f2a19', 5),
      p('M24 38 7 27c1 14 7 22 18 24zM72 38l17-11c-1 14-7 22-18 24z', '#6c8c47'),
      p('M48 20c16 0 26 11 26 27 0 19-12 31-26 31S22 66 22 47c0-16 10-27 26-27z', '#7fa354'),
      p('M42 22c0-13 3-17 6-19 3 2 6 6 6 19z', '#241a14'),
      p('M27 40l17 3-1 5-15-2zM69 40l-17 3 1 5 15-2z', '#3d5229'),
      dot(37, 49, 2.6, '#ffc247'), dot(59, 49, 2.6, '#ffc247'),
      p('M43 52h10l3 9c-4 3-12 3-16 0z', '#6c8c47'),
      line('M35 68c8-4 18-4 26 0', '#2b3a1d', 2.6),
      p('M36 68.500c-1-5 0-9 2-12l4 11zM60 68.500c1-5 0-9-2-12l-4 11z', '#f1e8cf'),
    ],
    // Orc veterano: elmo de ferro, cicatriz e barba grisalha.
    orc_veteran: () => [
      ...background('#262527', '#b9b3a6'),
      p('M8 96c3-20 18-28 40-28s37 8 40 28z', '#565d66'),
      dot(20, 85, 3, '#c0a063'), dot(76, 85, 3, '#c0a063'),
      p('M24 42 8 34c1 13 6 19 17 21zM72 42l16-8c-1 13-6 19-17 21z', '#6f7f63'),
      p('M48 23c16 0 25 11 25 26 0 18-11 29-25 29S23 67 23 49c0-15 9-26 25-26z', '#85967a'),
      p('M31 62c4 20 12 28 17 30 5-2 13-10 17-30-10 6-24 6-34 0z', '#c8c6bd'),
      p('M20 42c0-19 12-30 28-30s28 11 28 30l-12-3-8 3-4-6h-8l-4 6-8-3z', '#6e747d'),
      p('M45 10h6v28h-6z', '#9aa1ab'),
      line('M24 33h48', '#9aa1ab', 2.5),
      dot(37, 49, 2.4, '#ff9d3d'), dot(59, 49, 2.4, '#ff9d3d'),
      line('M62 37 54 62M59 45l5 2M55 55l5 2', '#d9a79b', 2),
      line('M37 66c7-3 15-3 22 0', '#35402e', 2.6),
      p('M38 66.500c-1-5 0-9 2-12l4 11zM58 66.500l1-6-5-1-1 6z', '#e9dfc3'),
    ],
    // Figura encapuzada para qualquer outro personagem.
    generic: () => [
      ...background('#2a2320', '#d9a441'),
      p('M10 96c3-20 17-30 38-30s35 10 38 30z', '#4b3b2d'),
      p('M20 66C20 30 32 12 48 12s28 18 28 54c-8 8-18 12-28 12s-28-4-28-12z', '#5d4936'),
      dot(48, 48, 17, '#1b1512'),
      dot(42, 46, 2.2, '#f0c466'), dot(54, 46, 2.2, '#f0c466'),
    ],
  };

  const BY_ID = Object.freeze({
    pc_paladin: 'paladin', pc_fighter: 'dragonborn', npc_orc: 'orc', npc_orc_veteran: 'orc_veteran',
  });
  const BY_RACE = Object.freeze({ dragonborn: 'dragonborn', orc: 'orc' });

  function portraitKey(character) {
    const c = character || {};
    return BY_ID[c.id] || BY_RACE[c.race_id] || 'generic';
  }

  const portraitShapes = (character) => DESIGNS[portraitKey(character)]();

  // So imagens embutidas: um salvamento importado nao pode apontar para recursos externos.
  const isSafePortrait = (value) => typeof value === 'string'
    && value.startsWith('data:image/') && RPG.ui.dom.isSafeUrl(value);

  function portrait(character, options) {
    const { h, svg } = RPG.ui.dom;
    const { size, decorative, testid } = options || {};
    const className = ['portrait', `portrait-${size || 'md'}`];
    const label = `Retrato de ${(character && character.name) || 'personagem'}`;
    if (character && isSafePortrait(character.portrait)) {
      return h('img', { class: className, src: character.portrait, alt: decorative ? '' : label, testid });
    }
    return svg('svg', {
      viewBox: '0 0 96 96', class: className, testid, focusable: 'false',
      role: decorative ? null : 'img', 'aria-label': decorative ? null : label,
      'aria-hidden': decorative ? true : null,
    }, portraitShapes(character).map(([tag, attrs]) => svg(tag, attrs)));
  }

  const ui = (RPG.ui = RPG.ui || {});
  Object.assign(ui.components = ui.components || {}, { portrait, portraitKey, portraitShapes, isSafePortrait });
})(globalThis.RPG = globalThis.RPG || {});
