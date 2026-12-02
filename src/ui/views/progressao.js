(function (RPG) {
  'use strict';

  // Subida de nivel: as escolhas, a validacao e os ganhos vem de character.progression.
  // Antes de confirmar, levelUp e executado em simulacao (e pura) para mostrar o motivo ou o resultado.

  const FEAT_CHOICES = ['feat', 'epic_boon', 'origin_feat'];
  const SPELL_FIELDS = ['cantrips', 'spell_id'];

  const progression = () => RPG.character.progression;
  const list = (value) => (Array.isArray(value) ? value : []);

  // Estado das escolhas -> formato aceito por levelUp.
  function buildSelections(choices, sel) {
    const out = {};
    for (const choice of choices) {
      const value = sel[choice.id];
      if (!value) continue;
      if (FEAT_CHOICES.includes(choice.type)) {
        if (!value.feat_id) continue;
        const abilities = Object.fromEntries(Object.entries(value.abilities || {}).filter(([, v]) => v > 0));
        const options = Object.fromEntries(Object.entries(value.options || {}).filter(([, v]) => v.length));
        out[choice.id] = {
          feat_id: value.feat_id,
          ...(Object.keys(abilities).length ? { abilities } : {}),
          ...(Object.keys(options).length ? { options } : {}),
        };
      } else if (value.length) {
        out[choice.id] = value.slice();
      }
    }
    return out;
  }

  function optionBadges(option) {
    const { badge, automationBadge } = RPG.ui.components;
    return [
      option.recommended ? badge('Recomendado', 'success') : null,
      option.automation ? automationBadge(option.automation) : null,
    ].filter(Boolean);
  }

  // Escolha por caixas (varias) ou opcoes exclusivas (uma).
  function pickList(ctx, { id, prefix, options, count, selected, set, allowNone }) {
    const { h } = RPG.ui.dom;
    const { option } = RPG.ui.components;
    const single = count === 1;
    const counterId = `${prefix}-contagem`;
    const full = !single && selected.length >= count;
    const rows = options.map((o) => {
      const checked = selected.includes(o.id);
      return option({
        type: single ? 'radio' : 'checkbox',
        name: id,
        testid: `${prefix}-${o.id}`,
        label: o.label,
        extra: optionBadges(o),
        description: [o.description, o.automation_note].filter(Boolean).join(' '),
        checked,
        disabledReason: o.disabled ? o.reason || 'Opção indisponível.' : null,
        lockedBy: !o.disabled && full && !checked ? counterId : null,
        onChange: (on) => {
          if (single) set(on ? [o.id] : []);
          else set(on ? [...selected, o.id] : selected.filter((s) => s !== o.id));
        },
      });
    });
    return [
      h('p', { class: 'muted', id: counterId, testid: counterId },
        `${selected.length} de ${count} escolhido(s)${full ? '. Desmarque um para trocar.' : '.'}`),
      h('div', { class: 'option-grid' },
        allowNone ? option({
          type: 'radio', name: id, testid: `${prefix}-keep`, label: allowNone, checked: !selected.length,
          onChange: (on) => { if (on) set([]); },
        }) : null,
        rows),
    ];
  }

  function featChoice(ctx, choice) {
    const { h } = RPG.ui.dom;
    const { automationBadge } = RPG.ui.components;
    const value = ctx.state.sel[choice.id] || {};
    const prefix = `choice-${choice.id}`;
    const set = (next) => { ctx.state.sel[choice.id] = next; ctx.refresh(); };
    const chosen = choice.options.find((o) => o.id === value.feat_id) || null;
    const select = h('div', { class: 'field' },
      h('label', { for: `${prefix}-feat` }, 'Talento'),
      h('select', {
        id: `${prefix}-feat`, testid: `${prefix}-feat`, value: value.feat_id || '',
        onChange: (event) => set({ feat_id: event.target.value, abilities: {}, options: {} }),
      },
      h('option', { value: '' }, 'Escolha um talento…'),
      choice.options.map((o) => h('option', { value: o.id, disabled: o.disabled ? true : null },
        `${o.label} (${RPG.ui.text.category(o.category)})${o.recommended ? ' — recomendado' : ''}${o.disabled ? ` — ${o.reason}` : ''}`))));
    if (!chosen) return [select];

    const increase = chosen.ability_increase;
    const abilities = value.abilities || {};
    const spent = Object.values(abilities).reduce((acc, v) => acc + v, 0);
    const abilityFields = increase ? h('fieldset', null,
      h('legend', null, 'Aumento de atributo'),
      h('p', { class: 'muted', testid: `${prefix}-ability-count` },
        `Distribua ${increase.total} ponto(s), no máximo ${increase.amount} por atributo (limite ${increase.max}). Distribuídos: ${spent}.`),
      h('div', { class: 'ability-pickers' }, increase.options.map((a) => {
        const id = `${prefix}-ability-${a.id}`;
        const noteId = `${id}-nota`;
        return h('div', { class: 'field' },
          h('label', { for: id }, `${a.label} (${a.score})`),
          h('select', {
            id, testid: id, value: String(abilities[a.id] || 0), disabled: a.disabled ? true : null,
            'aria-describedby': a.disabled ? noteId : null,
            onChange: (event) => set({ ...value, abilities: { ...abilities, [a.id]: Number(event.target.value) } }),
          }, Array.from({ length: increase.amount + 1 }, (_, i) => h('option', { value: String(i) }, i ? `+${i}` : '—'))),
          a.disabled ? h('small', { class: 'reason', id: noteId }, a.reason) : null);
      }))) : null;

    const options = value.options || {};
    const spellList = list(options.spell_list)[0] || null;
    const fields = (chosen.fields || []).map((field) => {
      const dependsOnList = SPELL_FIELDS.includes(field.key);
      const pool = dependsOnList
        ? field.options.filter((o) => spellList && o.lists.includes(spellList)) : field.options;
      return h('fieldset', null,
        h('legend', null, `${field.label} (escolha ${field.count})`),
        dependsOnList && !spellList
          ? h('p', { class: 'muted' }, 'Escolha primeiro a lista de magias.')
          : pickList(ctx, {
            id: `${prefix}-${field.key}`,
            prefix: `${prefix}-field-${field.key}`,
            options: pool,
            count: field.count,
            selected: list(options[field.key]),
            set: (next) => {
              const merged = { ...options, [field.key]: next };
              // Trocar a lista descarta as magias escolhidas na lista anterior.
              if (field.key === 'spell_list') for (const key of SPELL_FIELDS) delete merged[key];
              set({ ...value, options: merged });
            },
          }));
    });

    return [
      select,
      h('div', { class: 'chosen', testid: `${prefix}-chosen` },
        h('p', { class: 'card-badges' }, h('strong', null, chosen.label), automationBadge(chosen.automation)),
        h('p', null, chosen.description),
        chosen.automation_note ? h('p', { class: 'reason' }, chosen.automation_note) : null),
      abilityFields,
      fields,
    ];
  }

  function choiceBlock(ctx, choice) {
    const { h } = RPG.ui.dom;
    const { badge } = RPG.ui.components;
    let body;
    if (FEAT_CHOICES.includes(choice.type)) body = featChoice(ctx, choice);
    else {
      const current = choice.current
        ? RPG.ui.format.find(ctx.db, 'feats', choice.current) || RPG.ui.format.find(ctx.db, 'skills', choice.current) : null;
      body = pickList(ctx, {
        id: `choice-${choice.id}`,
        prefix: `choice-${choice.id}`,
        options: choice.options,
        count: choice.count,
        selected: list(ctx.state.sel[choice.id]),
        allowNone: choice.required ? null : `Manter ${current ? current.name : 'como está'}`,
        set: (next) => { ctx.state.sel[choice.id] = next; ctx.refresh(); },
      });
    }
    return h('section', { class: 'panel stack', testid: `choice-block-${choice.id}` },
      h('h3', null, choice.label, ' ', badge(choice.required ? 'Obrigatória' : 'Opcional', choice.required ? 'warn' : 'muted')),
      body);
  }

  function gainList(gains, testid) {
    const { h } = RPG.ui.dom;
    return h('ul', { class: 'gains', testid }, gains.map((g) => h('li', { class: `gain-${g.type}` },
      h('strong', null, g.label), h('span', null, g.detail))));
  }

  function nextLevel(ctx, sheet, lock) {
    const { h } = RPG.ui.dom;
    const { section, button } = RPG.ui.components;
    const plan = progression().preview(ctx.characterId, ctx.db);
    if (!plan.ok) {
      return section('Próximo nível', 'progress-next',
        h('p', { class: 'notice tone-info', testid: 'progress-blocked' }, plan.reason));
    }
    if (ctx.state.forLevel !== plan.level) {
      ctx.state.forLevel = plan.level;
      ctx.state.sel = {};
    }
    const selections = buildSelections(plan.choices, ctx.state.sel);
    const trial = progression().levelUp(ctx.characterId, selections, ctx.db);
    return section(`Próximo nível: ${sheet.level} → ${plan.level}`, 'progress-next',
      h('p', { testid: 'progress-hp-gain' }, `Pontos de Vida: +${plan.hp_gain} (valor fixo por nível, sem rolagem).`),
      h('h3', null, 'O que a classe entrega neste nível'),
      gainList(plan.gains, 'progress-preview'),
      plan.choices.length ? [h('h3', null, 'Suas escolhas'), plan.choices.map((c) => choiceBlock(ctx, c))]
        : h('p', { class: 'muted' }, 'Este nível não exige escolhas.'),
      trial.ok && plan.choices.length
        ? [h('h3', null, 'Resultado com as suas escolhas'), gainList(trial.gains, 'progress-result')] : null,
      h('div', { class: 'card-actions' }, button({
        label: `Confirmar subida para o nível ${plan.level}`, testid: 'progress-confirm', variant: 'primary',
        lockedBy: lock ? 'combat-lock' : null, disabledReason: lock || trial.ok ? null : trial.reason,
        onClick: () => {
          const input = buildSelections(plan.choices, ctx.state.sel);
          return RPG.ui.actions.perform(ctx, (db) => progression().levelUp(ctx.characterId, input, db), {
            reason: 'level',
            success: `${sheet.name} chegou ao nível ${plan.level}.`,
            before: (result) => {
              ctx.state.applied = { level: plan.level, gains: result.gains };
              ctx.state.sel = {};
              ctx.state.forLevel = null;
            },
          });
        },
      })));
  }

  function applied(ctx) {
    const { h } = RPG.ui.dom;
    const data = ctx.state.applied;
    if (!data) return null;
    const { section, button, linkButton } = RPG.ui.components;
    return section(`Ganhos aplicados no nível ${data.level}`, 'progress-applied',
      gainList(data.gains, 'progress-applied-list'),
      h('div', { class: 'card-actions' },
        linkButton({
          label: 'Ver habilidades desbloqueadas', testid: 'progress-open-features',
          href: ctx.href('habilidades', ctx.characterId),
        }),
        button({
          label: 'Ocultar', testid: 'progress-applied-close', variant: 'ghost',
          onClick: () => { ctx.state.applied = null; ctx.refresh(); },
        })));
  }

  function classTable(ctx, sheet) {
    const { h } = RPG.ui.dom;
    const { section } = RPG.ui.components;
    const text = RPG.ui.text;
    const rows = ctx.db.class_levels.filter((r) => r.class_id === sheet.class.id).sort((a, b) => a.level - b.level);
    const columns = [
      ['second_wind', 'Retomar o Fôlego'], ['weapon_mastery', 'Maestrias'],
      ['channel_divinity', 'Canalizar Divindade'], ['prepared_spells', 'Magias preparadas'],
    ].filter(([key]) => rows.some((r) => r.columns && r.columns[key] !== undefined));
    const circles = [0, 1, 2, 3, 4].filter((i) => rows.some((r) => (r.spell_slots || [])[i] > 0));
    const subclassSkills = (level) => ctx.db.skills.filter((s) => s.class_id === sheet.class.id && s.subclass_id
      && s.required_level === level && (!sheet.subclass || s.subclass_id === sheet.subclass.id));
    const features = (row) => {
      const names = (row.features || []).map((id) => text.catalogName(ctx.db, 'skills', id));
      for (const skill of subclassSkills(row.level)) {
        if (!(row.features || []).includes(skill.id)) names.push(`${skill.name} (subclasse)`);
      }
      return names.join(', ') || '—';
    };
    return section(`Tabela de ${sheet.class.name} (níveis 1 a 20)`, 'progress-table',
      h('div', { class: 'table-scroll', role: 'region', tabindex: '0', 'aria-label': 'Tabela da classe', testid: 'class-table' },
        h('table', null,
          h('thead', null, h('tr', null,
            h('th', { scope: 'col' }, 'Nível'), h('th', { scope: 'col' }, 'Prof.'),
            h('th', { scope: 'col', class: 'col-features' }, 'Habilidades'),
            columns.map(([, label]) => h('th', { scope: 'col' }, label)),
            circles.map((i) => h('th', { scope: 'col' }, `${i + 1}º`)))),
          h('tbody', null, rows.map((row) => h('tr', {
            testid: `class-level-${row.level}`,
            class: row.level === sheet.level ? 'is-current' : row.level < sheet.level ? 'is-past' : null,
            'aria-current': row.level === sheet.level ? 'true' : null,
          },
          h('th', { scope: 'row' }, row.level, row.level === sheet.level ? h('span', { class: 'sr-only' }, ' (atual)') : null),
          h('td', null, RPG.ui.format.signed(row.proficiency_bonus)),
          h('td', { class: 'col-features' }, features(row)),
          columns.map(([key]) => h('td', null, RPG.ui.format.known(row.columns ? row.columns[key] : null))),
          circles.map((i) => h('td', null, (row.spell_slots || [])[i] || '—'))))))));
  }

  function resetBlock(ctx, sheet, lock) {
    const { h } = RPG.ui.dom;
    const { section, button } = RPG.ui.components;
    return section('Reiniciar personagem', 'progress-reset',
      h('p', { class: 'muted' }, 'Volta nível, escolhas, magias, recursos e inventário aos dados iniciais deste personagem.'),
      h('div', { class: 'card-actions' }, button({
        label: 'Reiniciar personagem', testid: 'progress-reset-button', variant: 'danger',
        lockedBy: lock ? 'combat-lock' : null,
        onClick: async () => {
          const sure = await ctx.modal.confirm({
            title: `Reiniciar ${sheet.name}?`, testid: 'confirm-character-reset', confirmLabel: 'Reiniciar',
            danger: true, message: 'O progresso deste personagem será perdido. Os demais não mudam.',
          });
          if (!sure) return;
          await RPG.ui.actions.perform(ctx, (db) => progression().reset(ctx.characterId, db), {
            reason: 'level',
            success: `${sheet.name} voltou aos dados iniciais.`,
            before: () => { ctx.state.applied = null; ctx.state.sel = {}; ctx.state.forLevel = null; },
          });
        },
      })));
  }

  function render(ctx) {
    return RPG.ui.components.characterPage(ctx, {
      title: 'Progressão', nameEn: 'Level Up', description: 'Tabela da classe e simulação de subida de nível.',
    }, (sheet, lock) => {
      const { section, stat } = RPG.ui.components;
      const { h } = RPG.ui.dom;
      return [
        section('Situação atual', 'progress-current', h('div', { class: 'stats' },
          sheet.is_npc ? stat('ND', RPG.ui.format.known(sheet.cr))
            : stat('Nível', sheet.level, { testid: 'progress-level' }),
          sheet.is_npc ? null : stat('XP', sheet.experience, {
            testid: 'progress-xp',
            hint: sheet.next_level_xp === null ? 'máximo' : `próximo: ${sheet.next_level_xp}`,
          }),
          stat('PV máximos', sheet.hp.max, { testid: 'progress-hp' }),
          stat('Proficiência', RPG.ui.format.signed(sheet.proficiency_bonus))),
        sheet.is_npc ? null
          : h('p', { class: 'muted' }, 'A subida é uma simulação: não exige XP, mas ajusta o XP ao mínimo do novo nível.')),
        applied(ctx),
        nextLevel(ctx, sheet, lock),
        sheet.class ? classTable(ctx, sheet) : null,
        resetBlock(ctx, sheet, lock),
      ];
    });
  }

  const ui = (RPG.ui = RPG.ui || {});
  (ui.views = ui.views || {}).progressao = { render, buildSelections };
})(globalThis.RPG = globalThis.RPG || {});
