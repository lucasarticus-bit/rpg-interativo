(function (RPG) {
  'use strict';

  // Ficha completa: todos os numeros vem de character.derive; as rolagens, de character.checks.

  const MODES = [
    { id: 'normal', label: 'Normal' }, { id: 'advantage', label: 'Vantagem' }, { id: 'disadvantage', label: 'Desvantagem' },
  ];

  // Dados comuns de um teste, a partir dos controles da tela. null = entrada invalida.
  function testSpec(ctx, spec) {
    const raw = String(ctx.state.dc || '').trim();
    if (raw && !Number.isInteger(Number(raw))) {
      ctx.toast.error('A CD (ou CA do alvo) precisa ser um número inteiro.');
      return null;
    }
    return {
      ...spec,
      dc: raw ? Number(raw) : undefined,
      adv: ctx.state.mode === 'advantage',
      dis: ctx.state.mode === 'disadvantage',
    };
  }

  function rollTest(ctx, spec, extra) {
    const full = testSpec(ctx, spec);
    return full ? RPG.ui.rolls.check(ctx, ctx.characterId, full, extra) : undefined;
  }

  // Motivos que impedem rolar agora, perguntados ao proprio modulo.
  function rollLocks(ctx, sheet) {
    const { refusal } = RPG.ui.actions;
    const ask = (spec) => refusal((rng) => RPG.character.checks.roll(ctx.characterId, spec, ctx.db, { rng }));
    if (sheet.status === 'ok') return { check: null, saves: {} };
    const saves = {};
    for (const info of RPG.ui.format.ABILITIES) saves[info.key] = ask({ kind: 'save', ability: info.key });
    return { check: ask({ kind: 'check', ability: 'strength' }), saves };
  }

  function disadvantageTag(active, reasons) {
    if (!active) return null;
    return RPG.ui.components.badge('Desvantagem', 'danger', { title: (reasons || []).join(', ') || null });
  }

  function vitals(ctx, sheet, locks) {
    const { h } = RPG.ui.dom;
    const { section, hpBar, stat, button, breakdown, facts, badge } = RPG.ui.components;
    const { signed, known } = RPG.ui.format;
    const text = RPG.ui.text;
    const list = (ids, table) => (ids.length ? text.names(ctx.db, table, ids) : 'Nenhuma');
    const block = (label, value, parts, testid, hint, extra) => h('div', { class: 'vital' },
      stat(label, value, { testid, hint }), breakdown(parts), extra || null);
    const downed = sheet.status === 'unconscious' || sheet.status === 'stable';
    return section('Defesa e movimento', 'sheet-vitals',
      hpBar({ ...sheet.hp, label: `Pontos de vida de ${sheet.name}`, testid: 'sheet-hp' }),
      downed ? h('p', { testid: 'sheet-death-saves' },
        `Testes contra a morte: ${sheet.death_saves.successes} sucesso(s), ${sheet.death_saves.failures} falha(s).`) : null,
      h('div', { class: 'vitals' },
        block('CA', sheet.ac.value, sheet.ac.breakdown, 'sheet-ac', 'Classe de Armadura'),
        block('Iniciativa', signed(sheet.initiative.mod), sheet.initiative.breakdown, 'sheet-initiative',
          sheet.initiative.advantage ? 'com vantagem' : null,
          h('div', { class: 'card-actions' },
            disadvantageTag(sheet.initiative.disadvantage),
            button({
              label: 'Rolar iniciativa', testid: 'roll-initiative', lockedBy: locks.check ? 'roll-lock' : null,
              onClick: () => rollTest(ctx, { kind: 'initiative' }),
            }))),
        block('Deslocamento', `${sheet.speed.value} pés`, sheet.speed.breakdown, 'sheet-speed',
          `${sheet.speed.squares} quadrados`),
        block('Proficiência', signed(sheet.proficiency_bonus), null, 'sheet-pb', 'bônus'),
        block('Percepção passiva', sheet.passive_perception, null, 'sheet-passive'),
        sheet.hit_dice ? block('Dados de Vida', `${sheet.hit_dice.current}/${sheet.hit_dice.max}`, null,
          'sheet-hit-dice', `d${sheet.hit_dice.die}`) : null,
        sheet.is_npc
          ? block('ND', known(sheet.cr), null, 'sheet-cr', `${known(sheet.xp)} XP`)
          : block('XP', sheet.experience, null, 'sheet-xp',
            sheet.next_level_xp === null ? 'nível máximo' : `próximo nível: ${sheet.next_level_xp}`),
        block('Ataques por ação', sheet.attacks_per_action, null, 'sheet-attacks-per-action'),
        block('Crítico', sheet.crit_range < 20 ? `${sheet.crit_range}–20` : '20', null, 'sheet-crit', 'no d20 de ataque')),
      facts([
        ['Resistências a dano', sheet.resistances.length ? text.names(ctx.db, 'damage_types', sheet.resistances) : 'Nenhuma'],
        ['Imunidades', list(sheet.immunities, 'damage_types')],
        ['Vulnerabilidades', list(sheet.vulnerabilities, 'damage_types')],
        ['Imunidade a condições', list(sheet.condition_immunities, 'conditions')],
        ['Espécie', sheet.race ? `${sheet.race.name}${sheet.race.ancestry ? ` (ancestral ${sheet.race.ancestry.name.toLowerCase()})` : ''}` : null],
        ['Tipo e tamanho', `${text.creature(sheet.creature_type)}, ${text.size(sheet.size).toLowerCase()}`],
        ['Visão no Escuro', sheet.darkvision ? `${sheet.darkvision} pés` : 'Não'],
        ['Inspiração', sheet.resources.some((r) => r.key === 'heroic_inspiration' && r.current > 0)
          ? badge('Inspiração Heroica disponível', 'success') : 'Não'],
      ], 'sheet-defenses'));
  }

  function rollOptions(ctx, locks) {
    const { h } = RPG.ui.dom;
    const { section, segmented } = RPG.ui.components;
    return section('Opções de teste', 'sheet-roll-options',
      h('p', { class: 'muted' }, 'Valem para os testes, resistências, perícias e ataques desta ficha.'),
      h('div', { class: 'toolbar' },
        h('div', { class: 'field' },
          h('label', { for: 'sheet-dc' }, 'CD ou CA do alvo (opcional)'),
          h('input', {
            id: 'sheet-dc', testid: 'sheet-dc', type: 'number', inputmode: 'numeric', step: 1,
            value: ctx.state.dc || '', onInput: (event) => { ctx.state.dc = event.target.value; },
          })),
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Modo do d20'),
          segmented({
            label: 'Modo do d20', testid: 'sheet-mode', value: ctx.state.mode || 'normal', options: MODES,
            onChange: (mode) => { ctx.state.mode = mode; ctx.refresh(); },
          }))),
      locks.check ? h('p', { class: 'notice tone-warn', id: 'roll-lock', testid: 'roll-lock' }, locks.check) : null);
  }

  function abilities(ctx, sheet, locks) {
    const { h } = RPG.ui.dom;
    const { section, button, breakdown } = RPG.ui.components;
    const { signed, ABILITIES } = RPG.ui.format;
    return section('Atributos e resistências', 'sheet-abilities',
      h('div', { class: 'ability-grid' }, ABILITIES.map((info) => {
        const a = sheet.abilities[info.key];
        const saveLock = locks.saves[info.key];
        const lockId = saveLock ? `save-lock-${info.key}` : null;
        return h('article', { class: ['ability-card', a.save_proficient && 'is-proficient'], testid: `ability-${info.key}` },
          h('h3', null, info.label, h('span', { class: 'name-en', lang: 'en' }, info.name_en)),
          h('div', { class: 'ability-numbers' },
            h('div', null, h('strong', { testid: `ability-mod-${info.key}` }, signed(a.mod)),
              h('small', { class: 'muted' }, `valor ${a.score}`)),
            h('div', null, h('strong', { testid: `ability-save-${info.key}` }, signed(a.save)),
              h('small', { class: 'muted' }, a.save_proficient ? 'resistência (proficiente)' : 'resistência'))),
          breakdown(a.save_breakdown),
          disadvantageTag(a.save_disadvantage, ['Armadura sem treinamento']),
          h('div', { class: 'card-actions' },
            button({
              label: 'Teste', testid: `roll-check-${info.key}`, ariaLabel: `Teste de ${info.label}`,
              lockedBy: locks.check ? 'roll-lock' : null,
              onClick: () => rollTest(ctx, { kind: 'check', ability: info.key }),
            }),
            button({
              label: 'Resistência', testid: `roll-save-${info.key}`, ariaLabel: `Resistência de ${info.label}`,
              lockedBy: lockId,
              onClick: () => rollTest(ctx, { kind: 'save', ability: info.key }),
            })),
          saveLock ? h('small', { class: 'reason', id: lockId }, saveLock) : null);
      })));
  }

  function skills(ctx, sheet, locks) {
    const { h } = RPG.ui.dom;
    const { section, button, badge } = RPG.ui.components;
    const { signed, ABILITIES } = RPG.ui.format;
    const rows = Object.entries(sheet.checks).sort((a, b) => a[1].name.localeCompare(b[1].name, 'pt-BR'));
    return section('Perícias', 'sheet-skills',
      h('p', { class: 'muted' }, '● marca proficiência.'),
      h('ul', { class: 'skill-list' }, rows.map(([id, check]) => {
        const ability = ABILITIES.find((a) => a.key === check.ability);
        return h('li', { testid: `skill-${id}` },
          h('span', { class: ['dot', check.proficient && 'is-full'], 'aria-hidden': 'true' }),
          h('span', { class: 'skill-name' }, check.name,
            h('small', { class: 'muted' },
              `${ability ? ability.short : check.ability}${check.proficient ? ' · proficiente' : ''}`)),
          check.advantage ? badge('Vantagem', 'success') : null,
          disadvantageTag(check.disadvantage, check.disadvantage_reasons),
          h('strong', { class: 'skill-mod', testid: `skill-mod-${id}` }, signed(check.mod)),
          button({
            label: 'Rolar', testid: `roll-skill-${id}`, ariaLabel: `Rolar ${check.name}`,
            lockedBy: locks.check ? 'roll-lock' : null,
            onClick: () => rollTest(ctx, { kind: 'check', skill: id }),
          }));
      })));
  }

  function attackCard(ctx, sheet, attack, locks) {
    const { h } = RPG.ui.dom;
    const { card, button, badge, facts, breakdown, option } = RPG.ui.components;
    const text = RPG.ui.text;
    const { signed } = RPG.ui.format;
    const key = `versatile:${attack.id}`;
    const versatile = Boolean(ctx.state[key]) && attack.versatile_available;
    const spec = () => ({ attackId: attack.id, versatile: Boolean(ctx.state[key]) && attack.versatile_available });
    const reach = attack.kind === 'ranged' ? null : `${attack.reach} pés`;
    const range = attack.range ? `${attack.range.normal}/${attack.range.long} pés` : null;
    return card({
      testid: `attack-${attack.id}`,
      title: attack.name,
      badges: [
        attack.equipped ? badge('Equipada', 'success') : null,
        attack.disadvantage ? disadvantageTag(true, attack.disadvantage_reasons) : null,
        attack.proficient ? null : badge('Sem proficiência', 'warn'),
      ].filter(Boolean),
      body: [
        facts([
          ['Ataque', h('strong', { testid: `attack-bonus-${attack.id}` }, signed(attack.attack_bonus))],
          ['Dano', h('strong', { testid: `attack-damage-${attack.id}` },
            RPG.ui.actions.damageText(ctx.db, attack, versatile ? attack.versatile_dice : null))],
          ['Alcance corpo a corpo', reach],
          [attack.thrown ? 'Arremesso' : 'Distância', range],
          ['Propriedades', attack.properties.map((p) => text.property(p)).join(', ')],
          ['Maestria', attack.mastery ? text.catalogName(ctx.db, 'weapon_masteries', attack.mastery) : null],
          ['Quantidade', attack.quantity],
          ['Munição', attack.ammunition
            ? `${attack.ammunition.quantity} × ${text.catalogName(ctx.db, 'items', attack.ammunition.item_id)}` : null],
          ['Desvantagem', attack.disadvantage_reasons.join(', ')],
        ]),
        breakdown(attack.breakdown),
        attack.versatile_dice ? option({
          testid: `attack-versatile-${attack.id}`,
          label: `Usar com duas mãos (${attack.versatile_dice})`,
          checked: versatile,
          disabledReason: attack.versatile_available ? null : 'A outra mão está ocupada (escudo ou segunda arma).',
          onChange: (value) => { ctx.state[key] = value; ctx.refresh(); },
        }) : null,
      ],
      actions: [
        button({
          label: 'Atacar', testid: `roll-attack-${attack.id}`, variant: 'primary',
          ariaLabel: `Rolar ataque com ${attack.name}`, lockedBy: locks.check ? 'roll-lock' : null,
          onClick: () => rollTest(ctx, { kind: 'attack', attackId: attack.id }, { damage: spec() }),
        }),
        button({
          label: 'Dano', testid: `roll-damage-${attack.id}`, ariaLabel: `Rolar dano de ${attack.name}`,
          onClick: () => RPG.ui.rolls.damage(ctx, ctx.characterId, spec()),
        }),
        button({
          label: 'Dano crítico', testid: `roll-crit-${attack.id}`, ariaLabel: `Rolar dano crítico de ${attack.name}`,
          onClick: () => RPG.ui.rolls.damage(ctx, ctx.characterId, { ...spec(), crit: true }),
        }),
      ],
    });
  }

  function restActions(ctx, sheet, lock) {
    const { h } = RPG.ui.dom;
    const { section, button, resourceList, facts } = RPG.ui.components;
    const { actions } = RPG.ui;
    const rng = () => ctx.rng();
    const down = sheet.status !== 'ok' || sheet.hp.current < 1;
    const why = (kind) => (down
      ? actions.refusal((dry) => RPG.character.progression.rest(ctx.characterId, kind, ctx.db, { rng: dry })) : null);
    const available = sheet.hit_dice ? sheet.hit_dice.current : 0;
    const chosen = Math.min(Number(ctx.state.hitDice) || 0, available);
    const run = (call, success) => actions.perform(ctx, call, {
      success, reason: 'rest', before: (result) => { ctx.state.restLog = result.log; },
    });
    const recoverReason = actions.refusal((dry) => RPG.character.progression.recover(ctx.characterId, ctx.db, { rng: dry }));
    return section('Recursos e descanso', 'sheet-rest',
      resourceList(sheet.resources, { testid: 'sheet-resources' }),
      sheet.resources.length ? facts(sheet.resources.map((r) => [r.name, RPG.ui.text.recharge(r.recharge)])) : null,
      sheet.hit_dice ? h('div', { class: 'field field-narrow' },
        h('label', { for: 'rest-hit-dice' }, `Dados de Vida a gastar no Descanso Curto (d${sheet.hit_dice.die})`),
        h('select', {
          id: 'rest-hit-dice', testid: 'rest-hit-dice', value: String(chosen),
          onChange: (event) => { ctx.state.hitDice = Number(event.target.value); },
        }, Array.from({ length: available + 1 }, (_, i) => h('option', { value: String(i) }, String(i))))) : null,
      h('div', { class: 'card-actions' },
        button({
          label: 'Descanso Curto', testid: 'rest-short', lockedBy: lock ? 'combat-lock' : null,
          disabledReason: lock ? null : why('short'),
          onClick: () => run((db) => RPG.character.progression.rest(ctx.characterId, 'short', db,
            { rng: rng(), hitDice: Math.min(Number(ctx.state.hitDice) || 0, available) }), 'Descanso Curto concluído.'),
        }),
        button({
          label: 'Descanso Longo', testid: 'rest-long', variant: 'primary', lockedBy: lock ? 'combat-lock' : null,
          disabledReason: lock ? null : why('long'),
          onClick: () => run((db) => RPG.character.progression.rest(ctx.characterId, 'long', db, { rng: rng() }),
            'Descanso Longo concluído.'),
        }),
        button({
          label: 'Aguardar recuperação', testid: 'rest-recover', lockedBy: lock ? 'combat-lock' : null,
          disabledReason: lock ? null : recoverReason,
          onClick: () => run((db) => RPG.character.progression.recover(ctx.characterId, db, { rng: rng() }),
            'Personagem recuperado.'),
        })),
      ctx.state.restLog ? h('ul', { class: 'log', testid: 'rest-log', role: 'status' },
        ctx.state.restLog.map((line) => h('li', null, line))) : null);
  }

  function featList(ctx, sheet) {
    const { h } = RPG.ui.dom;
    const { section, card, badge, automationBadge } = RPG.ui.components;
    const text = RPG.ui.text;
    const { signed } = RPG.ui.format;
    const describe = (options) => {
      const o = options || {};
      return [
        o.abilities ? Object.entries(o.abilities).map(([id, v]) => `${text.abilityName(id)} ${signed(v)}`).join(', ') : null,
        o.skills ? `Proficiências: ${text.names(ctx.db, 'proficiencies', [].concat(o.skills))}` : null,
        o.spell_list ? `Lista: ${text.catalogName(ctx.db, 'classes', [].concat(o.spell_list)[0])}` : null,
        o.spellcasting_ability ? `Conjuração por ${text.abilityName([].concat(o.spellcasting_ability)[0])}` : null,
        o.cantrips ? `Truques: ${text.names(ctx.db, 'spells', [].concat(o.cantrips))}` : null,
        o.spell_id ? `Magia: ${text.names(ctx.db, 'spells', [].concat(o.spell_id))}` : null,
      ].filter(Boolean).join(' · ');
    };
    return section('Talentos', 'sheet-feats',
      sheet.feats.length ? h('div', { class: 'grid' }, sheet.feats.map((feat) => card({
        testid: `feat-${feat.feat_id}`, title: feat.name, nameEn: feat.name_en,
        badges: [badge(text.category(feat.category), 'info'), automationBadge(feat.automation)],
        body: [h('p', null, feat.description),
          describe(feat.options) ? h('p', { class: 'muted' }, describe(feat.options)) : null,
          feat.automation_note ? h('p', { class: 'reason' }, feat.automation_note) : null],
      }))) : h('p', { class: 'muted' }, 'Nenhum talento.'));
  }

  function others(ctx, sheet) {
    const { h } = RPG.ui.dom;
    const { section, facts, linkButton } = RPG.ui.components;
    const text = RPG.ui.text;
    const { signed } = RPG.ui.format;
    const klass = sheet.class ? RPG.ui.format.find(ctx.db, 'classes', sheet.class.id) : null;
    const owned = (ctx.db.character_proficiencies || []).filter((p) => p.character_id === ctx.characterId);
    const tools = owned.map((p) => RPG.ui.format.find(ctx.db, 'proficiencies', p.proficiency_id))
      .filter((p) => p && p.type === 'tool').map((p) => p.name);
    const equipped = sheet.inventory.filter((i) => i.equipped);
    const unlocked = sheet.skills.filter((s) => s.unlocked);
    const casting = sheet.spellcasting;
    return [
      sheet.spells.length || casting ? section('Magias', 'sheet-spells',
        casting ? facts([
          ['Atributo de conjuração', text.abilityName(casting.ability)],
          ['CD de magia', casting.save_dc],
          ['Ataque de magia', signed(casting.attack_bonus)],
          ['Espaços', sheet.slots.map((s) => `${s.level}º: ${s.current}/${s.max}`).join(' · ')],
        ]) : null,
        h('p', null, sheet.spells.map((s) => s.name).join(', ') || 'Nenhuma magia preparada.'),
        h('div', { class: 'card-actions' }, linkButton({
          label: 'Abrir Magias', testid: 'sheet-open-spells', href: ctx.href('magias', ctx.characterId),
        }))) : null,
      section('Habilidades', 'sheet-features',
        unlocked.length ? h('ul', { class: 'chips' }, unlocked.map((s) => h('li', null, s.name,
          s.damage_preview ? h('small', { class: 'muted' }, s.damage_preview) : null)))
          : h('p', { class: 'muted' }, 'Nenhuma habilidade disponível.'),
        h('div', { class: 'card-actions' }, linkButton({
          label: 'Abrir Habilidades', testid: 'sheet-open-features', href: ctx.href('habilidades', ctx.characterId),
        }))),
      section('Proficiências', 'sheet-proficiencies', facts([
        ['Armas', klass ? klass.weapon_proficiencies.map((p) => text.training(p)).join(', ') : 'Conforme a ficha do monstro'],
        ['Armaduras', klass ? klass.armor_training.map((p) => text.training(p)).join(', ') || 'Nenhuma' : 'Conforme a ficha do monstro'],
        ['Ferramentas', tools.join(', ') || 'Nenhuma'],
        ['Maestria em Armas', sheet.weapon_masteries.length
          ? text.names(ctx.db, 'items', sheet.weapon_masteries) : 'Nenhuma'],
      ])),
      section('Inventário', 'sheet-inventory',
        equipped.length ? h('ul', { class: 'log' }, equipped.map((i) => h('li', null,
          h('strong', null, i.name), ` — ${text.slot(i.slot)}. ${i.summary}`)))
          : h('p', { class: 'muted' }, 'Nada equipado.'),
        h('p', { class: 'muted' },
          `${sheet.inventory.length} tipo(s) de item · carga ${sheet.carried_weight} de ${sheet.carrying_capacity} lb`),
        h('div', { class: 'card-actions' }, linkButton({
          label: 'Abrir Inventário', testid: 'sheet-open-inventory', href: ctx.href('inventario', ctx.characterId),
        }))),
    ];
  }

  function render(ctx) {
    const { h } = RPG.ui.dom;
    return RPG.ui.components.characterPage(ctx, {
      title: 'Ficha', nameEn: 'Character Sheet', description: 'Ficha completa, com testes e descansos.',
    }, (sheet, lock) => {
      const locks = rollLocks(ctx, sheet);
      const { section } = RPG.ui.components;
      return [
        sheet.warnings.length ? h('ul', { class: 'stack', testid: 'sheet-warnings' },
          sheet.warnings.map((w) => h('li', { class: 'notice tone-warn' }, w))) : null,
        vitals(ctx, sheet, locks),
        rollOptions(ctx, locks),
        abilities(ctx, sheet, locks),
        section('Ataques', 'sheet-attacks', h('div', { class: 'grid' },
          sheet.attacks.map((attack) => attackCard(ctx, sheet, attack, locks)))),
        skills(ctx, sheet, locks),
        restActions(ctx, sheet, lock),
        featList(ctx, sheet),
        ...others(ctx, sheet),
      ];
    });
  }

  const ui = (RPG.ui = RPG.ui || {});
  (ui.views = ui.views || {}).ficha = { render };
})(globalThis.RPG = globalThis.RPG || {});
