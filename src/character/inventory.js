(function (RPG) {
  'use strict';

  // Inventario: equipar, sintonizar, adicionar, remover e usar (fora de combate).
  const character = (RPG.character = RPG.character || {});
  const lib = (character.internal = character.internal || {});
  const MAX_QUANTITY = 9999; // limite tecnico de uma pilha, nao e regra do SRD

  function slotsFor(entry) {
    const { item, weapon } = entry;
    if (weapon) return weapon.properties.includes('two_handed') ? ['main_hand'] : ['main_hand', 'off_hand'];
    if (item.item_type === 'armor') return ['armor'];
    if (item.item_type === 'shield') return ['shield'];
    if (item.item_type === 'ring') return ['ring'];
    return item.slot ? [item.slot] : [];
  }

  const twoHanded = (e) => Boolean(e && e.weapon && e.weapon.properties.includes('two_handed'));
  // Uma pilha ja equipada em outro espaco e dividida; um item unico apenas muda de lugar.
  const splits = (row) => row.equipped && row.quantity > 1;

  // Motivo que impede equipar em `slot`, ou null.
  function equipBlock(m, entry, slot) {
    const { row, item } = entry;
    if (row.quantity < 1) return `Não há unidades de ${item.name}.`;
    const slots = slotsFor(entry);
    if (!slots.length) return `${item.name} não pode ser equipado.`;
    if (!slots.includes(slot)) {
      if (slot === 'off_hand' && twoHanded(entry)) return `${item.name} exige as duas mãos e não cabe na mão secundária.`;
      return `${item.name} não pode ser usado nesse espaço.`;
    }
    if (row.equipped && row.slot === slot) return `${item.name} já está equipado.`;
    const others = m.inventory.filter((e) => lib.isWorn(e) && (e.row.id !== row.id || splits(row)));
    const at = (s) => others.find((e) => e.row.slot === s) || null;
    const shield = at('shield');
    const main = at('main_hand');
    const off = at('off_hand');
    if (slot === 'main_hand' && twoHanded(entry)) {
      if (shield) return `Retire ${shield.item.name} antes: ${item.name} exige as duas mãos.`;
      if (off) return `Guarde ${off.item.name} (mão secundária) antes: ${item.name} exige as duas mãos.`;
    }
    if (slot === 'off_hand') {
      if (shield) return `A mão secundária está ocupada por ${shield.item.name}.`;
      if (twoHanded(main)) return `${main.item.name} exige as duas mãos: não há mão livre.`;
    }
    if (slot === 'shield') {
      if (twoHanded(main)) return `Guarde ${main.item.name} antes: uma arma de duas mãos não combina com escudo.`;
      if (off) return `A mão secundária está ocupada por ${off.item.name}. Guarde a arma antes.`;
    }
    return null;
  }

  function attuneBlock(m, entry) {
    const { row, item } = entry;
    if (!item.requires_attunement) return `${item.name} não exige sintonização.`;
    if (row.attuned) return `${item.name} já está sintonizado.`;
    if (row.quantity < 1) return `Não há unidades de ${item.name}.`;
    if (m.row.status === 'dead') return 'Um personagem morto não pode sintonizar itens.';
    if (m.row.current_hp < lib.constant('MIN_HP_TO_REST')) {
      return 'Sintonizar exige um Descanso Curto: é preciso ter pelo menos 1 PV.';
    }
    if (m.inventory.some((e) => e.row.attuned && e.item.id === item.id)) {
      return `Já há uma cópia de ${item.name} sintonizada.`;
    }
    const limit = lib.constant('ATTUNEMENT_LIMIT');
    if (m.inventory.filter((e) => e.row.attuned).length >= limit) {
      return `Limite de ${limit} itens sintonizados atingido. Encerre uma sintonização antes.`;
    }
    return null;
  }

  function useBlock(m, entry) {
    const { row, item } = entry;
    if (row.quantity < 1) return `Não há unidades de ${item.name}.`;
    const effects = item.effects || [];
    if (!effects.some((e) => e.type === 'heal')) {
      if (effects.some((e) => e.type === 'resistance' && item.consumable)) {
        return `${item.name}: o efeito temporário só é aplicado durante o combate.`;
      }
      return `${item.name} não tem uso automatizado fora de combate.`;
    }
    if (m.row.status !== 'ok') return `${m.row.name} não pode agir (inconsciente ou morto).`;
    return null;
  }

  // Valida personagem e linha de inventario sobre uma copia do db.
  function open(charId, invId, db) {
    const next = structuredClone(db);
    const m = lib.model(charId, next);
    if (!m) return { error: lib.refuse('Personagem não encontrado.') };
    if (invId === undefined) return { next, m };
    const entry = m.inventory.find((e) => e.row.id === invId);
    if (!entry) return { error: lib.refuse('Item não encontrado no inventário do personagem.') };
    return { next, m, entry };
  }

  const done = (charId, next, extra) => ({ ok: true, db: character.sync(charId, next), ...(extra || {}) });

  function clearSlot(row) {
    row.equipped = false;
    row.slot = null;
  }

  function equip(charId, invId, db, opts) {
    const { error, next, m, entry } = open(charId, invId, db);
    if (error) return error;
    const slots = slotsFor(entry);
    const slot = (opts && opts.slot) || slots[0];
    if (!slot) return lib.refuse(`${entry.item.name} não pode ser equipado.`);
    const reason = equipBlock(m, entry, slot);
    if (reason) return lib.refuse(reason);
    const row = entry.row;
    const split = splits(row);
    const unequipped = [];
    // Aneis nao tem limite no SRD (p. 103); os demais espacos aceitam um item.
    if (slot !== 'ring') {
      for (const other of m.inventory) {
        if (other.row.id !== row.id && other.row.equipped && other.row.slot === slot) {
          clearSlot(other.row);
          unequipped.push(other.row.id);
        }
      }
    }
    let targetId = row.id;
    if (split) {
      targetId = lib.uniqueRowId(next.character_inventory, `${charId}:${row.item_id}`);
      row.quantity -= 1;
      const index = next.character_inventory.indexOf(row);
      next.character_inventory.splice(index + 1, 0, { ...row, id: targetId, quantity: 1, equipped: true, slot, attuned: false });
    } else {
      row.equipped = true;
      row.slot = slot;
    }
    return done(charId, next, { inventoryId: targetId, unequipped });
  }

  function unequip(charId, invId, db) {
    const { error, next, entry } = open(charId, invId, db);
    if (error) return error;
    if (!entry.row.equipped) return lib.refuse(`${entry.item.name} não está equipado.`);
    clearSlot(entry.row);
    return done(charId, next);
  }

  function attune(charId, invId, db) {
    const { error, next, m, entry } = open(charId, invId, db);
    if (error) return error;
    const reason = attuneBlock(m, entry);
    if (reason) return lib.refuse(reason);
    entry.row.attuned = true;
    return done(charId, next);
  }

  function unattune(charId, invId, db) {
    const { error, next, entry } = open(charId, invId, db);
    if (error) return error;
    if (!entry.row.attuned) return lib.refuse(`${entry.item.name} não está sintonizado.`);
    entry.row.attuned = false;
    return done(charId, next);
  }

  const validQuantity = (qty) => Number.isInteger(qty) && qty >= 1 && qty <= MAX_QUANTITY;

  function add(charId, itemId, qty, db) {
    const { error, next } = open(charId, undefined, db);
    if (error) return error;
    const item = lib.find(next, 'items', itemId);
    if (!item) return lib.refuse('Item inexistente no catálogo.');
    if (!validQuantity(qty)) return lib.refuse(`A quantidade deve ser um número inteiro entre 1 e ${MAX_QUANTITY}.`);
    const stacks = lib.ownRows(next, 'character_inventory', charId).filter((r) => r.item_id === itemId && !r.attuned);
    // So armas se acumulam na pilha ja empunhada; um segundo item vestido vira outra linha.
    let row = stacks.find((r) => !r.equipped) || (lib.find(next, 'weapons', itemId) ? stacks[0] : undefined);
    if (row) {
      if (row.quantity + qty > MAX_QUANTITY) return lib.refuse(`A pilha não pode passar de ${MAX_QUANTITY} unidades.`);
      row.quantity += qty;
    } else {
      row = {
        id: lib.uniqueRowId(next.character_inventory, `${charId}:${itemId}`),
        character_id: charId, item_id: itemId, quantity: qty, equipped: false, slot: null, attuned: false,
      };
      next.character_inventory.push(row);
    }
    return done(charId, next, { inventoryId: row.id });
  }

  function remove(charId, invId, qty, db) {
    const { error, next, entry } = open(charId, invId, db);
    if (error) return error;
    const amount = qty === undefined || qty === null ? 1 : qty;
    if (!Number.isInteger(amount) || amount < 1) return lib.refuse('A quantidade deve ser um número inteiro maior que zero.');
    if (amount > entry.row.quantity) {
      return lib.refuse(`Só há ${entry.row.quantity} unidade(s) de ${entry.item.name}.`);
    }
    entry.row.quantity -= amount;
    if (entry.row.quantity === 0) {
      next.character_inventory = next.character_inventory.filter((r) => r.id !== invId);
    }
    return done(charId, next);
  }

  function use(charId, invId, db, opts) {
    const { rng, targetId } = opts || {};
    const { error, next, m, entry } = open(charId, invId, db);
    if (error) return error;
    const reason = useBlock(m, entry);
    if (reason) return lib.refuse(reason);
    const target = lib.model(targetId || charId, next);
    if (!target) return lib.refuse('Alvo não encontrado.');
    if (target.row.status === 'dead') return lib.refuse(`${target.row.name} está morto: a cura não tem efeito.`);
    const maxHp = lib.maxHp(target);
    if (target.row.current_hp >= maxHp) return lib.refuse(`${target.row.name} já está com os PV no máximo.`);
    if (!rng) return lib.refuse('Gerador de dados (rng) não informado.');

    const { item, row } = entry;
    const self = target.row.id === charId;
    const log = [];
    const rolls = [];
    let hp = target.row.current_hp;
    for (const effect of item.effects.filter((e) => e.type === 'heal')) {
      const expression = lib.damageExpression(effect.dice, lib.evaluate(effect.bonus, m.vars));
      const roll = RPG.core.dice.roll(expression, { rng });
      const result = RPG.core.rules.heal({ hp, max_hp: maxHp }, roll.total);
      hp = result.hp;
      rolls.push(roll);
      log.push(`${m.row.name} ${self ? 'bebe' : `administra a ${target.row.name}`} ${item.name}: `
        + `${roll.expression} = ${roll.total}; recupera ${result.healed} PV (${hp}/${maxHp}).`);
    }
    const wasDown = target.row.status !== 'ok';
    const targetRow = lib.find(next, 'characters', target.row.id);
    targetRow.current_hp = hp;
    if (hp > 0 && wasDown) {
      targetRow.status = 'ok';
      targetRow.death_saves = { successes: 0, failures: 0 };
      log.push(`${targetRow.name} recupera a consciência.`);
    }
    if (item.consumable) {
      row.quantity -= 1;
      if (row.quantity === 0) next.character_inventory = next.character_inventory.filter((r) => r.id !== row.id);
    }
    let result = character.sync(charId, next);
    if (!self) result = character.sync(target.row.id, result);
    return { ok: true, db: result, log, rolls };
  }

  Object.assign(lib, { slotsFor, equipBlock, attuneBlock, useBlock });
  character.inventory = { equip, unequip, attune, unattune, add, remove, use };
})(globalThis.RPG = globalThis.RPG || {});
