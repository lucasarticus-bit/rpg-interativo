(function (RPG) {
  'use strict';

  // Habilidades do personagem e catalogo por classe.

  const FILTERS = [
    { id: 'all', label: 'Todas' }, { id: 'unlocked', label: 'Disponíveis' }, { id: 'locked', label: 'Bloqueadas' },
  ];
  const ORIGINS = ['class', 'subclass', 'race', 'feat', 'monster'];

  const damageDice = (skill) => skill.damage_dice || (/d\d/.test(String(skill.damage || '')) ? skill.damage : null);
  const healEffect = (skill) => (skill.effects || []).find((e) => e.type === 'heal' && e.dice) || null;
  const onHit = (skill) => (skill.effects || []).some((e) => e.type === 'extra_damage');

  // Nome da classe, subclasse ou especie dona da habilidade.
  function owner(db, row) {
    const { catalogName } = RPG.ui.text;
    if (!row) return '—';
    if (row.subclass_id) {
      return `${catalogName(db, 'classes', row.class_id)}: ${catalogName(db, 'subclasses', row.subclass_id)}`;
    }
    if (row.class_id) return catalogName(db, 'classes', row.class_id);
    if (row.race_id) return `Espécie: ${catalogName(db, 'races', row.race_id)}`;
    return 'Monstro';
  }

  function resourceText(ctx, row, skill, sheet) {
    const { resourceName } = RPG.ui.format;
    const parts = [];
    const cost = skill.resource || row.resource;
    if (cost) {
      const have = sheet && sheet.resources.find((r) => r.key === cost.key);
      parts.push(`Custa ${cost.cost} de ${resourceName(ctx.db, cost.key)}${have ? ` (${have.current}/${have.max})` : ''}`);
    }
    const grant = row.grants_resource;
    if (grant) {
      const have = sheet && sheet.resources.find((r) => r.key === grant.key);
      let max = '';
      if (have) max = ` (${have.current}/${have.max})`;
      else if (typeof grant.max === 'number') max = ` (máximo ${grant.max})`;
      else if (typeof grant.max === 'string') max = ` (máximo: ${RPG.ui.text.formula(grant.max)})`;
      else max = ' (máximo conforme a tabela da classe)';
      parts.push(`Concede ${grant.name || grant.key}${max}. ${RPG.ui.text.recharge(grant.recharge)}`);
    }
    return parts.join(' · ') || 'Nenhum';
  }

  function scalingText(row) {
    const entries = row.scaling || [];
    if (!entries.length) return null;
    return entries.map((entry) => {
      const values = Object.entries(entry).filter(([key]) => key !== 'level').map(([key, value]) => {
        if (key === 'damage_dice') return `dano ${value}`;
        if (key === 'max') return `${value} uso(s)`;
        if (key === 'radius') return `raio ${value} pés`;
        return `${key} ${value}`;
      });
      return `nível ${entry.level}: ${values.join(', ')}`;
    }).join(' · ');
  }

  // Campos pedidos para cada habilidade (iguais na ficha e no catalogo).
  function fields(ctx, row, skill, sheet) {
    const { facts } = RPG.ui.components;
    const text = RPG.ui.text;
    const dice = damageDice(skill);
    const flat = skill.damage && !dice ? skill.damage : null;
    const preview = skill.damage_preview || (dice || flat ? text.formula(dice || flat) : null);
    const effects = (skill.effects || []).map((e) => text.effect(e, ctx.db));
    const trigger = text.trigger(skill.trigger);
    return facts([
      ['Classe ou origem', owner(ctx.db, row)],
      ['Nível necessário', String(skill.required_level)],
      ['Tipo de ação', `${text.action(skill.action_type)}${trigger ? ` · ${trigger}` : ''}`],
      ['Custo ou recurso', resourceText(ctx, row, skill, sheet)],
      ['Dados de dano', dice ? preview : flat ? `${preview} (sem dados)` : 'Nenhum'],
      ['Tipo de dano', skill.damage_type ? text.damageType(ctx.db, skill.damage_type) : 'Nenhum'],
      ['Alcance', typeof skill.range === 'number' ? `${skill.range} pés` : 'Não se aplica'],
      ['Área', skill.area ? text.area(skill.area) : null],
      ['Resistência do alvo', skill.save ? text.save(skill.save) : null],
      ['Efeitos adicionais', effects.length ? RPG.ui.dom.h('ul', { class: 'effects' },
        effects.map((e) => RPG.ui.dom.h('li', null, e))) : 'Ver descrição'],
      ['Requisitos de uso', (skill.requirements || []).join('; ') || 'Nenhum'],
      ['Escalonamento', scalingText(row)],
    ]);
  }

  function rollButtons(ctx, skill, sheet) {
    const { button } = RPG.ui.components;
    if (!skill.unlocked || skill.automation === 'reference') return [];
    const actions = [];
    const id = skill.skill_id;
    if (damageDice(skill)) {
      actions.push(button({
        label: 'Rolar dano', testid: `feature-damage-${id}`, variant: 'primary', ariaLabel: `Rolar dano de ${skill.name}`,
        onClick: () => RPG.ui.rolls.damage(ctx, ctx.characterId, { skillId: id }),
      }));
      if (onHit(skill)) {
        actions.push(button({
          label: 'Dano crítico', testid: `feature-crit-${id}`, ariaLabel: `Rolar dano crítico de ${skill.name}`,
          onClick: () => RPG.ui.rolls.damage(ctx, ctx.characterId, { skillId: id, crit: true }),
        }));
      }
    }
    const heal = healEffect(skill);
    if (heal) {
      actions.push(button({
        label: 'Rolar cura', testid: `feature-heal-${id}`, ariaLabel: `Rolar cura de ${skill.name}`,
        onClick: () => RPG.ui.rolls.heal(ctx, ctx.characterId, {
          label: skill.name, dice: heal.dice, bonus: heal.bonus, vars: sheet.vars,
        }),
      }));
    }
    return actions;
  }

  function featureCard(ctx, row, skill, sheet) {
    const { h } = RPG.ui.dom;
    const { card, badge, automationBadge } = RPG.ui.components;
    const text = RPG.ui.text;
    const locked = sheet ? !skill.unlocked : false;
    return card({
      testid: `feature-${row.id}`,
      className: locked ? 'is-locked' : null,
      title: skill.name,
      nameEn: skill.name_en,
      badges: [
        badge(`Nível ${skill.required_level}`, 'muted'),
        sheet ? badge(text.origin(skill.origin), 'info') : null,
        sheet ? badge(locked ? 'Bloqueada' : 'Disponível', locked ? 'danger' : 'success') : null,
        automationBadge(skill.automation),
      ].filter(Boolean),
      body: [
        locked ? h('p', { class: 'notice tone-danger', testid: `feature-locked-${row.id}` }, skill.locked_reason) : null,
        h('p', null, skill.description),
        skill.automation_note ? h('p', { class: 'reason' }, `Automação: ${skill.automation_note}`) : null,
        fields(ctx, row, skill, sheet),
      ],
      actions: sheet ? rollButtons(ctx, skill, sheet) : [],
    });
  }

  function characterList(ctx, sheet) {
    const { h } = RPG.ui.dom;
    const { segmented, card, badge, automationBadge, emptyState } = RPG.ui.components;
    const text = RPG.ui.text;
    const filter = ctx.state.filter || 'all';
    const list = sheet.skills
      .filter((s) => filter === 'all' || (filter === 'unlocked' ? s.unlocked : !s.unlocked))
      .map((skill) => ({ skill, row: RPG.ui.format.find(ctx.db, 'skills', skill.skill_id) || { id: skill.skill_id } }))
      .sort((a, b) => ORIGINS.indexOf(a.skill.origin) - ORIGINS.indexOf(b.skill.origin)
        || a.skill.required_level - b.skill.required_level);
    const unlocked = sheet.skills.filter((s) => s.unlocked).length;
    return [
      segmented({
        label: 'Filtrar habilidades', testid: 'feature-filter', value: filter, options: FILTERS,
        onChange: (id) => { ctx.state.filter = id; ctx.refresh(); },
      }),
      h('p', { class: 'muted', testid: 'feature-count' },
        `${unlocked} disponível(is) e ${sheet.skills.length - unlocked} bloqueada(s).`),
      list.length ? h('div', { class: 'grid grid-wide', testid: 'feature-list' },
        list.map(({ skill, row }) => featureCard(ctx, row, skill, sheet)))
        : emptyState({ testid: 'feature-empty', title: 'Nenhuma habilidade neste filtro' }),
      sheet.feats.length ? h('section', { class: 'block', testid: 'feature-feats' },
        h('h2', null, 'Talentos'),
        h('div', { class: 'grid grid-wide' }, sheet.feats.map((feat) => {
          const row = RPG.ui.format.find(ctx.db, 'feats', feat.feat_id) || {};
          return card({
            testid: `feature-feat-${feat.id}`, title: feat.name, nameEn: feat.name_en,
            badges: [badge(text.category(feat.category), 'info'), automationBadge(feat.automation)],
            body: [
              h('p', null, feat.description),
              feat.automation_note ? h('p', { class: 'reason' }, `Automação: ${feat.automation_note}`) : null,
              (row.effects || []).length ? h('ul', { class: 'effects' },
                row.effects.map((e) => h('li', null, text.effect(e, ctx.db)))) : null,
            ],
          });
        }))) : null,
    ];
  }

  function catalog(ctx, classId) {
    const { h } = RPG.ui.dom;
    const rows = ctx.db.skills.filter((s) => s.class_id === classId)
      .sort((a, b) => a.required_level - b.required_level || Number(Boolean(a.subclass_id)) - Number(Boolean(b.subclass_id)));
    return [
      h('p', { class: 'muted' }, 'Catálogo completo da classe, com os valores base. Para rolar dados, use as habilidades do personagem.'),
      h('div', { class: 'grid grid-wide', testid: 'feature-catalog' }, rows.map((row) => featureCard(ctx, row, row, null))),
    ];
  }

  function render(ctx) {
    return RPG.ui.components.characterPage(ctx, {
      title: 'Habilidades', nameEn: 'Features',
      description: 'Habilidades de classe, subclasse e espécie, com danos e bloqueios por nível.',
    }, (sheet) => {
      const classes = ctx.db.classes.filter((c) => c.playable);
      const source = ctx.state.source || 'character';
      return [
        RPG.ui.components.segmented({
          label: 'Fonte das habilidades', testid: 'feature-source', value: source,
          options: [{ id: 'character', label: 'Do personagem' },
            ...classes.map((c) => ({ id: c.id, label: `Catálogo: ${c.name}` }))],
          onChange: (id) => { ctx.state.source = id; ctx.refresh(); },
        }),
        ...(source === 'character' ? characterList(ctx, sheet) : catalog(ctx, source)),
      ];
    });
  }

  const ui = (RPG.ui = RPG.ui || {});
  (ui.views = ui.views || {}).habilidades = { render };
})(globalThis.RPG = globalThis.RPG || {});
