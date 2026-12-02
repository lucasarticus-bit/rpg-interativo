(function (RPG) {
  'use strict';

  // Motor de combate: estado 100% serializavel; as funcoes publicas nao mutam a entrada.
  const combat = (RPG.combat = RPG.combat || {});
  const X = (combat.internal = combat.internal || {});

  const TEAMS = ['players', 'enemies'];
  const POTION_MODES = ['auto', 'start', 'never'];

  const refuse = (reason, state) => ({
    ok: false, reason, state: state || null, events: [], pending: state ? state.pending : null,
  });

  function buildMap(mapId) {
    const map = X.row('maps', mapId);
    if (!map) return null;
    return {
      id: map.id,
      name: map.name,
      width: map.width,
      height: map.height,
      cells: (RPG.data.map_cells || []).filter((c) => c.map_id === mapId).map((c) => ({ x: c.x, y: c.y, terrain: c.terrain })),
    };
  }

  function armorTraining(sheet) {
    const out = { armorPenalty: false, shieldUntrained: false };
    if (sheet.is_npc || !sheet.class) return out;
    const cls = X.row('classes', sheet.class.id);
    const training = (cls && cls.armor_training) || [];
    for (const item of sheet.inventory || []) {
      if (!item.equipped) continue;
      const armor = X.row('armors', item.item_id);
      if (!armor || training.includes(armor.category)) continue;
      if (armor.category === 'shield') out.shieldUntrained = true;
      else out.armorPenalty = true;
    }
    return out;
  }

  function startingWeapon(sheet) {
    const attacks = (sheet.attacks || []).filter((a) => a.kind !== 'unarmed');
    const equipped = (sheet.inventory || []).find((i) => i.equipped && i.slot === 'main_hand');
    let attack = equipped
      ? attacks.find((a) => a.inventory_id === equipped.inventory_id) || attacks.find((a) => a.item_id === equipped.item_id)
      : null;
    if (!attack && sheet.is_npc) attack = attacks.find((a) => a.kind === 'melee');
    return attack ? attack.id : null;
  }

  function buildParticipant(sheet, entry, spot) {
    const resources = {};
    for (const r of sheet.resources || []) resources[r.key] = { current: r.current, max: r.max, name: r.name };
    const training = armorTraining(sheet);
    let status = sheet.status || 'ok';
    const hp = Math.max(0, Math.min(sheet.hp.current, sheet.hp.max));
    if (status === 'ok' && hp === 0) status = 'unconscious';
    const conditions = [];
    if (status === 'unconscious' || status === 'stable') {
      conditions.push({ id: 'unconscious', source_pid: null, expires: null, data: {} });
      conditions.push({ id: 'prone', source_pid: null, expires: null, data: {} });
    }
    return {
      id: sheet.id,
      character_id: sheet.id,
      name: sheet.name,
      team: entry.team,
      controller: sheet.controller,
      x: spot.x,
      y: spot.y,
      sheet: structuredClone(sheet),
      hp,
      max_hp: sheet.hp.max,
      temp_hp: sheet.hp.temp || 0,
      status,
      death_saves: { successes: 0, failures: 0, ...(sheet.death_saves || {}) },
      initiative: { total: null, natural: null },
      conditions,
      effects: [],
      resources,
      inventory: structuredClone(sheet.inventory || []),
      concentration: null,
      concentration_name: null,
      turn: X.freshTurn(),
      wielded: startingWeapon(sheet),
      shield_delta: 0,
      armor_penalty: sheet.armor_penalty === undefined ? training.armorPenalty : Boolean(sheet.armor_penalty),
      shield_untrained: training.shieldUntrained,
      cannot_cast: sheet.armor_penalty === undefined ? training.armorPenalty : Boolean(sheet.armor_penalty),
      ammo_spent: {},
      thrown: {},
      damaged_by: {},
    };
  }

  function place(state, requested) {
    const taken = new Set();
    const key = (s) => `${s.x},${s.y}`;
    const valid = (s) => Number.isInteger(s.x) && Number.isInteger(s.y) && X.inBounds(state, s.x, s.y)
      && !X.isFilled(state, s.x, s.y) && !taken.has(key(s));
    const spawns = (X.row('maps', state.map.id).spawns) || [];
    const result = new Array(requested.length);
    // Posicoes pedidas explicitamente tem prioridade sobre as do mapa.
    for (let i = 0; i < requested.length; i++) {
      const entry = requested[i];
      if (entry.x === undefined && entry.y === undefined) continue;
      const spot = { x: entry.x, y: entry.y };
      if (!valid(spot)) return { reason: `Posição inválida ou ocupada para ${entry.character_id}.` };
      taken.add(key(spot));
      result[i] = spot;
    }
    for (let i = 0; i < requested.length; i++) {
      if (result[i]) continue;
      const entry = requested[i];
      let spot = spawns.find((s) => s.character_id === entry.character_id);
      if (!spot || !valid(spot)) {
        const columns = Array.from({ length: state.map.width }, (_, x) => x);
        if (entry.team === 'enemies') columns.reverse();
        spot = null;
        for (const x of columns) {
          for (let y = 0; y < state.map.height && !spot; y++) if (valid({ x, y })) spot = { x, y };
          if (spot) break;
        }
        if (!spot) return { reason: 'Não há espaço livre no mapa.' };
      }
      taken.add(key(spot));
      result[i] = { x: spot.x, y: spot.y };
    }
    return { spots: result };
  }

  function makeContext(state, opts) {
    const o = opts || {};
    const own = !o.rng;
    const rng = o.rng || RPG.core.rng.seeded(state.rng.seed, state.rng.state);
    const clock = typeof o.now === 'function' ? o.now : o.now !== undefined ? () => o.now : X.defaultNow;
    return { state, rng, own, now: clock, events: [] };
  }

  function finishContext(ctx) {
    if (ctx.own) ctx.state.rng.state = ctx.rng.getState();
    ctx.state.updated_at = ctx.now();
    return { ok: true, state: ctx.state, events: ctx.events, pending: ctx.state.pending };
  }

  // Id novo que nao colide com encontros ja gravados no db.
  function newId(db, text) {
    const base = `encounter_${RPG.core.rng.hashSeed(text).toString(36)}`;
    const used = new Set((db.combat_encounters || []).map((e) => e.id));
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}_${n}`;
    return id;
  }

  function start(config, db, opts) {
    const o = opts || {};
    if (!config || !Array.isArray(config.participants) || !config.participants.length) {
      return refuse('Escolha os participantes do combate.');
    }
    if (!RPG.character || typeof RPG.character.derive !== 'function') return refuse('Módulo de personagens indisponível.');
    const map = buildMap(config.map_id);
    if (!map) return refuse('Mapa não encontrado.');
    const npcPotion = (config.options && config.options.npcPotion) || 'auto';
    // Modo mestre: a pessoa controla todos os combatentes e o sistema (IA) nao joga nenhum turno.
    const master = Boolean(config.options && config.options.master);
    if (!POTION_MODES.includes(npcPotion)) return refuse('Opção de poção do NPC inválida.');
    const ids = config.participants.map((p) => p.character_id);
    if (new Set(ids).size !== ids.length) return refuse('Participante repetido.');
    for (const entry of config.participants) {
      if (!TEAMS.includes(entry.team)) return refuse('Equipe inválida.');
      if (!(db.characters || []).some((c) => c.id === entry.character_id)) {
        return refuse(`Personagem não encontrado: ${entry.character_id}.`);
      }
    }
    for (const team of TEAMS) {
      if (!config.participants.some((p) => p.team === team)) return refuse('São necessários jogadores e inimigos.');
    }
    const clock = typeof o.now === 'function' ? o.now : o.now !== undefined ? () => o.now : X.defaultNow;
    const seed = o.seed !== undefined ? o.seed : RPG.core.rng.hashSeed(`${clock()}`);
    const state = {
      version: 1,
      id: config.id || newId(db, `${seed}:${ids.join(',')}:${clock()}`),
      name: config.name || 'Combate',
      map,
      status: 'active',
      round: 0,
      turnIndex: 0,
      order: ids.slice(),
      participants: {},
      log: [],
      rolls: [],
      pending: null,
      stack: [],
      autoEnd: false,
      seq: 0,
      options: { npcPotion, master },
      rng: { seed, state: RPG.core.rng.seeded(seed).getState() },
      updated_at: null,
    };
    const placed = place(state, config.participants);
    if (placed.reason) return refuse(placed.reason);
    for (let i = 0; i < config.participants.length; i++) {
      const entry = config.participants[i];
      const sheet = RPG.character.derive(entry.character_id, db);
      if (!sheet) return refuse(`Não foi possível calcular a ficha de ${entry.character_id}.`);
      if (sheet.status === 'dead') return refuse(`${sheet.name} está morto e não pode lutar.`);
      state.participants[entry.character_id] = buildParticipant(sheet, entry, placed.spots[i]);
    }
    const list = Object.values(state.participants);
    for (const team of TEAMS) {
      if (!list.some((p) => p.team === team && p.status === 'ok')) {
        return refuse(team === 'players' ? 'Nenhum personagem do grupo está consciente.' : 'Nenhum inimigo está consciente.');
      }
    }
    const ctx = makeContext(state, o);
    X.log(ctx, 'combat_start', null, `Começa o combate "${state.name}" em ${map.name}.`);
    if (npcPotion === 'start') {
      for (const p of list.filter((x) => x.controller === 'ai' && x.status === 'ok')) {
        const entry = X.resistancePotion(p);
        if (entry) X.drinkPotion(ctx, p.id, entry, p.id);
      }
    }
    X.push(ctx, { kind: 'initiative' });
    X.drive(ctx);
    return finishContext(ctx);
  }

  X.resistancePotion = (p) => p.inventory.find((i) => {
    const item = i.quantity > 0 ? X.row('items', i.item_id) : null;
    return Boolean(item) && item.item_type === 'potion' && item.automation !== 'reference'
      && item.effects.some((e) => e.type === 'resistance');
  }) || null;

  function dispatch(state, intent, opts) {
    if (!state || !state.participants) return refuse('Estado de combate inválido.', state);
    const reason = X.check(state, intent);
    if (reason) return refuse(reason, state);
    const next = structuredClone(state);
    const ctx = makeContext(next, opts);
    X.intents[intent.type].run(ctx, structuredClone(intent));
    X.drive(ctx);
    return finishContext(ctx);
  }

  function legalActions(state, participantId) {
    return X.legalActions(state, participantId);
  }

  function current(state) {
    return X.currentPid(state);
  }

  const byId = (rows, row) => {
    const index = rows.findIndex((r) => r.id === row.id);
    if (index >= 0) rows[index] = row;
    else rows.push(row);
  };

  // Grava o resultado nos personagens e anexa as linhas do encontro.
  function finish(state, db) {
    const out = structuredClone(db);
    const previous = (out.combat_encounters || []).find((e) => e.id === state.id);
    const alreadyClosed = Boolean(previous && previous.status !== 'active');
    const tables = combat.persist.toTables(state);
    if (!alreadyClosed) writeCharacters(state, out);
    for (const [table, rows] of Object.entries(tables)) {
      const kept = (out[table] || []).filter((r) => (table === 'combat_encounters' ? r.id !== state.id : r.encounter_id !== state.id));
      out[table] = kept.concat(rows);
    }
    return out;
  }

  function writeCharacters(state, out) {
    const list = Object.values(state.participants);
    for (const p of list) {
      const row = out.characters.find((c) => c.id === p.character_id);
      if (!row) continue;
      row.current_hp = Math.min(p.hp, p.sheet.hp.max); // Auxilio termina com o combate
      row.temp_hp = p.temp_hp;
      row.status = p.status === 'fled' ? 'ok' : p.status;
      row.death_saves = { ...p.death_saves };
      for (const [key, res] of Object.entries(p.resources)) {
        const existing = out.character_resources.find((r) => r.character_id === p.character_id && r.key === key);
        if (existing) existing.current = Math.min(res.current, existing.max);
        else byId(out.character_resources, { id: `${p.character_id}:${key}`, character_id: p.character_id, key, current: res.current, max: res.max });
      }
      writeInventory(p, out);
    }
    if (state.status !== 'victory') return;
    const xp = list.filter((p) => p.team === 'enemies').reduce((acc, p) => acc + (p.sheet.xp || 0), 0);
    const survivors = list.filter((p) => p.team === 'players' && p.status !== 'dead' && !p.sheet.is_npc);
    if (!xp || !survivors.length) return;
    const share = Math.floor(xp / survivors.length);
    for (const p of survivors) {
      const row = out.characters.find((c) => c.id === p.character_id);
      if (row) row.experience += share;
    }
  }

  function writeInventory(p, out) {
    const final = new Map(p.inventory.map((i) => [i.inventory_id, { quantity: i.quantity, equipped: i.equipped, slot: i.slot }]));
    // Armas arremessadas voltam todas depois do combate (S-11).
    for (const [invId, count] of Object.entries(p.thrown)) {
      if (final.has(invId)) final.get(invId).quantity += count;
    }
    // Metade da municao gasta e recuperada, arredondada para baixo (p. 89).
    for (const [itemId, spent] of Object.entries(p.ammo_spent)) {
      const entry = p.inventory.find((i) => i.item_id === itemId);
      if (entry) final.get(entry.inventory_id).quantity += Math.floor(spent / 2);
    }
    const toRemove = new Set();
    for (const row of out.character_inventory) {
      if (row.character_id !== p.character_id || !final.has(row.id)) continue;
      const now = final.get(row.id);
      row.quantity = now.quantity;
      if (now.equipped !== row.equipped) {
        row.equipped = now.equipped;
        row.slot = now.slot || null;
      }
      if (row.quantity <= 0) toRemove.add(row.id);
    }
    out.character_inventory = out.character_inventory.filter((r) => !toRemove.has(r.id));
  }

  combat.engine = { start, legalActions, dispatch, current, finish };
})(globalThis.RPG = globalThis.RPG || {});
