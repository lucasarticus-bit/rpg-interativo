(function (RPG) {
  'use strict';

  // Validacao e execucao das intencoes; legalActions usa exatamente as mesmas verificacoes.
  const combat = (RPG.combat = RPG.combat || {});
  const X = (combat.internal = combat.internal || {});

  const rules = () => RPG.core.rules;
  const I = (X.intents = X.intents || {});

  // ---------------------------------------------------------------- economia de acoes

  function turnReason(state, pid, opts) {
    if (state.status !== 'active') return 'O combate já terminou.';
    if (state.pending) return 'Há uma decisão pendente.';
    const p = state.participants[pid];
    if (!p) return 'Participante desconhecido.';
    if (X.currentPid(state) !== pid) return 'Não é o seu turno.';
    if (opts && opts.free) return null;
    if (p.status !== 'ok') return `${p.name} está inconsciente ou fora de combate.`;
    // Incapacitado nao impede movimento (p. 184): quem decide o movimento e o Deslocamento.
    if (!(opts && opts.movement) && X.incapacitated(state, pid)) return `${p.name} está Incapacitado.`;
    return null;
  }

  // kind: 'attack' | 'basic' | 'magic'
  function actionReason(state, pid, kind) {
    const t = state.participants[pid].turn;
    if (!t.action_available && !(kind !== 'magic' && t.extra_actions > 0)) {
      return kind === 'magic' && t.extra_actions > 0
        ? 'O Surto de Ação não permite a ação de Magia.'
        : 'A ação deste turno já foi usada.';
    }
    return X.restriction(state, pid, 'action');
  }

  function bonusReason(state, pid) {
    if (!state.participants[pid].turn.bonus_available) return 'A Ação Bônus deste turno já foi usada.';
    return X.restriction(state, pid, 'bonus');
  }

  function attackReason(state, pid) {
    if (state.participants[pid].turn.attacks_remaining > 0) return X.restriction(state, pid, 'action');
    return actionReason(state, pid, 'attack');
  }

  X.spendAction = (ctx, pid, kind) => {
    const t = ctx.state.participants[pid].turn;
    // Gasta primeiro a acao extra, que nao serve para Magia.
    if (kind !== 'magic' && t.extra_actions > 0) t.extra_actions -= 1;
    else t.action_available = false;
    t.attacks_remaining = 0;
    t.loading_used = false;
    X.useRestricted(ctx.state, pid, 'action');
  };

  X.spendBonus = (ctx, pid) => {
    ctx.state.participants[pid].turn.bonus_available = false;
    X.useRestricted(ctx.state, pid, 'bonus');
  };

  const attacksPerAction = (p) => p.sheet.attacks_per_action || 1;

  X.spendAttack = (ctx, pid) => {
    const p = ctx.state.participants[pid];
    if (p.turn.attacks_remaining > 0) {
      p.turn.attacks_remaining -= 1;
    } else {
      X.spendAction(ctx, pid, 'attack');
      p.turn.attacks_remaining = attacksPerAction(p) - 1;
      p.turn.attack_action_taken = true;
    }
  };

  // ---------------------------------------------------------------- alvos comuns

  const exists = (state, id) => typeof id === 'string' && Object.prototype.hasOwnProperty.call(state.participants, id);

  function basicTarget(state, targetId) {
    const t = exists(state, targetId) ? state.participants[targetId] : null;
    if (!t) return 'Alvo inexistente.';
    if (t.status === 'dead') return `${t.name} está morto.`;
    if (t.status === 'fled') return `${t.name} fugiu do combate.`;
    return null;
  }

  function hostileReason(state, pid, targetId) {
    const base = basicTarget(state, targetId);
    if (base) return base;
    if (targetId === pid) return 'Não é possível mirar em si mesmo.';
    if (X.sameTeam(state, pid, targetId)) return 'É um aliado.';
    if (X.charmedBy(state, pid, targetId)) return 'Você está Enfeitiçado por este alvo.';
    return null;
  }

  function rangeReason(state, pid, targetId, range) {
    const distance = combat.grid.distance(state.participants[pid], state.participants[targetId]);
    if (distance > range) return `Fora do alcance (${distance} pés; alcance ${range} pés).`;
    if (combat.grid.cover(state, pid, targetId) === 'total') return 'Alvo atrás de cobertura total.';
    return null;
  }

  // ---------------------------------------------------------------- ataques

  function lightExtra(state, pid, attack) {
    const p = state.participants[pid];
    const used = p.turn.light_used;
    if (!used.length) return { reason: 'Antes, ataque com uma arma Leve na ação Atacar.' };
    if (p.turn.light_extra_used) return { reason: 'O ataque adicional de arma Leve já foi usado neste turno.' };
    if (!X.hasProp(attack, 'light')) return { reason: 'O ataque adicional exige uma arma Leve.' };
    const stock = X.weaponStock(p, attack);
    if (!used.some((id) => id !== attack.id) && !(stock !== null && stock >= 2)) {
      return { reason: 'O ataque adicional precisa ser com outra arma Leve.' };
    }
    const nick = attack.mastery === 'nick'
      || used.some((id) => id !== attack.id && (X.findAttack(p, id) || {}).mastery === 'nick');
    return { reason: nick ? null : bonusReason(state, pid), nick };
  }

  function attackBase(state, intent) {
    const turn = turnReason(state, intent.pid);
    if (turn) return turn;
    const p = state.participants[intent.pid];
    const attack = X.findAttack(p, intent.attackId);
    if (!attack) return 'Ataque desconhecido.';
    const stock = X.weaponStock(p, attack);
    if (stock !== null && stock <= 0) return `Não há mais ${attack.name} no inventário.`;
    if (X.hasProp(attack, 'two_handed')) {
      if (X.shieldEntry(p)) return 'Arma de duas mãos: não é possível usar com o escudo empunhado.';
      if (X.draggedBy(state, intent.pid).length) return 'Arma de duas mãos: uma mão está ocupada agarrando.';
    }
    if (attack.kind !== 'unarmed' && X.draggedBy(state, intent.pid).length >= (X.shieldEntry(p) ? 1 : 2)) {
      return 'As mãos estão ocupadas agarrando (solte o alvo).';
    }
    if (intent.versatile && !X.canUseVersatile(state, intent.pid, attack)) {
      return 'O dano com duas mãos exige arma Versátil e as duas mãos livres (sem escudo).';
    }
    if (intent.damageType && intent.damageType !== attack.damage[0].type) {
      const imbued = X.imbued(p, attack);
      if (!imbued || imbued.data.damage_type_option !== intent.damageType) return 'Tipo de dano indisponível para este ataque.';
    }
    if (intent.offhand) return lightExtra(state, intent.pid, attack).reason;
    return attackReason(state, intent.pid);
  }

  function attackTarget(state, intent, targetId) {
    const p = state.participants[intent.pid];
    const attack = X.findAttack(p, intent.attackId);
    if (!attack) return 'Ataque desconhecido.';
    const hostile = hostileReason(state, intent.pid, targetId);
    if (hostile) return hostile;
    const distance = combat.grid.distance(p, state.participants[targetId]);
    const mode = X.attackMode(attack, distance, intent.mode);
    if (!mode.ok) return mode.reason;
    if (mode.mode === 'ranged' && !X.isMonster(p)) {
      const ammo = X.ammoItem(attack);
      if (ammo && X.itemCount(p, ammo) <= 0) return `Sem munição (${X.rowName('items', ammo)}).`;
      if (X.hasProp(attack, 'loading') && p.turn.loading_used && p.turn.attacks_remaining > 0 && !intent.offhand) {
        return 'Recarga: só um disparo desta arma por ação.';
      }
    }
    if (combat.grid.cover(state, intent.pid, targetId) === 'total') return 'Alvo atrás de cobertura total.';
    return null;
  }

  I.attack = {
    check: (state, intent) => attackBase(state, intent) || attackTarget(state, intent, intent.targetId),
    base: attackBase,
    target: attackTarget,
    run(ctx, intent) {
      const state = ctx.state;
      const p = state.participants[intent.pid];
      const attack = X.findAttack(p, intent.attackId);
      const distance = combat.grid.distance(p, state.participants[intent.targetId]);
      const { mode } = X.attackMode(attack, distance, intent.mode);
      if (intent.offhand) {
        const extra = lightExtra(state, intent.pid, attack);
        p.turn.light_extra_used = true;
        if (!extra.nick) X.spendBonus(ctx, intent.pid);
      } else {
        X.spendAttack(ctx, intent.pid);
        if (X.hasProp(attack, 'light')) p.turn.light_used.push(attack.id);
      }
      if (mode === 'ranged' && X.hasProp(attack, 'loading')) p.turn.loading_used = true;
      X.push(ctx, {
        kind: 'attack', pid: intent.pid, target: intent.targetId, attackId: attack.id, mode,
        versatile: Boolean(intent.versatile), damageType: intent.damageType, offhand: Boolean(intent.offhand),
      });
    },
  };

  const UNARMED_MODES = ['damage', 'grapple', 'shove_push', 'shove_prone'];
  const unarmedAttack = (p) => (p.sheet.attacks || []).find((a) => a.kind === 'unarmed') || null;

  function unarmedBase(state, intent) {
    const turn = turnReason(state, intent.pid);
    if (turn) return turn;
    if (!UNARMED_MODES.includes(intent.mode)) return 'Opção de Ataque Desarmado inválida.';
    const p = state.participants[intent.pid];
    if (intent.mode === 'damage' && !unarmedAttack(p)) return 'Sem Ataque Desarmado na ficha.';
    if (intent.mode === 'grapple' && X.freeHands(state, intent.pid) < 1) return 'Agarrar exige uma mão livre.';
    return attackReason(state, intent.pid);
  }

  function unarmedTarget(state, intent, targetId) {
    const hostile = hostileReason(state, intent.pid, targetId);
    if (hostile) return hostile;
    const p = state.participants[intent.pid];
    const t = state.participants[targetId];
    const reach = unarmedAttack(p) ? unarmedAttack(p).reach : rules().constants.MELEE_REACH;
    const range = rangeReason(state, intent.pid, targetId, reach);
    if (range) return range;
    if (intent.mode !== 'damage' && X.sizeRank(t) > X.sizeRank(p) + 1) return 'Alvo grande demais.';
    if (intent.mode === 'grapple' && t.conditions.some((c) => c.id === 'grappled' && c.source_pid === intent.pid)) {
      return 'Você já está agarrando este alvo.';
    }
    if (intent.mode === 'shove_prone' && X.has(state, targetId, 'prone')) return 'O alvo já está Caído.';
    return null;
  }

  I.unarmed = {
    check: (state, intent) => unarmedBase(state, intent) || unarmedTarget(state, intent, intent.targetId),
    base: unarmedBase,
    target: unarmedTarget,
    run(ctx, intent) {
      X.spendAttack(ctx, intent.pid);
      if (intent.mode === 'damage') {
        X.push(ctx, {
          kind: 'attack', pid: intent.pid, target: intent.targetId,
          attackId: unarmedAttack(ctx.state.participants[intent.pid]).id, mode: 'melee',
        });
        return;
      }
      const verb = { grapple: 'tenta agarrar', shove_push: 'tenta empurrar', shove_prone: 'tenta derrubar' }[intent.mode];
      X.log(ctx, 'unarmed', intent.pid, `${X.name(ctx.state, intent.pid)} ${verb} ${X.name(ctx.state, intent.targetId)}.`);
      X.push(ctx, { kind: 'unarmed', pid: intent.pid, target: intent.targetId, mode: intent.mode });
    },
  };

  // ---------------------------------------------------------------- magias

  function spellContext(state, intent) {
    const p = state.participants[intent.pid];
    const spell = X.row('spells', intent.spellId);
    const entry = spell ? X.sheetSpell(p, spell.id) : null;
    return { p, spell, entry };
  }

  function paymentOf(state, intent, spell) {
    const payments = X.castPayments(state, intent.pid, spell);
    if (intent.free) return payments.find((x) => x.free) || null;
    if (spell.spell_level === 0) return payments[0] || null;
    const level = intent.slotLevel === undefined || intent.slotLevel === null ? spell.spell_level : intent.slotLevel;
    return payments.find((x) => !x.free && x.slot === level) || null;
  }

  // Verificacoes que nao dependem de espaco escolhido nem de alvo.
  function spellGeneral(state, intent) {
    const turn = turnReason(state, intent.pid);
    if (turn) return turn;
    const { p, spell, entry } = spellContext(state, intent);
    if (!spell) return 'Magia desconhecida.';
    if (!entry) return 'Magia não preparada.';
    if (spell.automation === 'reference') return 'Magia disponível apenas como referência.';
    if (X.isSmite(spell)) return 'Oferecida automaticamente ao acertar com arma corpo a corpo ou Ataque Desarmado.';
    const type = spell.casting_time.type;
    if (type !== 'action' && type !== 'bonus_action') return 'Tempo de conjuração não disponível em combate.';
    if (p.cannot_cast) return 'Não é possível conjurar usando armadura sem treino.';
    if (!X.hasMaterial(p, spell)) return `Falta o componente material: ${X.rowName('items', spell.material.item_id)}.`;
    const economy = type === 'action' ? actionReason(state, intent.pid, 'magic') : bonusReason(state, intent.pid);
    if (economy) return economy;
    if (!X.castPayments(state, intent.pid, spell).length) {
      return p.turn.slot_spent ? 'Só é possível gastar um espaço de magia por turno.' : 'Sem espaços de magia disponíveis.';
    }
    return null;
  }

  function spellBase(state, intent) {
    const general = spellGeneral(state, intent);
    if (general) return general;
    const { p, spell } = spellContext(state, intent);
    if (!paymentOf(state, intent, spell)) {
      if (intent.free) return 'Não há conjuração gratuita disponível.';
      return p.turn.slot_spent ? 'Só é possível gastar um espaço de magia por turno.' : 'Espaço de magia indisponível.';
    }
    return null;
  }

  function spellTarget(state, intent, targetId) {
    const { spell } = spellContext(state, intent);
    if (!spell) return 'Magia desconhecida.';
    const base = basicTarget(state, targetId);
    if (base) return base;
    const kind = spell.targets.kind;
    if (kind === 'self') return targetId === intent.pid ? null : 'Só pode afetar você.';
    if (X.isHarmfulSpell(spell) || kind === 'enemy') {
      const hostile = hostileReason(state, intent.pid, targetId);
      if (hostile) return hostile;
    } else if (!X.sameTeam(state, intent.pid, targetId)) {
      return 'Só aliados.';
    }
    const range = spell.range === 'touch' ? rules().constants.MELEE_REACH : spell.range === 'self' ? 0 : spell.range;
    const reason = rangeReason(state, intent.pid, targetId, range);
    if (reason) return reason;
    const removal = spell.effects.find((e) => e.type === 'remove_condition');
    if (removal) {
      const t = state.participants[targetId];
      const present = removal.conditions.filter((c) => t.conditions.some((x) => x.id === c));
      if (!present.length) return 'Sem condição que a magia remova.';
      if (intent.option && !present.includes(intent.option)) return 'O alvo não tem essa condição.';
    }
    return null;
  }

  function spellRange(spell) {
    if (spell.range === 'touch') return rules().constants.MELEE_REACH;
    if (spell.range === 'self') return 0;
    return spell.range;
  }

  const targetsOf = (state, intent, spell) => {
    if (spell.targets.kind === 'self') return [intent.pid];
    return intent.targets || [];
  };

  function optionReason(spell, intent) {
    if (spell.effects.some((e) => e.type === 'command') && !X.commandOptions(spell).includes(intent.option)) {
      return 'Escolha a ordem do Comando.';
    }
    if (spell.effects.some((e) => e.type === 'check_bonus_die')) {
      const skill = X.row('proficiencies', intent.option);
      if (!skill || skill.type !== 'skill') return 'Escolha a perícia.';
    }
    const removal = spell.effects.find((e) => e.type === 'remove_condition');
    if (removal && !removal.conditions.includes(intent.option)) return 'Escolha a condição a remover.';
    return null;
  }

  I.cast = {
    check(state, intent) {
      const base = spellBase(state, intent);
      if (base) return base;
      const { spell } = spellContext(state, intent);
      const targets = targetsOf(state, intent, spell);
      if (!Array.isArray(targets) || !targets.length) return 'Escolha o alvo.';
      if (new Set(targets).size !== targets.length) return 'Alvos repetidos.';
      const max = X.maxTargets(spell, paymentOf(state, intent, spell).slot);
      if (targets.length > max) return `No máximo ${max} alvo(s).`;
      for (const id of targets) {
        const reason = spellTarget(state, intent, id);
        if (reason) return reason;
      }
      return optionReason(spell, intent);
    },
    base: spellGeneral,
    target: spellTarget,
    run(ctx, intent) {
      const state = ctx.state;
      const { p, spell } = spellContext(state, intent);
      const payment = paymentOf(state, intent, spell);
      const targets = targetsOf(state, intent, spell).slice();
      if (spell.casting_time.type === 'action') X.spendAction(ctx, intent.pid, 'magic');
      else X.spendBonus(ctx, intent.pid);
      X.paySpell(ctx, intent.pid, spell, payment);
      const how = spell.spell_level === 0 ? '' : payment.free ? ' sem gastar espaço' : ` com espaço de ${payment.slot}º círculo`;
      X.log(ctx, 'cast', intent.pid, `${p.name} conjura ${spell.name}${how} em ${X.list(targets.map((id) => X.name(state, id)))}.`,
        { spellId: spell.id, targets });
      const group = spell.duration.concentration ? X.startConcentration(ctx, intent.pid, spell.name) : null;
      X.push(ctx, { kind: 'spell', pid: intent.pid, spellId: spell.id, slot: payment.slot, targets, option: intent.option, group });
    },
  };

  // ---------------------------------------------------------------- habilidades

  const SKILL_KINDS = ['heal', 'extra_action', 'healing_pool', 'save_condition', 'weapon_imbue', 'nimbus', 'area_damage', 'dash'];
  const ACTIVE_TYPES = ['action', 'magic_action', 'bonus_action', 'no_action', 'attack_replacement'];

  // Habilidade ativavel: dados do catalogo mais os valores ja escalados da ficha.
  X.activeSkill = (p, skillId) => {
    const own = (p.sheet.skills || []).find((s) => s.skill_id === skillId && s.unlocked !== false);
    if (!own) return null;
    const row = X.row('skills', skillId);
    if (!row) return null;
    const skill = {
      id: skillId,
      name: own.name || row.name,
      description: own.description || row.description,
      action_type: own.action_type || row.action_type,
      automation: own.automation || row.automation,
      resource: row.resource || null,
      range: own.range !== undefined && own.range !== null ? own.range : row.range,
      area: own.area || row.area,
      save: own.save || row.save,
      damage_dice: own.damage_dice || X.scaled(row, p.sheet.level, 'damage_dice'),
      damage_type: own.damage_type || row.damage_type,
      grants_resource: row.grants_resource || null,
      effects: X.skillEffects(p, skillId),
    };
    if (skill.damage_type === 'ancestry') {
      const res = (p.sheet.effects || []).find((e) => e.type === 'resistance' && e.origin_type === 'skill');
      skill.damage_type = res ? res.damage_type : null;
    }
    if (skill.automation === 'reference' || !ACTIVE_TYPES.includes(skill.action_type)) return null;
    skill.kind = SKILL_KINDS.find((k) => skill.effects.some((e) => e.type === k)) || null;
    return skill.kind ? skill : null;
  };

  const effectOf = (skill, type) => skill.effects.find((e) => e.type === type);
  const costKey = (skill) => (skill.resource ? skill.resource.key : null);

  X.saveDC = (state, pid, save) => rules().evalFormula(save.dc, X.vars(state, pid));
  X.abjureLimit = (state, pid, skill) => {
    const e = effectOf(skill, 'save_condition');
    return Math.max(e.min_targets || 1, rules().evalFormula(e.targets, X.vars(state, pid)));
  };

  function skillBase(state, intent) {
    const turn = turnReason(state, intent.pid);
    if (turn) return turn;
    const p = state.participants[intent.pid];
    const skill = X.activeSkill(p, intent.skillId);
    if (!skill) return 'Habilidade indisponível.';
    const options = intent.options || {};
    if (skill.kind === 'nimbus' && options.restore) {
      const restore = skill.grants_resource && skill.grants_resource.restore_with;
      if (!restore) return 'Esta habilidade não pode ser restaurada.';
      const own = X.resource(p, costKey(skill));
      if (!own || own.current >= own.max) return `${skill.name} já está disponível.`;
      if (X.resourceLeft(p, restore.key) < restore.cost) return 'Sem espaço de magia de 5º círculo.';
      return null;
    }
    if (costKey(skill) && X.resourceLeft(p, costKey(skill)) < 1) return `Sem usos de ${skill.name}.`;
    if (skill.action_type === 'bonus_action') return bonusReason(state, intent.pid);
    if (skill.action_type === 'magic_action') return actionReason(state, intent.pid, 'magic');
    if (skill.action_type === 'action') return actionReason(state, intent.pid, 'basic');
    if (skill.action_type === 'attack_replacement') return attackReason(state, intent.pid);
    if (skill.kind === 'extra_action') {
      if (p.turn.extra_action_used) return `${skill.name} só pode ser usado uma vez por turno.`;
      return null;
    }
    if (skill.kind === 'weapon_imbue') {
      if (!X.imbueWeapons(p).length) return 'Não há arma corpo a corpo para imbuir.';
      return attackReason(state, intent.pid);
    }
    return null;
  }

  X.imbueWeapons = (p) => (p.sheet.attacks || []).filter((a) => a.kind === 'melee'
    && (X.weaponStock(p, a) === null || X.weaponStock(p, a) > 0));

  function poolInfo(state, intent, skill, targetId) {
    const p = state.participants[intent.pid];
    const t = state.participants[targetId];
    const effect = effectOf(skill, 'healing_pool');
    const cures = effect.cure.map((c) => ({ condition: c.condition, cost: c.cost }));
    const extend = X.sheetEffects(p, 'extend_cure')[0];
    if (extend) for (const c of extend.conditions) cures.push({ condition: c, cost: extend.cost });
    const present = t ? cures.filter((c) => t.conditions.some((x) => x.id === c.condition)) : [];
    return { pool: X.resourceLeft(p, effect.resource), resource: effect.resource, cures, present };
  }
  X.poolInfo = poolInfo;

  function skillTarget(state, intent, targetId) {
    const p = state.participants[intent.pid];
    const skill = X.activeSkill(p, intent.skillId);
    if (!skill) return 'Habilidade indisponível.';
    if (skill.kind === 'healing_pool') {
      const base = basicTarget(state, targetId);
      if (base) return base;
      if (!X.sameTeam(state, intent.pid, targetId)) return 'Só aliados.';
      const reason = rangeReason(state, intent.pid, targetId, skill.range || rules().constants.MELEE_REACH);
      if (reason) return reason;
      const t = state.participants[targetId];
      const info = poolInfo(state, intent, skill, targetId);
      const curable = info.present.some((c) => c.cost <= info.pool);
      if (t.hp >= t.max_hp && !curable) return 'PV cheios e sem condição que possa ser removida.';
      return null;
    }
    if (skill.kind === 'save_condition') {
      const hostile = hostileReason(state, intent.pid, targetId);
      return hostile || rangeReason(state, intent.pid, targetId, skill.range);
    }
    return 'Esta habilidade não usa alvo.';
  }

  function skillDetail(state, intent) {
    const p = state.participants[intent.pid];
    const skill = X.activeSkill(p, intent.skillId);
    const options = intent.options || {};
    const targets = Array.isArray(intent.targets) ? intent.targets : [];
    if (skill.kind === 'healing_pool') {
      if (targets.length !== 1) return 'Escolha um alvo.';
      if (options.cure !== undefined && !Array.isArray(options.cure)) return 'Lista de condições inválida.';
      const reason = skillTarget(state, intent, targets[0]);
      if (reason) return reason;
      const info = poolInfo(state, intent, skill, targets[0]);
      const cure = options.cure || [];
      const amount = options.amount === undefined ? 0 : options.amount;
      if (!Number.isInteger(amount) || amount < 0) return 'Quantidade de cura inválida.';
      let cost = amount;
      for (const id of cure) {
        const found = info.present.find((c) => c.condition === id);
        if (!found) return 'O alvo não tem uma das condições escolhidas ou ela não pode ser removida.';
        cost += found.cost;
      }
      if (new Set(cure).size !== cure.length) return 'Condições repetidas.';
      if (cost <= 0) return 'Informe quantos PV curar ou qual condição remover.';
      if (cost > info.pool) return `A reserva tem apenas ${info.pool} PV.`;
      return null;
    }
    if (skill.kind === 'save_condition') {
      if (!targets.length) return 'Escolha ao menos um alvo.';
      if (new Set(targets).size !== targets.length) return 'Alvos repetidos.';
      const max = X.abjureLimit(state, intent.pid, skill);
      if (targets.length > max) return `No máximo ${max} alvo(s).`;
      for (const id of targets) {
        const reason = skillTarget(state, intent, id);
        if (reason) return reason;
      }
      return null;
    }
    if (skill.kind === 'weapon_imbue') {
      if (!X.imbueWeapons(p).some((a) => a.id === options.attackId)) return 'Escolha a arma corpo a corpo a imbuir.';
      return null;
    }
    if (skill.kind === 'area_damage') {
      if (!(skill.area || []).some((a) => a.shape === options.shape)) return 'Escolha o formato da área.';
      if (!X.directionVector(options.direction)) return 'Escolha a direção.';
      if (!skill.damage_type) return 'Tipo de dano do ancestral não definido.';
      return null;
    }
    return null;
  }

  function runSkill(ctx, intent) {
    const state = ctx.state;
    const p = state.participants[intent.pid];
    const skill = X.activeSkill(p, intent.skillId);
    const options = intent.options || {};
    const targets = (intent.targets || []).slice();
    if (skill.kind === 'nimbus' && options.restore) {
      const restore = skill.grants_resource.restore_with;
      X.spendResource(p, restore.key, restore.cost);
      p.resources[costKey(skill)].current += 1;
      X.log(ctx, 'skill', intent.pid, `${p.name} gasta um espaço de 5º círculo e restaura ${skill.name}.`, { skillId: skill.id });
      return;
    }
    // Custo de acao.
    if (skill.action_type === 'bonus_action') X.spendBonus(ctx, intent.pid);
    else if (skill.action_type === 'magic_action') X.spendAction(ctx, intent.pid, 'magic');
    else if (skill.action_type === 'action') X.spendAction(ctx, intent.pid, 'basic');
    else if (skill.action_type === 'attack_replacement') X.spendAttack(ctx, intent.pid);
    else if (skill.kind === 'weapon_imbue' && p.turn.attacks_remaining === 0) {
      X.spendAction(ctx, intent.pid, 'attack'); // faz parte da acao Atacar (p. 56)
      p.turn.attacks_remaining = attacksPerAction(p);
      p.turn.attack_action_taken = true;
    }
    if (costKey(skill) && skill.kind !== 'healing_pool') X.spendResource(p, costKey(skill), 1);
    const say = (text, extra) => X.log(ctx, 'skill', intent.pid, text, { skillId: skill.id, ...(extra || {}) });

    if (skill.kind === 'heal') {
      const e = effectOf(skill, 'heal');
      say(`${p.name} usa ${skill.name}.`);
      const roll = X.roll(ctx, intent.pid, skill.name, e.bonus ? `${e.dice} + ${e.bonus}` : e.dice, { vars: X.vars(state, intent.pid) });
      X.heal(ctx, intent.pid, roll.total, `${skill.name}: ${X.diceText(roll)}`);
      const move = X.sheetEffects(p, 'move_after').find((x) => x.trigger === skill.id);
      if (move) X.push(ctx, { kind: 'move_after', pid: intent.pid, fraction: move.fraction, reason: move.origin_name || 'Mudança Tática' });
    } else if (skill.kind === 'extra_action') {
      p.turn.extra_actions += 1;
      p.turn.extra_action_used = true;
      say(`${p.name} usa ${skill.name} e ganha uma ação adicional (exceto Magia).`);
    } else if (skill.kind === 'healing_pool') {
      const info = poolInfo(state, intent, skill, targets[0]);
      const cure = options.cure || [];
      const amount = options.amount || 0;
      const cureCost = cure.reduce((acc, id) => acc + info.present.find((c) => c.condition === id).cost, 0);
      X.spendResource(p, info.resource, amount + cureCost);
      say(`${p.name} usa ${skill.name} em ${X.name(state, targets[0])} (${amount + cureCost} PV da reserva).`, { targets });
      for (const id of cure) X.removeCondition(ctx, targets[0], id, skill.name);
      if (amount > 0) X.heal(ctx, targets[0], amount, skill.name);
    } else if (skill.kind === 'save_condition') {
      const e = effectOf(skill, 'save_condition');
      say(`${p.name} usa ${skill.name} contra ${X.list(targets.map((id) => X.name(state, id)))}.`, { targets });
      X.push(ctx, {
        kind: 'abjure', pid: intent.pid, targets, name: skill.name, ability: skill.save.ability,
        dc: p.sheet.spellcasting ? p.sheet.spellcasting.save_dc : X.saveDC(state, intent.pid, skill.save),
        condition: e.condition, rounds: e.duration_rounds, endsOnDamage: e.ends_on_damage, oneOf: e.one_of_move_action_bonus,
      });
    } else if (skill.kind === 'weapon_imbue') {
      const e = effectOf(skill, 'weapon_imbue');
      const attack = X.findAttack(p, options.attackId);
      let bonus = rules().evalFormula(e.attack_bonus, X.vars(state, intent.pid));
      if (e.min !== undefined) bonus = Math.max(bonus, e.min);
      p.wielded = attack.id;
      X.addEffect(ctx, intent.pid, {
        key: skill.id, name: skill.name, source_pid: intent.pid,
        data: { attack_id: attack.id, attack_bonus: bonus, damage_type_option: e.damage_type_option, endable: true },
        expires: X.lasting(intent.pid, e.duration_rounds),
      });
      say(`${p.name} imbui ${attack.name} com ${skill.name}: +${bonus} para atacar; o dano pode ser ${X.damageName(e.damage_type_option)}.`);
    } else if (skill.kind === 'nimbus') {
      const e = effectOf(skill, 'nimbus');
      X.addEffect(ctx, intent.pid, {
        key: skill.id, name: skill.name, source_pid: intent.pid,
        data: {
          damage: e.damage, damage_type: e.damage_type, save_advantage_vs: e.advantage_vs.slice(), endable: true,
        },
        expires: X.lasting(intent.pid, e.duration_rounds),
      });
      say(`${p.name} ativa ${skill.name}.`);
    } else if (skill.kind === 'area_damage') {
      const area = skill.area.find((a) => a.shape === options.shape);
      const cells = combat.grid.areaCells(state, intent.pid, area, options.direction);
      const hit = state.order.filter((id) => {
        const t = state.participants[id];
        return id !== intent.pid && X.present(t) && cells.some((c) => c.x === t.x && c.y === t.y);
      });
      say(`${p.name} usa ${skill.name} (${area.shape === 'cone' ? 'cone' : 'linha'} de ${area.size} pés)${hit.length ? ` contra ${X.list(hit.map((id) => X.name(state, id)))}` : ', sem atingir ninguém'}.`,
        { cells, targets: hit });
      X.push(ctx, {
        kind: 'breath', pid: intent.pid, name: skill.name, cells, targets: hit,
        ability: skill.save.ability, dc: X.saveDC(state, intent.pid, skill.save), onSuccess: skill.save.on_success,
        dice: skill.damage_dice, type: skill.damage_type,
      });
    } else if (skill.kind === 'dash') {
      p.turn.dashes += 1;
      say(`${p.name} usa ${skill.name}: Disparada como Ação Bônus.`);
      for (const e of skill.effects.filter((x) => x.type === 'temp_hp')) {
        X.gainTempHp(ctx, intent.pid, rules().evalFormula(e.value, X.vars(state, intent.pid)), skill.name);
      }
    }
  }

  I.use_skill = {
    check: (state, intent) => skillBase(state, intent)
      || ((intent.options || {}).restore ? null : skillDetail(state, intent)),
    base: skillBase,
    target: skillTarget,
    run: runSkill,
  };

  // ---------------------------------------------------------------- itens

  function itemInfo(state, intent) {
    const p = state.participants[intent.pid];
    const entry = X.invById(p, intent.inventoryId);
    const item = entry ? X.row('items', entry.item_id) : null;
    let kind = null;
    if (item) {
      if (item.item_type === 'shield') kind = 'shield';
      else if (item.automation !== 'reference' && item.consumable
        && (item.effects || []).some((e) => e.type === 'heal' || e.type === 'resistance')) kind = 'potion';
    }
    return { p, entry, item, kind };
  }

  function itemBase(state, intent) {
    const turn = turnReason(state, intent.pid);
    if (turn) return turn;
    const { entry, item, kind } = itemInfo(state, intent);
    if (!entry || !item) return 'Item não encontrado.';
    if (entry.quantity <= 0) return `Não há mais ${item.name}.`;
    if (item.item_type === 'armor') return 'A armadura não pode ser trocada em combate.';
    if (!kind) return 'Este item não tem uso em combate.';
    if (kind === 'potion') return bonusReason(state, intent.pid);
    const p = state.participants[intent.pid];
    if (!entry.equipped) {
      if (X.shieldEntry(p)) return 'Já há um escudo empunhado.';
      if (X.freeHands(state, intent.pid) < 1) return 'É preciso ter uma mão livre.';
    }
    return actionReason(state, intent.pid, 'basic');
  }

  function itemTarget(state, intent, targetId) {
    const { kind } = itemInfo(state, intent);
    if (kind !== 'potion') return targetId === intent.pid ? null : 'Só pode ser usado em você.';
    const base = basicTarget(state, targetId);
    if (base) return base;
    if (!X.sameTeam(state, intent.pid, targetId)) return 'Só aliados.';
    const { item } = itemInfo(state, intent);
    return rangeReason(state, intent.pid, targetId, item.range || rules().constants.MELEE_REACH);
  }

  X.drinkPotion = (ctx, pid, entry, targetId) => {
    const state = ctx.state;
    const p = state.participants[pid];
    const item = X.row('items', entry.item_id);
    entry.quantity -= 1;
    const t = state.participants[targetId];
    X.log(ctx, 'use_item', pid, targetId === pid
      ? `${p.name} bebe ${item.name}.`
      : `${p.name} administra ${item.name} a ${t.name}.`, { itemId: item.id, targetId });
    for (const e of item.effects) {
      if (e.type === 'heal') {
        const roll = X.roll(ctx, pid, item.name, e.bonus ? `${e.dice} + ${e.bonus}` : e.dice);
        X.heal(ctx, targetId, roll.total, `${item.name}: ${X.diceText(roll)}`);
      } else if (e.type === 'resistance') {
        X.addEffect(ctx, targetId, {
          key: `potion_resistance:${e.damage_type}`, name: item.name, source_pid: pid,
          data: { resistance: e.damage_type }, expires: X.lasting(targetId, e.duration_rounds),
        });
        X.log(ctx, 'effect_added', targetId, `${t.name} ganha Resistência a dano ${X.damageName(e.damage_type)}.`);
      }
    }
  };

  I.use_item = {
    check: (state, intent) => itemBase(state, intent) || itemTarget(state, intent, intent.targetId || intent.pid),
    base: itemBase,
    target: itemTarget,
    run(ctx, intent) {
      const { p, entry, item, kind } = itemInfo(ctx.state, intent);
      if (kind === 'potion') {
        X.spendBonus(ctx, intent.pid);
        X.drinkPotion(ctx, intent.pid, entry, intent.targetId || intent.pid);
        return;
      }
      X.spendAction(ctx, intent.pid, 'basic');
      const bonus = X.shieldBonus(entry.item_id);
      entry.equipped = !entry.equipped;
      entry.slot = entry.equipped ? 'shield' : null;
      const trained = !p.shield_untrained;
      if (trained) p.shield_delta += entry.equipped ? bonus : -bonus;
      X.log(ctx, 'use_item', intent.pid,
        `${p.name} ${entry.equipped ? 'empunha' : 'guarda'} ${item.name}. CA: ${X.armorClass(ctx.state, intent.pid).value}.`);
    },
  };

  // ---------------------------------------------------------------- acoes basicas e movimento

  const simple = (kind, apply) => ({
    check: (state, intent) => turnReason(state, intent.pid) || actionReason(state, intent.pid, 'basic'),
    run(ctx, intent) {
      X.spendAction(ctx, intent.pid, kind);
      apply(ctx, intent.pid, ctx.state.participants[intent.pid]);
    },
  });

  I.dash = simple('basic', (ctx, pid, p) => {
    p.turn.dashes += 1;
    X.log(ctx, 'dash', pid, `${p.name} usa a ação Disparada.`);
  });
  I.disengage = simple('basic', (ctx, pid, p) => {
    p.turn.disengaged = true;
    X.log(ctx, 'disengage', pid, `${p.name} usa a ação Desengajar: não provoca Ataques de Oportunidade neste turno.`);
  });
  I.dodge = simple('basic', (ctx, pid, p) => {
    X.addEffect(ctx, pid, { key: 'dodge', name: 'Esquivando', source_pid: pid, data: {}, expires: X.untilNextTurnStart(pid) });
    X.log(ctx, 'dodge', pid, `${p.name} usa a ação Esquivar.`);
  });

  const moving = (state, pid) => turnReason(state, pid, { movement: true });

  I.move = {
    check(state, intent) {
      const turn = moving(state, intent.pid);
      if (turn) return turn;
      if (X.speed(state, intent.pid) <= 0) return 'Deslocamento 0.';
      const restriction = X.restriction(state, intent.pid, 'move');
      if (restriction) return restriction;
      if (!intent.to) return 'Escolha o destino.';
      if (!combat.grid.reachable(state, intent.pid).some((c) => c.x === intent.to.x && c.y === intent.to.y)) {
        return 'Destino fora do alcance de movimento ou inválido.';
      }
      return null;
    },
    run(ctx, intent) {
      const cell = combat.grid.reachable(ctx.state, intent.pid).find((c) => c.x === intent.to.x && c.y === intent.to.y);
      X.useRestricted(ctx.state, intent.pid, 'move');
      X.push(ctx, { kind: 'move', pid: intent.pid, path: cell.path });
    },
  };

  I.stand_up = {
    check(state, intent) {
      const turn = moving(state, intent.pid);
      if (turn) return turn;
      if (!X.has(state, intent.pid, 'prone')) return 'Não está Caído.';
      if (X.speed(state, intent.pid) <= 0) return 'Deslocamento 0: não é possível levantar.';
      if (X.movementLeft(state, intent.pid) < X.standCost(state, intent.pid)) return 'Movimento insuficiente para levantar.';
      return X.restriction(state, intent.pid, 'move');
    },
    run(ctx, intent) {
      X.useRestricted(ctx.state, intent.pid, 'move');
      X.standUp(ctx, intent.pid);
    },
  };

  I.drop_prone = {
    check(state, intent) {
      const turn = moving(state, intent.pid);
      if (turn) return turn;
      if (X.has(state, intent.pid, 'prone')) return 'Já está Caído.';
      if (X.speed(state, intent.pid) <= 0) return 'Deslocamento 0.';
      return null;
    },
    run(ctx, intent) { X.addCondition(ctx, intent.pid, 'prone', { source_pid: intent.pid }); },
  };

  const grapplersOf = (state, pid) => X.activeConditions(state, pid, 'grappled');

  I.escape_grapple = {
    check(state, intent) {
      const turn = turnReason(state, intent.pid);
      if (turn) return turn;
      const grapples = grapplersOf(state, intent.pid);
      if (!grapples.length) return 'Não está Agarrado.';
      if (intent.sourceId && !grapples.some((c) => c.source_pid === intent.sourceId)) return 'Agarrador inválido.';
      if (intent.skill && !['athletics', 'acrobatics'].includes(intent.skill)) return 'Use Atletismo ou Acrobacia.';
      return actionReason(state, intent.pid, 'basic');
    },
    run(ctx, intent) {
      const p = ctx.state.participants[intent.pid];
      const grapple = grapplersOf(ctx.state, intent.pid).find((c) => !intent.sourceId || c.source_pid === intent.sourceId);
      const skill = intent.skill
        || (p.sheet.checks.acrobatics.mod > p.sheet.checks.athletics.mod ? 'acrobatics' : 'athletics');
      X.spendAction(ctx, intent.pid, 'basic');
      X.log(ctx, 'escape', intent.pid, `${p.name} tenta escapar do agarrão.`);
      X.push(ctx, { kind: 'escape', pid: intent.pid, source: grapple.source_pid, skill, dc: grapple.data.dc });
    },
  };

  I.release_grapple = {
    check(state, intent) {
      const turn = turnReason(state, intent.pid);
      if (turn) return turn;
      if (!X.draggedBy(state, intent.pid).includes(intent.targetId)) return 'Você não está agarrando esse alvo.';
      return null;
    },
    run(ctx, intent) { X.releaseGrapple(ctx, intent.targetId, intent.pid, 'foi solto'); },
  };

  I.drop_concentration = {
    check(state, intent) {
      const turn = turnReason(state, intent.pid);
      if (turn) return turn;
      return state.participants[intent.pid].concentration ? null : 'Não há Concentração ativa.';
    },
    run(ctx, intent) { X.endConcentration(ctx, intent.pid, 'encerrada voluntariamente'); },
  };

  // Efeitos de duracao que o criador pode encerrar sem acao (p. 106).
  X.endableEffects = (state, pid) => {
    const out = [];
    for (const target of Object.values(state.participants)) {
      for (const e of target.effects) {
        if (e.source_pid === pid && e.data && e.data.endable) out.push({ effect: e, targetId: target.id });
      }
    }
    return out;
  };

  I.end_effect = {
    check(state, intent) {
      const turn = turnReason(state, intent.pid);
      if (turn) return turn;
      return X.endableEffects(state, intent.pid).some((x) => x.effect.id === intent.effectId)
        ? null : 'Efeito não encontrado.';
    },
    run(ctx, intent) {
      const found = X.endableEffects(ctx.state, intent.pid).find((x) => x.effect.id === intent.effectId);
      X.removeEffect(ctx, found.targetId, found.effect.id, 'encerrado voluntariamente');
    },
  };

  function stabilizeBase(state, intent) {
    return turnReason(state, intent.pid) || actionReason(state, intent.pid, 'basic');
  }
  function stabilizeTarget(state, intent, targetId) {
    const base = basicTarget(state, targetId);
    if (base) return base;
    if (targetId === intent.pid) return 'Não é possível estabilizar a si mesmo.';
    if (!X.sameTeam(state, intent.pid, targetId)) return 'Só aliados.';
    const t = state.participants[targetId];
    if (t.status !== 'unconscious') return t.status === 'stable' ? 'Já está Estável.' : 'Não está Inconsciente.';
    return rangeReason(state, intent.pid, targetId, rules().constants.ADJACENT_FEET);
  }
  I.stabilize = {
    check: (state, intent) => stabilizeBase(state, intent) || stabilizeTarget(state, intent, intent.targetId),
    base: stabilizeBase,
    target: stabilizeTarget,
    run(ctx, intent) {
      X.spendAction(ctx, intent.pid, 'basic');
      X.log(ctx, 'help', intent.pid,
        `${X.name(ctx.state, intent.pid)} presta primeiros socorros a ${X.name(ctx.state, intent.targetId)}.`);
      X.push(ctx, { kind: 'help', pid: intent.pid, target: intent.targetId });
    },
  };

  I.end_turn = {
    check: (state, intent) => turnReason(state, intent.pid, { free: true }),
    run(ctx, intent) {
      X.log(ctx, 'end_turn', intent.pid, `${X.name(ctx.state, intent.pid)} encerra o turno.`);
      X.push(ctx, { kind: 'turn_end', pid: intent.pid });
    },
  };

  I.resolve = {
    check(state, intent) {
      if (state.status !== 'active') return 'O combate já terminou.';
      const pending = state.pending;
      if (!pending) return 'Não há decisão pendente.';
      if (intent.decisionId !== pending.id) return 'Decisão desatualizada.';
      if (intent.pid !== pending.pid) return 'A decisão pertence a outro participante.';
      if (pending.type === 'move_after' && intent.choice === 'move') {
        return X.decisionCell(intent.choice, intent.data, pending.context.cells) ? null : 'Destino inválido.';
      }
      return pending.options.some((o) => o.id === intent.choice) ? null : 'Opção inválida.';
    },
    run(ctx, intent) {
      const frame = ctx.state.stack[ctx.state.stack.length - 1];
      frame.answer = { choice: intent.choice, data: intent.data || {} };
      ctx.state.pending = null;
    },
  };

  X.check = (state, intent) => {
    if (!intent || typeof intent !== 'object') return 'Intenção inválida.';
    const spec = I[intent.type];
    if (!spec || !Object.prototype.hasOwnProperty.call(I, intent.type)) return 'Tipo de intenção desconhecido.';
    if (intent.type !== 'resolve' && !exists(state, intent.pid)) return 'Participante desconhecido.';
    if (state.pending && intent.type !== 'resolve') return 'Há uma decisão pendente.';
    return spec.check(state, intent);
  };

  Object.assign(X, {
    turnReason, actionReason, bonusReason, attackReason, lightExtra, unarmedAttack,
    spellRange, paymentOf, itemInfo, grapplersOf,
  });
})(globalThis.RPG = globalThis.RPG || {});
