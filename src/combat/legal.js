(function (RPG) {
  'use strict';

  // Lista de acoes para a interface, com motivo de bloqueio e alvos validos/invalidos.
  const combat = (RPG.combat = RPG.combat || {});
  const X = (combat.internal = combat.internal || {});

  const rules = () => RPG.core.rules;
  const noTarget = () => ({ kind: 'none', count: 0, range: null, validTargets: [], invalidTargets: [] });

  function action(def) {
    return {
      id: def.id,
      type: def.intent.type,
      group: def.group,
      label: def.label,
      description: def.description || '',
      cost: def.cost,
      enabled: !def.reason,
      reason: def.reason || null,
      targeting: def.targeting || noTarget(),
      ...(def.extra || {}),
      intent: def.intent,
    };
  }

  const SIDE_REASONS = ['Só aliados.', 'É um aliado.', 'Não é possível mirar em si mesmo.',
    'Não é possível estabilizar a si mesmo.'];

  // Acao com alvo criatura: cruza a verificacao geral com a verificacao por alvo.
  function creature(state, def, targetCheck, count, range) {
    const validTargets = [];
    const invalidTargets = [];
    for (const id of state.order) {
      const reason = targetCheck(id);
      if (reason) invalidTargets.push({ pid: id, reason });
      else validTargets.push(id);
    }
    let reason = def.reason;
    if (!reason && !validTargets.length) {
      // Mostra o motivo mais util: o primeiro que nao seja apenas "alvo do lado errado".
      const alive = invalidTargets.filter((x) => state.participants[x.pid].status !== 'dead');
      const shown = alive.find((x) => !SIDE_REASONS.includes(x.reason)) || alive[0] || invalidTargets[0];
      reason = shown
        ? `Nenhum alvo válido (${state.participants[shown.pid].name}: ${shown.reason.replace(/.$/, '')}).`
        : 'Nenhum alvo válido.';
    }
    return action({ ...def, reason, targeting: { kind: 'creature', count, range, validTargets, invalidTargets } });
  }

  const damageText = (attack, versatile) => (attack.damage || []).map((d, i) => {
    const dice = i === 0 && versatile ? attack.versatile_dice : d.dice;
    const flat = d.bonus ? ` ${d.bonus > 0 ? '+' : '-'} ${Math.abs(d.bonus)}` : '';
    return `${dice ? `${dice}${flat}` : d.bonus} ${X.damageName(d.type)}`;
  }).join(' e ');

  function attackActions(state, pid) {
    const p = state.participants[pid];
    const out = [];
    for (const attack of p.sheet.attacks || []) {
      if (attack.kind === 'unarmed') continue;
      const range = attack.range ? attack.range.long : attack.reach;
      const rangeText = attack.kind === 'ranged'
        ? `alcance ${attack.range.normal}/${attack.range.long} pés`
        : `alcance ${attack.reach} pés${attack.thrown ? `; arremesso ${attack.range.normal}/${attack.range.long} pés` : ''}`;
      const mastery = attack.mastery ? ` Maestria: ${X.rowName('weapon_masteries', attack.mastery)}.` : '';
      const stock = X.weaponStock(p, attack);
      const ammo = X.ammoItem(attack);
      const quantity = attack.thrown && stock !== null ? ` (${stock})`
        : ammo && !X.isMonster(p) ? ` (${X.itemCount(p, ammo)} de munição)` : '';
      const variants = [{ suffix: '', label: attack.name, intent: {} }];
      if (X.canUseVersatile(state, pid, attack)) {
        variants.push({ suffix: ':versatile', label: `${attack.name} (duas mãos)`, intent: { versatile: true } });
      }
      const imbued = X.imbued(p, attack);
      if (imbued) {
        for (const v of variants.slice()) {
          const type = imbued.data.damage_type_option;
          variants.push({
            suffix: `${v.suffix}:${type}`, label: `${v.label} (dano ${X.damageName(type)})`,
            intent: { ...v.intent, damageType: type },
          });
        }
      }
      for (const v of variants) {
        const intent = { type: 'attack', pid, attackId: attack.id, ...v.intent };
        out.push(creature(state, {
          id: `attack:${attack.id}${v.suffix}`,
          group: 'attack',
          label: `${v.label}${quantity}`,
          description: `+${attack.attack_bonus + (imbued ? imbued.data.attack_bonus : 0)} para atacar; ${damageText(attack, v.intent.versatile)}; ${rangeText}.${mastery}`,
          cost: p.turn.attacks_remaining > 0 ? 'attack' : 'action',
          reason: X.intents.attack.base(state, intent),
          intent,
          extra: attack.thrown ? { optionList: [{ id: 'melee', label: 'Corpo a corpo' }, { id: 'thrown', label: 'Arremessar' }], optionKey: 'mode' } : undefined,
        }, (id) => X.intents.attack.target(state, intent, id), 1, range));
      }
      // Ataque adicional da propriedade Leve.
      if (p.turn.light_used.length && X.hasProp(attack, 'light')) {
        const intent = { type: 'attack', pid, attackId: attack.id, offhand: true };
        const extra = X.lightExtra(state, pid, attack);
        out.push(creature(state, {
          id: `offhand:${attack.id}`,
          group: 'attack',
          label: `${attack.name} (ataque adicional)`,
          description: `Propriedade Leve${extra.nick ? ' com Ágil (parte da ação Atacar)' : ''}: sem o modificador de atributo no dano.`,
          cost: extra.nick ? 'free' : 'bonus_action',
          reason: X.intents.attack.base(state, intent),
          intent,
        }, (id) => X.intents.attack.target(state, intent, id), 1, range));
      }
    }
    const unarmed = X.unarmedAttack(p);
    const dc = rules().constants.UNARMED_DC_BASE + p.sheet.abilities.strength.mod + p.sheet.proficiency_bonus;
    const options = [
      ['damage', 'Ataque Desarmado', unarmed ? `+${unarmed.attack_bonus} para atacar; ${damageText(unarmed)}.` : ''],
      ['grapple', 'Agarrar', `Resistência de Força ou Destreza (CD ${dc}); falha: Agarrado.`],
      ['shove_push', 'Empurrar', `Resistência de Força ou Destreza (CD ${dc}); falha: empurrado 5 pés.`],
      ['shove_prone', 'Derrubar', `Resistência de Força ou Destreza (CD ${dc}); falha: Caído.`],
    ];
    for (const [mode, label, description] of options) {
      const intent = { type: 'unarmed', pid, mode };
      out.push(creature(state, {
        id: `unarmed:${mode}`, group: 'attack', label, description,
        cost: p.turn.attacks_remaining > 0 ? 'attack' : 'action',
        reason: X.intents.unarmed.base(state, intent), intent,
      }, (id) => X.intents.unarmed.target(state, intent, id), 1, rules().constants.MELEE_REACH));
    }
    return out;
  }

  const DIRECTIONS = [
    { id: 'n', label: 'Norte', x: 0, y: -1 }, { id: 'ne', label: 'Nordeste', x: 1, y: -1 },
    { id: 'e', label: 'Leste', x: 1, y: 0 }, { id: 'se', label: 'Sudeste', x: 1, y: 1 },
    { id: 's', label: 'Sul', x: 0, y: 1 }, { id: 'sw', label: 'Sudoeste', x: -1, y: 1 },
    { id: 'w', label: 'Oeste', x: -1, y: 0 }, { id: 'nw', label: 'Noroeste', x: -1, y: -1 },
  ];

  const SKILL_COST = {
    bonus_action: 'bonus_action', magic_action: 'action', action: 'action', attack_replacement: 'attack', no_action: 'free',
  };

  function skillActions(state, pid) {
    const p = state.participants[pid];
    const out = [];
    for (const own of p.sheet.skills || []) {
      const skill = X.activeSkill(p, own.skill_id);
      if (!skill) continue;
      const res = skill.resource ? p.resources[skill.resource.key] : null;
      const label = res ? `${skill.name} (${res.current}/${res.max})` : skill.name;
      const intent = { type: 'use_skill', pid, skillId: skill.id };
      const reason = X.intents.use_skill.base(state, intent);
      const def = {
        id: `skill:${skill.id}`, group: 'skill', label, description: skill.description,
        cost: SKILL_COST[skill.action_type] || 'none', reason, intent,
      };
      const check = (id) => X.intents.use_skill.target(state, intent, id);
      if (skill.kind === 'healing_pool') {
        const pool = X.resourceLeft(p, skill.resource.key);
        const cures = X.poolInfo(state, intent, skill, pid).cures;
        def.extra = {
          amountRange: { min: 0, max: pool },
          optionList: cures.map((c) => ({ id: c.condition, label: `Remover ${X.conditionName(c.condition)} (${c.cost} PV da reserva)`, cost: c.cost })),
          optionKey: 'cure',
        };
        const built = creature(state, def, check, 1, skill.range || rules().constants.MELEE_REACH);
        // Condicoes removiveis por alvo, para a interface.
        built.cureByTarget = {};
        for (const id of built.targeting.validTargets) {
          const info = X.poolInfo(state, intent, skill, id);
          built.cureByTarget[id] = info.present.filter((c) => c.cost <= info.pool).map((c) => c.condition);
        }
        out.push(built);
      } else if (skill.kind === 'save_condition') {
        out.push(creature(state, def, check, X.abjureLimit(state, pid, skill), skill.range));
      } else if (skill.kind === 'weapon_imbue') {
        const weapons = X.imbueWeapons(p);
        def.extra = { optionList: weapons.map((a) => ({ id: a.id, label: a.name })), optionKey: 'attackId' };
        out.push(action(def));
      } else if (skill.kind === 'area_damage') {
        const range = Math.max(...skill.area.map((a) => a.size));
        out.push(action({
          ...def,
          description: `${skill.description} Dano: ${skill.damage_dice} ${X.damageName(skill.damage_type)}; CD ${X.saveDC(state, pid, skill.save)}.`,
          targeting: {
            kind: 'area', count: 1, range, validTargets: [], invalidTargets: [],
            shapes: skill.area.map((a) => ({
              ...a, id: a.shape, label: a.shape === 'cone' ? `Cone de ${a.size} pés` : `Linha de ${a.size} pés`,
            })),
            directions: DIRECTIONS.map((d) => ({ ...d })),
          },
        }));
      } else {
        out.push(action(def));
        if (skill.kind === 'nimbus' && skill.grants_resource && skill.grants_resource.restore_with) {
          const restore = { type: 'use_skill', pid, skillId: skill.id, options: { restore: true } };
          out.push(action({
            id: `skill:${skill.id}:restore`, group: 'skill', label: `Restaurar ${skill.name}`,
            description: 'Gasta um espaço de magia de 5º círculo para recuperar o uso.', cost: 'free',
            reason: X.intents.use_skill.base(state, restore), intent: restore,
          }));
        }
      }
    }
    return out;
  }

  function spellActions(state, pid) {
    const p = state.participants[pid];
    const out = [];
    for (const entry of p.sheet.spells || []) {
      if (!entry.prepared && !entry.always_prepared) continue;
      const spell = X.row('spells', entry.spell_id);
      if (!spell || spell.automation === 'reference' || X.isSmite(spell)) continue;
      const type = spell.casting_time.type;
      if (type !== 'action' && type !== 'bonus_action') continue;
      const intent = { type: 'cast', pid, spellId: spell.id };
      const payments = X.castPayments(state, pid, spell);
      const slotOptions = spell.spell_level === 0 ? [] : payments.map((pay) => ({
        id: pay.id,
        free: pay.free,
        slotLevel: pay.free ? undefined : pay.slot,
        label: pay.free ? 'Sem gastar espaço' : `Espaço de ${pay.slot}º círculo (${X.resourceLeft(p, `spell_slot_${pay.slot}`)})`,
        maxTargets: X.maxTargets(spell, pay.slot),
      }));
      if (payments.length && spell.spell_level > 0) {
        if (payments[0].free) intent.free = true;
        else intent.slotLevel = payments[0].slot;
      }
      const reason = X.intents.cast.base(state, intent);
      const max = payments.length ? X.maxTargets(spell, payments[0].slot) : X.maxTargets(spell, spell.spell_level);
      const extra = { spellId: spell.id, spellLevel: spell.spell_level, slotOptions };
      if (spell.effects.some((e) => e.type === 'command')) {
        extra.optionList = X.commandOptions(spell).map((id) => ({ id, label: X.commandLabel(id) }));
        extra.optionKey = 'option';
      }
      if (spell.effects.some((e) => e.type === 'check_bonus_die')) {
        extra.optionList = ['medicine', 'athletics', 'acrobatics'].map((id) => ({ id, label: X.skillCheckName(id) }));
        extra.optionKey = 'option';
      }
      const removal = spell.effects.find((e) => e.type === 'remove_condition');
      if (removal) {
        extra.optionList = removal.conditions.map((id) => ({ id, label: X.conditionName(id) }));
        extra.optionKey = 'option';
      }
      const def = {
        id: `cast:${spell.id}`, group: 'magic', label: spell.name, description: spell.description,
        cost: type === 'action' ? 'action' : 'bonus_action', reason, intent, extra,
      };
      const check = (id) => X.intents.cast.target(state, intent, id);
      const built = spell.targets.kind === 'self'
        ? action({
          ...def,
          targeting: { kind: 'none', count: 0, range: 0, validTargets: [pid], invalidTargets: [] },
        })
        : creature(state, def, check, max, X.spellRange(spell));
      if (removal) {
        built.optionsByTarget = {};
        for (const id of built.targeting.validTargets) {
          built.optionsByTarget[id] = removal.conditions
            .filter((c) => state.participants[id].conditions.some((x) => x.id === c));
        }
      }
      out.push(built);
    }
    // Castigos aparecem bloqueados, com a explicacao.
    for (const entry of p.sheet.spells || []) {
      const spell = X.row('spells', entry.spell_id);
      if (!spell || spell.automation === 'reference' || !X.isSmite(spell)) continue;
      if (!entry.prepared && !entry.always_prepared) continue;
      const intent = { type: 'cast', pid, spellId: spell.id };
      out.push(action({
        id: `cast:${spell.id}`, group: 'magic', label: spell.name, description: spell.description, cost: 'bonus_action',
        reason: 'Oferecida automaticamente ao acertar com arma corpo a corpo ou Ataque Desarmado.', intent,
        extra: { spellId: spell.id, spellLevel: spell.spell_level, slotOptions: [], triggered: true },
      }));
    }
    return out;
  }

  function itemActions(state, pid) {
    const p = state.participants[pid];
    const out = [];
    for (const entry of p.inventory) {
      const intent = { type: 'use_item', pid, inventoryId: entry.inventory_id };
      const { item, kind } = X.itemInfo(state, intent);
      if (!item) continue;
      if (kind === 'potion' && entry.quantity > 0) {
        const def = {
          id: `item:${entry.inventory_id}`, group: 'item', label: `${item.name} (${entry.quantity})`,
          description: item.description, cost: 'bonus_action', reason: X.intents.use_item.base(state, intent), intent,
        };
        out.push(creature(state, def, (id) => X.intents.use_item.target(state, intent, id), 1,
          item.range || rules().constants.MELEE_REACH));
      } else if (kind === 'shield' && entry.quantity > 0) {
        out.push(action({
          id: `item:${entry.inventory_id}`, group: 'item',
          label: `${entry.equipped ? 'Guardar' : 'Empunhar'} ${item.name}`,
          description: `Ação Usar. Bônus de CA: ${X.shieldBonus(entry.item_id)}.`,
          cost: 'action', reason: X.intents.use_item.base(state, intent), intent,
        }));
      }
    }
    return out;
  }

  function basicActions(state, pid) {
    const p = state.participants[pid];
    const out = [];
    const add = (id, type, group, label, description, cost, extraIntent) => {
      const intent = { type, pid, ...(extraIntent || {}) };
      const reason = X.check(state, intent);
      out.push(action({ id, group, label, description, cost, reason, intent }));
    };

    const cells = state.status === 'active' && !state.pending && X.currentPid(state) === pid
      && !X.restriction(state, pid, 'move') ? combat.grid.reachable(state, pid) : [];
    let moveReason = X.turnReason(state, pid, { movement: true });
    if (!moveReason && X.speed(state, pid) <= 0) moveReason = 'Deslocamento 0.';
    if (!moveReason) moveReason = X.restriction(state, pid, 'move');
    if (!moveReason && !cells.length) moveReason = 'Sem movimento suficiente ou sem destino livre.';
    out.push(action({
      id: 'move', group: 'movement', label: 'Mover', cost: 'movement', reason: moveReason,
      description: `Movimento restante: ${X.movementLeft(state, pid)} pés.`,
      intent: { type: 'move', pid },
      targeting: { kind: 'cell', count: 1, range: X.movementLeft(state, pid), validTargets: [], invalidTargets: [] },
      extra: { cells: cells.map((c) => ({ x: c.x, y: c.y, cost: c.cost, path: c.path })) },
    }));
    add('stand_up', 'stand_up', 'movement', 'Levantar', `Gasta ${X.standCost(state, pid)} pés de movimento.`, 'movement');
    add('drop_prone', 'drop_prone', 'movement', 'Jogar-se no chão', 'Fica Caído sem gastar movimento.', 'free');

    const grapples = X.grapplersOf(state, pid);
    if (grapples.length) {
      for (const g of grapples) {
        const intent = { type: 'escape_grapple', pid, sourceId: g.source_pid };
        out.push(action({
          id: `escape_grapple:${g.source_pid}`, group: 'basic', label: `Escapar de ${X.name(state, g.source_pid)}`,
          description: `Teste de Atletismo ou Acrobacia contra CD ${g.data.dc}.`, cost: 'action',
          reason: X.check(state, intent), intent,
          extra: {
            optionList: ['athletics', 'acrobatics'].map((id) => ({ id, label: `${X.skillCheckName(id)} (+${p.sheet.checks[id].mod})` })),
            optionKey: 'skill',
          },
        }));
      }
    } else {
      add('escape_grapple', 'escape_grapple', 'basic', 'Escapar de agarrão', 'Teste de Atletismo ou Acrobacia.', 'action');
    }
    for (const gid of X.draggedBy(state, pid)) {
      add(`release_grapple:${gid}`, 'release_grapple', 'basic', `Soltar ${X.name(state, gid)}`, 'Sem custo de ação.', 'free', { targetId: gid });
    }

    add('dash', 'dash', 'basic', 'Disparada', 'Ganha movimento extra igual ao Deslocamento.', 'action');
    add('disengage', 'disengage', 'basic', 'Desengajar', 'Seu movimento não provoca Ataques de Oportunidade neste turno.', 'action');
    add('dodge', 'dodge', 'basic', 'Esquivar', 'Ataques contra você têm desvantagem; vantagem em resistências de Destreza.', 'action');
    const stabilize = { type: 'stabilize', pid };
    out.push(creature(state, {
      id: 'stabilize', group: 'basic', label: 'Estabilizar (Ajudar)',
      description: `Sabedoria (Medicina) CD ${rules().constants.STABILIZE_DC} em criatura Inconsciente adjacente.`,
      cost: 'action', reason: X.intents.stabilize.base(state, stabilize), intent: stabilize,
    }, (id) => X.intents.stabilize.target(state, stabilize, id), 1, rules().constants.ADJACENT_FEET));
    add('drop_concentration', 'drop_concentration', 'basic', p.concentration ? `Encerrar Concentração (${p.concentration_name})` : 'Encerrar Concentração',
      'Sem custo de ação.', 'free');
    for (const { effect, targetId } of X.endableEffects(state, pid)) {
      add(`end_effect:${effect.id}`, 'end_effect', 'basic',
        `Encerrar ${effect.name}${targetId === pid ? '' : ` em ${X.name(state, targetId)}`}`, 'Sem custo de ação.', 'free', { effectId: effect.id });
    }
    add('end_turn', 'end_turn', 'turn', 'Encerrar turno', 'Passa a vez.', 'none');
    return out;
  }

  X.legalActions = (state, pid) => {
    if (!Object.prototype.hasOwnProperty.call(state.participants, pid)) return [];
    return [
      ...attackActions(state, pid),
      ...skillActions(state, pid),
      ...spellActions(state, pid),
      ...itemActions(state, pid),
      ...basicActions(state, pid),
    ];
  };
})(globalThis.RPG = globalThis.RPG || {});
