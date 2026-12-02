(function (RPG) {
  'use strict';

  // Movimento passo a passo, movimento gratuito e a magia Comando (p. 13-15, p. 116).
  const combat = (RPG.combat = RPG.combat || {});
  const X = (combat.internal = combat.internal || {});
  const F = (X.frames = X.frames || {});

  // Repelir Inimigos: so uma entre mover, agir ou Acao Bonus no turno (S-32).
  const restricted = (state, pid) => X.activeConditions(state, pid, 'frightened').some((c) => c.data && c.data.one_of);

  X.restriction = (state, pid, type) => {
    if (type === 'reaction' || X.currentPid(state) !== pid) return null;
    const choice = state.participants[pid].turn.restricted_choice;
    if (!choice || choice === type || !restricted(state, pid)) return null;
    return 'Repelir Inimigos: neste turno só é possível uma entre mover-se, agir ou usar Ação Bônus.';
  };

  X.useRestricted = (state, pid, type) => {
    if (X.currentPid(state) === pid && restricted(state, pid)) state.participants[pid].turn.restricted_choice = type;
  };

  X.standCost = (state, pid) => {
    const speed = X.speed(state, pid);
    return Math.floor(speed * RPG.core.rules.constants.STAND_UP_SPEED_FRACTION);
  };

  X.standUp = (ctx, pid) => {
    const p = ctx.state.participants[pid];
    p.turn.movement_used += X.standCost(ctx.state, pid);
    X.removeCondition(ctx, pid, 'prone', 'levantou-se');
  };

  const free = (state, x, y, pid) => X.inBounds(state, x, y) && !X.isFilled(state, x, y)
    && !X.occupantAt(state, x, y, pid);

  // Quadrado livre mais proximo de um ponto, opcionalmente adjacente a outro.
  function nearestFree(state, pid, from, adjacentTo) {
    let best = null;
    for (let x = 0; x < state.map.width; x++) {
      for (let y = 0; y < state.map.height; y++) {
        if (!free(state, x, y, pid)) continue;
        if (adjacentTo && combat.grid.distance({ x, y }, adjacentTo) !== RPG.core.rules.constants.SQUARE_FEET) continue;
        const d = Math.abs(x - from.x) + Math.abs(y - from.y);
        if (!best || d < best.d) best = { x, y, d };
      }
    }
    return best;
  }

  function finishMove(ctx, f) {
    const state = ctx.state;
    const p = state.participants[f.pid];
    // Ninguem termina em espaco ocupado (p. 14).
    if (X.present(p) && X.occupantAt(state, p.x, p.y, p.id)) {
      const spot = free(state, f.lastFree.x, f.lastFree.y, p.id) ? f.lastFree : nearestFree(state, p.id, f.lastFree);
      p.x = spot.x;
      p.y = spot.y;
    }
    for (const gid of X.draggedBy(state, f.pid)) {
      const g = state.participants[gid];
      if (!X.occupantAt(state, g.x, g.y, gid)) continue;
      const spot = nearestFree(state, gid, g, p) || nearestFree(state, gid, g);
      if (spot) { g.x = spot.x; g.y = spot.y; }
    }
    X.checkGrapples(ctx);
    if (f.steps.length) {
      const verb = f.forcedLabel || 'se move';
      X.log(ctx, 'move', f.pid, `${p.name} ${verb} para (${p.x}, ${p.y}), ${f.spent} pés${f.free ? ' (sem provocar Ataques de Oportunidade)' : ''}.`,
        { from: f.from, to: { x: p.x, y: p.y }, path: f.steps, cost: f.spent });
    }
    X.pop(ctx, f, { moved: f.steps.length });
  }

  // quadro: { pid, path, free, noOA, budget }
  F.move = (ctx, f) => {
    const state = ctx.state;
    const p = state.participants[f.pid];
    delete f.ret;
    delete f.answer;
    if (f.step === 0) {
      f.index = 0;
      f.spent = 0;
      f.asked = [];
      f.steps = [];
      f.from = { x: p.x, y: p.y };
      f.lastFree = { x: p.x, y: p.y };
      f.step = 1;
      return;
    }
    if (!X.conscious(p) || X.speed(state, f.pid) <= 0 || f.index >= f.path.length) { finishMove(ctx, f); return; }
    const next = f.path[f.index];
    const other = X.occupantAt(state, next.x, next.y, f.pid);
    if (other && other.team !== p.team && !X.incapacitated(state, other.id)) { finishMove(ctx, f); return; }
    const dragged = X.draggedBy(state, f.pid);
    let cost = RPG.core.rules.constants.SQUARE_FEET;
    if (X.terrainAt(state, next.x, next.y) === 'difficult' || (other && other.team !== p.team)) cost += RPG.core.rules.constants.SQUARE_FEET;
    if (X.has(state, f.pid, 'prone')) cost += RPG.core.rules.constants.SQUARE_FEET;
    if (dragged.some((id) => !X.isLightToDrag(state, f.pid, id))) cost += RPG.core.rules.constants.SQUARE_FEET;
    const left = f.free ? f.budget - f.spent : X.movementLeft(state, f.pid);
    if (cost > left) { finishMove(ctx, f); return; }
    if (!f.noOA && !p.turn.disengaged) { // reacao logo antes de sair do alcance
      // Quem e arrastado vai junto e nao reage a esse movimento.
      const reactor = X.threats(state, f.pid).find((t) => !f.asked.includes(t.pid) && !dragged.includes(t.pid)
        && combat.grid.distance(p, t) <= t.reach && combat.grid.distance(next, t) > t.reach);
      if (reactor) {
        f.asked.push(reactor.pid);
        X.push(ctx, { kind: 'opportunity', pid: reactor.pid, target: f.pid });
        return;
      }
    }
    const previous = { x: p.x, y: p.y };
    p.x = next.x;
    p.y = next.y;
    f.spent += cost;
    if (!f.free) p.turn.movement_used += cost;
    for (const gid of dragged) {
      const g = state.participants[gid];
      if (combat.grid.distance(p, g) > RPG.core.rules.constants.SQUARE_FEET) {
        g.x = previous.x;
        g.y = previous.y;
      }
    }
    f.steps.push({ x: next.x, y: next.y });
    if (!X.occupantAt(state, p.x, p.y, p.id)) f.lastFree = { x: p.x, y: p.y };
    f.index += 1;
    f.asked = [];
    X.checkGrapples(ctx);
  };

  X.moveAfterCells = (state, pid, fraction) => {
    const budget = Math.floor(X.speed(state, pid) * fraction);
    return { budget, cells: combat.grid.reachable(state, pid, { budget, noOA: true }) };
  };

  // quadro: { pid, fraction, reason }
  F.move_after = (ctx, f) => {
    const state = ctx.state;
    const p = state.participants[f.pid];
    const answer = X.take(f, 'answer');
    delete f.ret;
    if (!X.conscious(p) || X.restriction(state, f.pid, 'move')) { X.pop(ctx, f); return; }
    const { budget, cells } = X.moveAfterCells(state, f.pid, f.fraction);
    if (!answer) {
      if (!cells.length) { X.pop(ctx, f); return; }
      X.ask(ctx, f, {
        type: 'move_after',
        pid: f.pid,
        prompt: `${f.reason}: ${p.name} pode mover até ${budget} pés sem provocar Ataques de Oportunidade.`,
        options: [{ id: 'skip', label: 'Não mover' }]
          .concat(cells.map((c) => ({ id: `cell:${c.x}:${c.y}`, label: `Mover para (${c.x}, ${c.y})` }))),
        context: { budget, cells: cells.map((c) => ({ x: c.x, y: c.y, cost: c.cost, path: c.path })), reason: f.reason },
      });
      return;
    }
    X.pop(ctx, f);
    if (answer.choice === 'skip') return;
    const cell = X.decisionCell(answer.choice, answer.data, cells);
    if (cell) X.push(ctx, { kind: 'move', pid: f.pid, path: cell.path, free: true, noOA: true, budget });
  };

  X.decisionCell = (choice, data, cells) => {
    let to = data && data.to;
    if (typeof choice === 'string' && choice.startsWith('cell:')) {
      const [, x, y] = choice.split(':');
      to = { x: Number(x), y: Number(y) };
    }
    return to ? cells.find((c) => c.x === to.x && c.y === to.y) || null : null;
  };

  // Trecho do caminho que cabe no movimento restante e termina em quadrado livre.
  function affordable(state, pid, path) {
    const p = state.participants[pid];
    const left = X.movementLeft(state, pid);
    const unit = RPG.core.rules.constants.SQUARE_FEET;
    let spent = 0;
    let best = [];
    for (let i = 0; i < path.length; i++) {
      const c = path[i];
      const other = X.occupantAt(state, c.x, c.y, pid);
      spent += unit;
      if (X.terrainAt(state, c.x, c.y) === 'difficult' || (other && other.team !== p.team)) spent += unit;
      if (X.has(state, pid, 'prone')) spent += unit;
      if (spent > left) break;
      if (!other) best = path.slice(0, i + 1);
    }
    return best;
  }

  // Caminho que aproxima pid de um alvo ate a distancia pedida (ou o mais perto possivel).
  X.approachPath = (state, pid, targetPid, wanted) => {
    const target = state.participants[targetPid];
    const nodes = X.pathSearch(state, pid, { budget: 10000 });
    const open = nodes.filter((n) => n.path.length && !X.occupantAt(state, n.x, n.y, pid));
    const dist = (n) => combat.grid.distance(n, target);
    let goals = open.filter((n) => dist(n) <= wanted);
    if (goals.length) goals.sort((a, b) => a.cost - b.cost || a.risk - b.risk || a.y - b.y || a.x - b.x);
    else goals = open.sort((a, b) => dist(a) - dist(b) || a.cost - b.cost || a.y - b.y || a.x - b.x);
    return goals.length ? goals[0] : null;
  };
  X.affordablePath = affordable;

  // quadro: { pid, effectId } — executa a ordem no turno do alvo.
  F.command = (ctx, f) => {
    const state = ctx.state;
    const p = state.participants[f.pid];
    delete f.ret;
    if (f.step === 0) {
      const effect = p.effects.find((e) => e.id === f.effectId);
      if (!effect) { X.pop(ctx, f, { endTurn: false }); return; }
      const { option } = effect.data;
      const casterId = effect.source_pid;
      X.removeEffect(ctx, f.pid, effect.id, null);
      f.option = option;
      f.caster = casterId;
      const label = X.commandLabel(option);
      if (X.incapacitated(state, f.pid)) { X.pop(ctx, f, { endTurn: false }); return; }
      X.log(ctx, 'command', f.pid, `${p.name} obedece ao Comando "${label}".`);
      if (option === 'grovel') {
        X.addCondition(ctx, f.pid, 'prone', { source_pid: casterId });
        X.pop(ctx, f, { endTurn: true });
        return;
      }
      if (option !== 'approach' && option !== 'flee') { // halt e drop
        if (option === 'drop') X.log(ctx, 'command', f.pid, `${p.name} larga o que segura (sem efeito mecânico) e encerra o turno.`);
        X.pop(ctx, f, { endTurn: true });
        return;
      }
      const caster = state.participants[casterId];
      if (!X.present(caster)) { X.pop(ctx, f, { endTurn: false }); return; }
      if (X.has(state, f.pid, 'prone') && X.speed(state, f.pid) > 0 && X.movementLeft(state, f.pid) >= X.standCost(state, f.pid)) {
        X.standUp(ctx, f.pid);
      }
      let path = [];
      if (option === 'approach') {
        const near = RPG.core.rules.constants.ADJACENT_FEET;
        if (combat.grid.distance(p, caster) <= near) { X.pop(ctx, f, { endTurn: true }); return; }
        const goal = X.approachPath(state, f.pid, casterId, near);
        if (goal) path = affordable(state, f.pid, goal.path);
      } else {
        if (p.turn.action_available) { // meio mais rapido: Disparada
          p.turn.action_available = false;
          p.turn.dashes += 1;
          X.log(ctx, 'dash', f.pid, `${p.name} usa a Disparada para fugir.`);
        }
        const here = combat.grid.distance(p, caster);
        const cells = combat.grid.reachable(state, f.pid)
          .filter((c) => combat.grid.distance(c, caster) > here)
          .sort((a, b) => combat.grid.distance(b, caster) - combat.grid.distance(a, caster) || a.cost - b.cost);
        if (cells.length) path = cells[0].path;
      }
      f.step = 1;
      if (path.length) X.push(ctx, { kind: 'move', pid: f.pid, path });
      return;
    }
    const caster = state.participants[f.caster];
    const arrived = f.option === 'approach'
      && combat.grid.distance(p, caster) <= RPG.core.rules.constants.ADJACENT_FEET;
    X.pop(ctx, f, { endTurn: f.option === 'flee' || arrived });
  };

  const COMMAND_LABELS = { approach: 'Aproxime-se', drop: 'Largue', flee: 'Fuja', grovel: 'Deite-se', halt: 'Pare' };
  X.commandLabel = (id) => COMMAND_LABELS[id] || id;
})(globalThis.RPG = globalThis.RPG || {});
