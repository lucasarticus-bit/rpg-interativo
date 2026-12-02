(function (RPG) {
  'use strict';

  // Tabuleiro de quadrados de 5 pes (S-1, S-2, S-6, S-7, S-8).
  const combat = (RPG.combat = RPG.combat || {});
  const X = (combat.internal = combat.internal || {});

  const FILLING = ['wall', 'half_cover', 'three_quarters_cover'];
  const COVER_RANK = { none: 0, half: 1, three_quarters: 2, total: 3 };
  const DIRS = [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];

  const feet = () => RPG.core.rules.constants.SQUARE_FEET;

  function distance(a, b) {
    return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) * feet();
  }

  function inBounds(state, x, y) {
    return x >= 0 && y >= 0 && x < state.map.width && y < state.map.height;
  }

  function terrainAt(state, x, y) {
    const cell = state.map.cells.find((c) => c.x === x && c.y === y);
    return cell ? cell.terrain : null;
  }

  // Parede ou objeto que preenche o quadrado.
  function isFilled(state, x, y) {
    return FILLING.includes(terrainAt(state, x, y));
  }

  function occupantAt(state, x, y, excludePid) {
    for (const p of Object.values(state.participants)) {
      if (p.id !== excludePid && X.present(p) && p.x === x && p.y === y) return p;
    }
    return null;
  }

  function point(state, ref) {
    if (typeof ref === 'string') {
      const p = state.participants[ref];
      return { x: p.x, y: p.y };
    }
    return { x: ref.x, y: ref.y };
  }

  // Percurso exato do centro de a ao centro de b: quadrados intermediarios cruzados e cantos atravessados.
  function trace(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const nx = Math.abs(dx);
    const ny = Math.abs(dy);
    const sx = Math.sign(dx);
    const sy = Math.sign(dy);
    let x = a.x;
    let y = a.y;
    let ix = 0;
    let iy = 0;
    const cells = [];
    const corners = [];
    while (ix < nx || iy < ny) {
      const horizontal = (1 + 2 * ix) * ny;
      const vertical = (1 + 2 * iy) * nx;
      if (iy >= ny || (ix < nx && horizontal < vertical)) {
        x += sx; ix += 1;
      } else if (ix >= nx || vertical < horizontal) {
        y += sy; iy += 1;
      } else {
        corners.push([{ x: x + sx, y }, { x, y: y + sy }]);
        x += sx; y += sy; ix += 1; iy += 1;
      }
      if (x !== b.x || y !== b.y) cells.push({ x, y });
    }
    return { cells, corners };
  }

  function lineOfSight(state, a, b) {
    const t = trace(point(state, a), point(state, b));
    if (t.cells.some((c) => terrainAt(state, c.x, c.y) === 'wall')) return false;
    return !t.corners.some((pair) => pair.every((c) => terrainAt(state, c.x, c.y) === 'wall'));
  }

  // Cobertura do alvo em relacao ao atacante (pid ou ponto). So terreno e criaturas (S-1).
  function terrainCover(state, from, targetPid) {
    const a = point(state, from);
    const target = state.participants[targetPid];
    const b = { x: target.x, y: target.y };
    if (!lineOfSight(state, a, b)) return 'total';
    let best = 'none';
    const raise = (grade) => { if (COVER_RANK[grade] > COVER_RANK[best]) best = grade; };
    const attackerPid = typeof from === 'string' ? from : null;
    for (const c of trace(a, b).cells) {
      const terrain = terrainAt(state, c.x, c.y);
      if (terrain === 'half_cover') raise('half');
      if (terrain === 'three_quarters_cover') raise('three_quarters');
      const creature = occupantAt(state, c.x, c.y, targetPid);
      if (creature && creature.id !== attackerPid) raise('half');
    }
    return best;
  }

  // Inclui a cobertura temporaria de aura (Castigo Protetor).
  function cover(state, attackerRef, targetPid) {
    const base = terrainCover(state, attackerRef, targetPid);
    if (base === 'total') return base;
    const aura = X.auraCover ? X.auraCover(state, targetPid) : 'none';
    return COVER_RANK[aura] > COVER_RANK[base] ? aura : base;
  }

  function directionVector(direcao) {
    if (!direcao) return null;
    const x = Number(direcao.x) || 0;
    const y = Number(direcao.y) || 0;
    if (x === 0 && y === 0) return null;
    if (Math.abs(x) <= 1 && Math.abs(y) <= 1) return { x: Math.sign(x), y: Math.sign(y) };
    // Vetor longo: aproxima para a mais proxima das 8 direcoes.
    const step = Math.round(Math.atan2(y, x) / (Math.PI / 4));
    const angle = step * (Math.PI / 4);
    return { x: Math.round(Math.cos(angle)), y: Math.round(Math.sin(angle)) };
  }

  // Moldes para leste (reto) e sudeste (diagonal); as demais direcoes sao rotacoes de 90 graus (S-2).
  function template(shape, size, width, diagonal) {
    const n = Math.floor(size / feet());
    const out = [];
    if (shape === 'cone') {
      if (!diagonal) {
        for (let dx = 1; dx <= n; dx++) {
          const half = Math.floor(dx / 2);
          for (let dy = -half; dy <= half; dy++) out.push([dx, dy]);
        }
      } else {
        for (let dx = 1; dx <= n; dx++) {
          for (let dy = 1; dy <= n; dy++) if (dx + dy <= n + 1) out.push([dx, dy]);
        }
      }
    } else if (shape === 'line') {
      const w = Math.max(1, Math.floor((width || feet()) / feet()));
      for (let i = 1; i <= n; i++) {
        for (let k = 0; k < w; k++) {
          const off = k % 2 === 0 ? k / 2 : -(k + 1) / 2;
          if (!diagonal) out.push([i, off]);
          else out.push([i + (off < 0 ? -off : 0), i + (off > 0 ? off : 0)]);
        }
      }
    } else {
      // emanacao, esfera, cubo: todos os quadrados ate o raio
      for (let dx = -n; dx <= n; dx++) {
        for (let dy = -n; dy <= n; dy++) {
          if (dx || dy || shape !== 'emanation') out.push([dx, dy]);
        }
      }
    }
    return out;
  }

  function areaCells(state, origem, area, direcao) {
    const origin = point(state, origem);
    const shape = area.shape;
    const radial = shape !== 'cone' && shape !== 'line';
    const dir = radial ? { x: 1, y: 0 } : directionVector(direcao);
    if (!dir) return [];
    const diagonal = dir.x !== 0 && dir.y !== 0;
    // Numero de rotacoes de 90 graus a partir do molde base.
    const base = diagonal ? { x: 1, y: 1 } : { x: 1, y: 0 };
    let turns = 0;
    let v = base;
    while ((v.x !== dir.x || v.y !== dir.y) && turns < 4) {
      v = { x: -v.y || 0, y: v.x };
      turns += 1;
    }
    const out = [];
    for (const [tx, ty] of template(shape, area.size, area.width, diagonal)) {
      let dx = tx;
      let dy = ty;
      for (let i = 0; i < turns; i++) [dx, dy] = [-dy, dx];
      const x = origin.x + dx;
      const y = origin.y + dy;
      if (!inBounds(state, x, y)) continue;
      if (terrainAt(state, x, y) === 'wall') continue;
      if (!lineOfSight(state, origin, { x, y })) continue;
      out.push({ x: x || 0, y: y || 0 });
    }
    return out;
  }

  // Regra de quina (S-6).
  function cutsCorner(state, from, to) {
    if (from.x === to.x || from.y === to.y) return false;
    return isFilled(state, to.x, from.y) || isFilled(state, from.x, to.y);
  }

  function passable(state, mover, x, y) {
    if (!inBounds(state, x, y) || isFilled(state, x, y)) return null;
    const other = occupantAt(state, x, y, mover.id);
    if (other && other.team !== mover.team && !X.incapacitated(state, other.id)) return null;
    return { other };
  }

  // Custo em pes para entrar no quadrado (p. 14): extras de terreno dificil, rastejar e arrastar.
  function stepCost(state, mover, x, y, opts) {
    const unit = feet();
    let cost = unit;
    const other = occupantAt(state, x, y, mover.id);
    if (terrainAt(state, x, y) === 'difficult' || (other && other.team !== mover.team)) cost += unit;
    if (opts.prone) cost += unit;
    if (opts.dragging) cost += unit;
    return cost;
  }

  // Dijkstra. opts: { budget (pes), noOA, fears:[pontos] }
  function search(state, pid, opts) {
    const mover = state.participants[pid];
    const o = opts || {};
    const budget = o.budget === undefined ? X.movementLeft(state, pid) : o.budget;
    const costOpts = {
      prone: X.has(state, pid, 'prone'),
      dragging: X.draggedBy(state, pid).some((id) => !X.isLightToDrag(state, pid, id)),
    };
    const fears = X.fearSources(state, pid).map((id) => point(state, id));
    const dragged = X.draggedBy(state, pid);
    const threats = o.noOA || (mover.turn && mover.turn.disengaged)
      ? [] : X.threats(state, pid).filter((t) => !dragged.includes(t.pid));
    const key = (x, y) => `${x},${y}`;
    const start = { x: mover.x, y: mover.y, cost: 0, risk: 0, path: [] };
    const best = new Map([[key(start.x, start.y), start]]);
    const open = [start];
    const better = (a, b) => a.cost < b.cost || (a.cost === b.cost && a.risk < b.risk);
    while (open.length) {
      let index = 0;
      for (let i = 1; i < open.length; i++) if (better(open[i], open[index])) index = i;
      const node = open.splice(index, 1)[0];
      if (best.get(key(node.x, node.y)) !== node) continue;
      for (const [dx, dy] of DIRS) {
        const x = node.x + dx;
        const y = node.y + dy;
        if (!passable(state, mover, x, y)) continue;
        if (cutsCorner(state, node, { x, y })) continue;
        if (fears.some((f) => distance({ x, y }, f) < distance(node, f))) continue;
        const cost = node.cost + stepCost(state, mover, x, y, costOpts);
        if (cost > budget) continue;
        const risk = node.risk + threats.filter((t) =>
          distance(node, t) <= t.reach && distance({ x, y }, t) > t.reach).length;
        const next = { x, y, cost, risk, path: node.path.concat([{ x, y }]) };
        const prev = best.get(key(x, y));
        if (!prev || better(next, prev)) {
          best.set(key(x, y), next);
          open.push(next);
        }
      }
    }
    return Array.from(best.values());
  }

  // So destinos onde o participante pode terminar.
  function reachable(state, pid, opts) {
    const mover = state.participants[pid];
    if (!mover || !X.conscious(mover)) return [];
    const budget = opts && opts.budget !== undefined ? opts.budget : X.movementLeft(state, pid);
    if (budget <= 0 || X.speed(state, pid) <= 0) return [];
    return search(state, pid, { ...(opts || {}), budget })
      .filter((n) => n.path.length && !occupantAt(state, n.x, n.y, pid))
      .map((n) => ({ x: n.x, y: n.y, cost: n.cost, path: n.path }))
      .sort((a, b) => a.y - b.y || a.x - b.x);
  }

  X.cellKey = (c) => `${c.x},${c.y}`;
  X.terrainAt = terrainAt;
  X.isFilled = isFilled;
  X.inBounds = inBounds;
  X.occupantAt = occupantAt;
  X.pathSearch = search;
  X.terrainCover = terrainCover;
  X.coverRank = COVER_RANK;
  X.directionVector = directionVector;
  X.DIRS = DIRS;

  combat.grid = { distance, reachable, lineOfSight, cover, areaCells };
})(globalThis.RPG = globalThis.RPG || {});
