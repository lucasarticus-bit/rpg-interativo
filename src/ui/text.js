(function (RPG) {
  'use strict';

  // Traducao dos codigos dos dados para texto. So descreve; nao calcula regra.
  const ACTION = Object.freeze({
    action: 'Ação', magic_action: 'Ação de Magia', bonus_action: 'Ação Bônus', reaction: 'Reação',
    no_action: 'Sem ação', passive: 'Passiva', attack_replacement: 'Substitui um ataque', triggered: 'Gatilho',
    long: 'Tempo longo',
  });
  const TRIGGER = Object.freeze({
    ability_check_failed: 'Ao falhar em um teste de atributo',
    second_wind: 'Ao usar Retomar o Fôlego',
    save_failed: 'Ao falhar em uma resistência',
    attack_action: 'Ao usar a ação Atacar',
    divine_smite: 'Ao usar Destruição Divina',
    reduced_to_0_hp: 'Ao ser reduzido a 0 PV',
    hit_by_melee_attack: 'Ao ser atingido por um ataque corpo a corpo',
    melee_hit: 'Logo após acertar um ataque corpo a corpo',
    critical_hit: 'Ao obter um acerto crítico',
  });
  const ITEM_TYPE = Object.freeze({
    weapon: 'Arma', armor: 'Armadura', shield: 'Escudo', potion: 'Poção', ring: 'Anel',
    wondrous: 'Item maravilhoso', gear: 'Equipamento',
  });
  const RARITY = Object.freeze({
    mundane: { label: 'Mundano', tone: 'muted' },
    common: { label: 'Comum', tone: 'muted' },
    uncommon: { label: 'Incomum', tone: 'success' },
    rare: { label: 'Raro', tone: 'info' },
    very_rare: { label: 'Muito raro', tone: 'warn' },
    legendary: { label: 'Lendário', tone: 'warn' },
  });
  const SLOT = Object.freeze({
    main_hand: 'Mão principal', off_hand: 'Mão secundária', armor: 'Armadura', shield: 'Escudo',
    ring: 'Anel', cloak: 'Manto',
  });
  const SCHOOL = Object.freeze({
    abjuration: 'Abjuração', conjuration: 'Conjuração', divination: 'Adivinhação', enchantment: 'Encantamento',
    evocation: 'Evocação', illusion: 'Ilusão', necromancy: 'Necromancia', transmutation: 'Transmutação',
  });
  const SHAPE = Object.freeze({
    cone: 'Cone', line: 'Linha', emanation: 'Emanação', cube: 'Cubo', sphere: 'Esfera',
  });
  const ORIGIN = Object.freeze({
    class: 'Classe', subclass: 'Subclasse', race: 'Espécie', feat: 'Talento', monster: 'Monstro', feature: 'Habilidade',
  });
  const SIZE = Object.freeze({
    tiny: 'Minúsculo', small: 'Pequeno', medium: 'Médio', large: 'Grande', huge: 'Enorme', gargantuan: 'Imenso',
  });
  const CREATURE = Object.freeze({
    humanoid: 'Humanoide', aberration: 'Aberração', celestial: 'Celestial', elemental: 'Elemental', fey: 'Fada',
    fiend: 'Ínfero', undead: 'Morto-vivo', beast: 'Fera', construct: 'Construto', dragon: 'Dragão',
    giant: 'Gigante', monstrosity: 'Monstruosidade', ooze: 'Gosma', plant: 'Planta',
  });
  const CATEGORY = Object.freeze({
    origin: 'Origem', general: 'Geral', fighting_style: 'Estilo de Luta', epic_boon: 'Dádiva Épica',
  });
  const PROPERTY = Object.freeze({
    ammunition: 'Munição', finesse: 'Acuidade', heavy: 'Pesada', light: 'Leve', loading: 'Recarga',
    reach: 'Alcance', thrown: 'Arremesso', two_handed: 'Duas Mãos', versatile: 'Versátil',
  });
  const CHOICE = Object.freeze({
    fighting_style: 'um Estilo de Luta', subclass: 'uma subclasse', feat: 'um talento',
    epic_boon: 'uma Dádiva Épica', skill: 'perícias', origin_feat: 'um talento de Origem',
  });
  const TRAINING = Object.freeze({
    simple: 'Armas simples', martial: 'Armas marciais', light: 'Armaduras leves', medium: 'Armaduras médias',
    heavy: 'Armaduras pesadas', shield: 'Escudos', martial_light: 'Armas marciais leves',
    martial_finesse_or_light: 'Armas marciais leves ou com Acuidade',
  });

  const pick = (table, key) => (key === null || key === undefined ? '—' : table[key] || String(key));
  const catalogName = (db, table, id) => {
    const row = RPG.ui.format.find(db, table, id);
    return row ? row.name : String(id);
  };
  const abilityName = (id) => {
    const info = RPG.ui.format.ABILITIES.find((a) => a.key === id);
    return info ? info.label : String(id);
  };
  const damageType = (db, id) => (id === 'ancestry' ? 'tipo do ancestral' : catalogName(db, 'damage_types', id));
  const names = (db, table, ids) => (ids || []).map((id) => catalogName(db, table, id)).join(', ');

  const VARIABLES = Object.freeze({
    str_mod: 'mod. de Força', dex_mod: 'mod. de Destreza', con_mod: 'mod. de Constituição',
    int_mod: 'mod. de Inteligência', wis_mod: 'mod. de Sabedoria', cha_mod: 'mod. de Carisma',
    pb: 'bônus de proficiência', class_level: 'nível de classe', slot_level: 'círculo do espaço',
    spell_mod: 'mod. de conjuração', spell_dc: 'CD de magia', level: 'nível',
  });

  // "1d10 + class_level" -> "1d10 + nível de classe"
  const formula = (value) => String(value).replace(/[a-z]+(?:_[a-z]+)*/g, (word) => VARIABLES[word] || word);

  const plus = (value) => (typeof value === 'number' ? RPG.ui.format.signed(value) : `+${formula(value)}`);

  function effect(e, db) {
    const type = (id) => damageType(db, id);
    const conditions = (ids) => names(db, 'conditions', ids);
    const spell = (id) => catalogName(db, 'spells', id);
    const perSlot = e.per_slot_dice ? ` (+${e.per_slot_dice} por círculo acima)` : '';
    const rounds = e.duration_rounds ? ` por ${e.duration_rounds} rodadas` : '';
    switch (e.type) {
      case 'heal': return `Cura ${formula(e.dice)}${e.bonus ? ` + ${formula(e.bonus)}` : ''} PV${perSlot}`;
      case 'temp_hp': return `PV temporários: ${formula(e.value)}`;
      case 'temp_hp_each_turn': return `PV temporários a cada turno: ${formula(e.value)}`;
      case 'dash': return 'Concede a ação Disparada';
      case 'extra_action': return 'Concede uma ação extra (exceto Magia)';
      case 'add_die_to_check': return `Soma ${e.die} a um teste de atributo que falhou`;
      case 'move_after':
        return `Movimento extra sem provocar ataques de oportunidade (fração do Deslocamento: ${e.fraction})`;
      case 'advantage': {
        if (e.on === 'initiative') return 'Vantagem em iniciativa';
        if (e.on === 'death_save') return 'Vantagem em testes contra a morte';
        const skill = String(e.on).replace('check:', '');
        return `Vantagem em testes de ${catalogName(db, 'proficiencies', skill)}`;
      }
      case 'crit_range': return `Acerto crítico a partir de ${e.value} no d20`;
      case 'attacks_per_action': return `${e.value} ataques por ação Atacar`;
      case 'choice': return `Escolha de ${CHOICE[e.choice] || e.choice}${e.count > 1 ? ` (${e.count})` : ''}`;
      case 'weapon_mastery': return 'Usa a maestria das armas escolhidas';
      case 'reroll_save': return `Rerrola uma resistência com bônus ${plus(e.bonus)}`;
      case 'mastery_override': return `Pode trocar a maestria por: ${names(db, 'weapon_masteries', e.options)}`;
      case 'gain_inspiration':
        return `Inspiração Heroica ${e.timing === 'turn_start' ? 'no início do turno' : 'após Descanso Longo'}`;
      case 'advantage_after_miss': return 'Vantagem no próximo ataque após errar';
      case 'death_save_crit_range': return `Teste contra a morte conta como 20 a partir de ${e.value}`;
      case 'regen': return `Recupera ${formula(e.amount)} PV no início do turno quando ferido e consciente`;
      case 'healing_pool':
        return `Reserva de cura${(e.cure || []).map((c) => `; remove ${catalogName(db, 'conditions', c.condition)} por ${c.cost} pontos`).join('')}`;
      case 'extend_cure': return `Também remove: ${conditions(e.conditions)} (${e.cost} pontos cada)`;
      case 'grant_spell': return e.spell_id ? `Concede a magia ${spell(e.spell_id)}` : 'Concede magias escolhidas';
      case 'weapon_imbue': return `Arma sagrada: ataque ${plus(e.attack_bonus)} (mínimo ${e.min})${rounds}`;
      case 'save_condition':
        return `Alvos (${formula(e.targets)}) podem ficar na condição ${catalogName(db, 'conditions', e.condition)}${rounds}`;
      case 'aura':
        return `Aura${typeof e.radius === 'number' ? ` de ${e.radius} pés` : ''}: ${effect(e.effect, db)}`;
      case 'aura_radius': return `Aumenta o raio das auras para ${e.value} pés`;
      case 'aura_cover': return 'Concede meia cobertura a quem está na aura';
      case 'nimbus': return `Nimbo: ${formula(e.damage)} de dano ${type(e.damage_type)}${rounds}`;
      case 'extra_damage':
        return `Dano extra: ${e.dice} ${type(e.damage_type)}${perSlot}${e.vs ? ` (+${e.vs.dice} contra ${e.vs.creature_types.map((c) => pick(CREATURE, c)).join(', ')})` : ''}`;
      case 'ongoing_damage':
        return `Dano contínuo: ${e.dice} ${type(e.damage_type)} no início do turno${perSlot}`;
      case 'grant_advantage_against': return 'Ataques contra o alvo têm Vantagem';
      case 'attackers_disadvantage':
        return `Desvantagem nos ataques de: ${(e.creature_types || []).map((c) => pick(CREATURE, c)).join(', ')}`;
      case 'bonus_die': return `Soma ${e.die} em ataques e resistências`;
      case 'check_bonus_die': return `Soma ${e.die} em um teste de perícia`;
      case 'command': return 'Comando: o alvo obedece a uma ordem curta';
      case 'hp_max_increase': return `Aumenta os PV máximos em ${e.value} (+${e.per_slot} por círculo acima)`;
      case 'remove_condition': return `Remove uma condição: ${conditions(e.conditions)}`;
      case 'area_damage': return 'Dano em área';
      case 'save_damage': return `Dano se o alvo falhar na resistência${e.ignore_cover ? '; ignora cobertura' : ''}`;
      case 'survive_at_1': return `Permanece com ${e.hp || 1} PV em vez de cair`;
      case 'pack_tactics': return `Vantagem com um aliado a até ${e.range} pés do alvo`;
      case 'parry': return `Aparar: ${plus(e.ac_bonus)} na CA contra um ataque`;
      case 'ac_bonus':
        return `CA ${plus(e.value)}${e.condition === 'wearing_armor' ? ' usando armadura' : ''}${rounds}`;
      case 'save_bonus': return `Resistências ${plus(e.value)}${e.min !== undefined ? ` (mínimo +${e.min})` : ''}`;
      case 'attack_bonus':
        return `Ataque ${plus(e.value)}${e.filter === 'ranged_weapon' ? ' com armas à distância' : ''}`;
      case 'damage_die_min': return `Dados de dano abaixo de ${e.min} contam como ${e.min} em armas de duas mãos`;
      case 'offhand_ability_damage': return 'Soma o atributo ao dano da segunda arma';
      case 'savage_attacker': return 'Rola o dano da arma duas vezes e usa o melhor, uma vez por turno';
      case 'miss_to_hit': return 'Transforma um erro em acerto, uma vez por turno';
      case 'initiative_bonus': return `Iniciativa ${plus(e.value)}`;
      case 'resistance': return `Resistência a dano ${type(e.damage_type)}${rounds}`;
      case 'condition_immunity': return `Imunidade à condição ${catalogName(db, 'conditions', e.condition)}`;
      default: return `Efeito: ${e.type}`;
    }
  }

  const area = (list) => (list || [])
    .map((a) => `${pick(SHAPE, a.shape)} de ${a.size} pés${a.width ? ` (largura ${a.width})` : ''}`).join(' ou ');

  function save(value) {
    if (!value) return null;
    const dc = typeof value.dc === 'number' ? value.dc
      : value.dc === 'spell_dc' ? 'de magia' : formula(value.dc);
    const result = value.on_success === 'half' ? 'metade do dano no sucesso' : 'nada acontece no sucesso';
    return `${abilityName(value.ability)}, CD ${dc}; ${result}`;
  }

  function range(value) {
    if (value === 'touch') return 'Toque';
    if (value === 'self') return 'Pessoal';
    if (typeof value === 'number') return `${value} pés`;
    return '—';
  }

  function recharge(value) {
    if (!value) return '';
    const part = (amount, rest) => {
      if (amount === 'all') return `tudo no ${rest}`;
      return amount ? `${amount} no ${rest}` : null;
    };
    const parts = [part(value.short, 'Descanso Curto'), part(value.long, 'Descanso Longo')].filter(Boolean);
    return parts.length ? `Recupera ${parts.join('; ')}.` : 'Não recupera com descanso.';
  }

  // Busca sem acentos nem maiusculas.
  const searchKey = (value) => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  (RPG.ui = RPG.ui || {}).text = {
    action: (k) => pick(ACTION, k),
    trigger: (k) => (k ? pick(TRIGGER, k) : null),
    itemType: (k) => pick(ITEM_TYPE, k),
    ITEM_TYPE,
    rarity: (k) => RARITY[k] || { label: String(k), tone: 'muted' },
    slot: (k) => pick(SLOT, k),
    school: (k) => pick(SCHOOL, k),
    origin: (k) => pick(ORIGIN, k),
    size: (k) => pick(SIZE, k),
    creature: (k) => pick(CREATURE, k),
    category: (k) => pick(CATEGORY, k),
    property: (k) => pick(PROPERTY, k),
    training: (k) => pick(TRAINING, k),
    abilityName, damageType, catalogName, names, effect, formula, area, save, range, recharge, searchKey,
  };
})(globalThis.RPG = globalThis.RPG || {});
