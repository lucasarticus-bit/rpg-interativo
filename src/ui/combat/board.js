(function (RPG) {
  'use strict';

  // Tabuleiro: apenas desenha o estado e os destaques recebidos.
  const TERRAIN = Object.freeze({
    wall: { label: 'Parede', mark: '▦' },
    difficult: { label: 'Terreno difícil', mark: '≈' },
    half_cover: { label: 'Meia cobertura', mark: '½' },
    three_quarters_cover: { label: 'Cobertura de três quartos', mark: '¾' },
  });
  const ARROWS = Object.freeze({
    ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  });

  const key = (x, y) => `${x},${y}`;
  const clamp = (v, max) => Math.max(0, Math.min(max, v));

  const statusWord = (status) => RPG.ui.format.status(status).label.toLowerCase();

  function token(db, participant, current) {
    const { h } = RPG.ui.dom;
    const row = RPG.ui.format.find(db, 'characters', participant.character_id) || { id: participant.id, name: participant.name };
    const pct = RPG.ui.components.hpModel(participant.hp, participant.max_hp, participant.temp_hp);
    return h('span', {
      class: ['token', `team-${participant.team}`, `hp-${pct.tone}`, `is-${participant.status}`,
        participant.id === current && 'is-turn'],
    },
    RPG.ui.components.portrait(row, { size: 'token', decorative: true }),
    h('span', { class: 'token-hp' }, h('span', { class: 'hp-fill', style: { width: `${pct.pct}%` } })),
    participant.status === 'ok' ? null
      : h('span', { class: 'token-status', 'aria-hidden': 'true' }, participant.status === 'dead' ? '✕' : '…'));
  }

  // options: {
  //   state, db, cursor:{x,y}, current, selected,
  //   reach: Map("x,y" -> custo), area: Set, targets: Set(pid), blockedTargets: Set(pid), chosen: Set(pid),
  //   onCell(x,y), onCursor(x,y)
  // }
  function render(options) {
    const { h } = RPG.ui.dom;
    const { state, db, current, selected } = options;
    const { width, height } = state.map;
    const cursor = {
      x: clamp(options.cursor.x, width - 1), y: clamp(options.cursor.y, height - 1),
    };
    const terrain = new Map(state.map.cells.map((c) => [key(c.x, c.y), c.terrain]));
    const occupants = new Map();
    for (const p of Object.values(state.participants)) {
      if (p.status === 'fled') continue;
      const k = key(p.x, p.y);
      if (!occupants.has(k)) occupants.set(k, []);
      occupants.get(k).push(p);
    }
    const cells = new Map();

    function move(x, y) {
      const next = { x: clamp(x, width - 1), y: clamp(y, height - 1) };
      const previous = cells.get(key(cursor.x, cursor.y));
      const target = cells.get(key(next.x, next.y));
      if (previous) previous.setAttribute('tabindex', '-1');
      cursor.x = next.x;
      cursor.y = next.y;
      target.setAttribute('tabindex', '0');
      options.onCursor(next.x, next.y);
      RPG.ui.dom.focus(target);
    }

    function cell(x, y) {
      const k = key(x, y);
      const kind = terrain.get(k) || null;
      // Quem esta de pe vem primeiro; os caidos aparecem atras.
      const here = (occupants.get(k) || []).slice()
        .sort((a, b) => Number(a.status === 'dead') - Number(b.status === 'dead'));
      const cost = options.reach.get(k);
      const inArea = options.area.has(k);
      const isTarget = here.some((p) => options.targets.has(p.id));
      const isChosen = here.some((p) => options.chosen.has(p.id));
      const labels = [`Coluna ${x}, linha ${y}`];
      if (kind) labels.push(TERRAIN[kind].label);
      for (const p of here) {
        labels.push(`${p.name}, ${statusWord(p.status)}, ${p.hp} de ${p.max_hp} PV${p.id === current ? ', turno atual' : ''}`);
      }
      if (cost !== undefined) labels.push(`alcançável por ${cost} pés`);
      if (isChosen) labels.push('alvo escolhido');
      else if (isTarget) labels.push('alvo ao alcance');
      if (inArea) labels.push('na área do efeito');
      const el = h('button', {
        type: 'button',
        class: ['cell', kind && `terrain-${kind}`, cost !== undefined && 'is-reach', inArea && 'is-area',
          isTarget && 'is-target', isChosen && 'is-chosen', here.length > 1 && 'is-shared',
          here.some((p) => p.id === selected) && 'is-selected'],
        testid: `cell-${x}-${y}`,
        tabindex: x === cursor.x && y === cursor.y ? '0' : '-1',
        'aria-label': labels.join('. '),
        title: labels.slice(1).join(' · ') || null,
        onClick: () => { options.onCursor(x, y); return options.onCell(x, y); },
        onKeydown: (event) => {
          const delta = ARROWS[event.key];
          if (!delta) return;
          event.preventDefault();
          move(x + delta[0], y + delta[1]);
        },
      },
      kind ? h('span', { class: 'terrain-mark', 'aria-hidden': 'true' }, TERRAIN[kind].mark) : null,
      here.map((p) => token(db, p, current)),
      cost !== undefined && !here.length ? h('span', { class: 'cell-cost', 'aria-hidden': 'true' }, cost) : null);
      cells.set(k, el);
      return el;
    }

    const grid = h('div', {
      class: 'board', role: 'group', testid: 'board',
      'aria-label': `Tabuleiro ${width} por ${height}. Use as setas para andar entre os quadrados e Enter para escolher.`,
      style: { '--columns': width },
    }, Array.from({ length: height }, (_, y) => Array.from({ length: width }, (__, x) => cell(x, y))));

    const legend = (className, mark, text) => h('li', null,
      h('span', { class: ['swatch', className], 'aria-hidden': 'true' }, mark || ''), text);
    return h('div', { class: 'board-wrap' },
      h('div', { class: 'board-scroll' }, grid),
      h('ul', { class: 'legend', testid: 'board-legend', 'aria-label': 'Legenda' },
        Object.entries(TERRAIN).map(([id, t]) => legend(`terrain-${id}`, t.mark, t.label)),
        legend('is-reach', '15', 'Alcançável (custo em pés)'),
        legend('is-target', '', 'Alvo ao alcance'),
        legend('is-area', '', 'Área do efeito'),
        legend('is-turn', '', 'Turno atual')),
      h('p', { class: 'muted' }, '1 quadrado = 5 pés.'));
  }

  (RPG.ui = RPG.ui || {}).combatBoard = { render, TERRAIN, key };
})(globalThis.RPG = globalThis.RPG || {});
