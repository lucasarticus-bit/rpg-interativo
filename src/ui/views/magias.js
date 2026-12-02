(function (RPG) {
  'use strict';

  // Magias preparadas, espacos, rolagens e preparacao.

  const level = (n) => (n === 0 ? 'Truque' : `${n}º círculo`);

  function components(spell, db) {
    const list = (spell.components || []).join(', ');
    const material = spell.material && spell.material.item_id
      ? `${RPG.ui.text.catalogName(db, 'items', spell.material.item_id)}${spell.material.consumed ? ' (consumido)' : ''}`
      : spell.material_note || null;
    return material ? `${list} (${material})` : list;
  }

  function spellFacts(ctx, row, known) {
    const { facts } = RPG.ui.components;
    const text = RPG.ui.text;
    const { signed } = RPG.ui.format;
    const casting = row.casting_time || {};
    const duration = row.duration || {};
    const usesSave = row.save || (row.effects || []).some((e) => e.save);
    return facts([
      ['Escola', text.school(row.school)],
      ['Tempo de conjuração', [casting.label || text.action(casting.type), text.trigger(casting.trigger)]
        .filter(Boolean).join(' · ')],
      ['Alcance', text.range(row.range)],
      ['Componentes', components(row, ctx.db)],
      ['Duração', `${duration.label || '—'}${duration.concentration ? ' · exige Concentração' : ''}`],
      ['Ritual', row.ritual ? 'Sim' : null],
      ['Resistência do alvo', row.save ? text.save(row.save) : null],
      ['CD de magia', known && usesSave ? String(known.casting.save_dc) : null],
      ['Ataque de magia', known && row.attack ? signed(known.casting.attack_bonus) : null],
      ['Atributo', known && known.casting.ability ? text.abilityName(known.casting.ability) : null],
      ['Dano', known ? known.damage_preview : row.damage_dice
        ? `${row.damage_dice} ${text.damageType(ctx.db, row.damage_type)}` : null],
      ['Efeitos', (row.effects || []).length ? RPG.ui.dom.h('ul', { class: 'effects' },
        row.effects.map((e) => RPG.ui.dom.h('li', null, text.effect(e, ctx.db)))) : null],
    ]);
  }

  function rollControls(ctx, sheet, spell, row) {
    const { h } = RPG.ui.dom;
    const { button } = RPG.ui.components;
    if (spell.automation === 'reference') return { field: null, actions: [] };
    const id = spell.spell_id;
    const hasDamage = Boolean(row.damage_dice);
    const heal = (row.effects || []).find((e) => e.type === 'heal' && e.dice);
    const slots = spell.spell_level > 0 ? sheet.slots.filter((s) => s.level >= spell.spell_level) : [];
    const key = `slot:${id}`;
    const chosen = slots.some((s) => s.level === ctx.state[key]) ? ctx.state[key] : spell.spell_level;
    const slotLevel = () => (spell.spell_level > 0 ? chosen : undefined);
    const field = hasDamage && slots.length > 1 ? h('div', { class: 'field field-narrow' },
      h('label', { for: `spell-slot-${id}` }, 'Círculo usado na rolagem'),
      h('select', {
        id: `spell-slot-${id}`, testid: `spell-slot-${id}`, value: String(chosen),
        onChange: (event) => { ctx.state[key] = Number(event.target.value); ctx.refresh(); },
      }, slots.map((s) => h('option', { value: String(s.level) }, level(s.level))))) : null;
    const actions = [];
    if (hasDamage) {
      const roll = (crit) => RPG.ui.rolls.damage(ctx, ctx.characterId, { spellId: id, slotLevel: slotLevel(), crit });
      actions.push(button({
        label: 'Rolar dano', testid: `spell-damage-${id}`, variant: 'primary', ariaLabel: `Rolar dano de ${spell.name}`,
        onClick: () => roll(false),
      }));
      if (row.attack || (row.effects || []).some((e) => e.type === 'extra_damage')) {
        actions.push(button({
          label: 'Dano crítico', testid: `spell-crit-${id}`, ariaLabel: `Rolar dano crítico de ${spell.name}`,
          onClick: () => roll(true),
        }));
      }
    }
    if (heal) {
      actions.push(button({
        label: spell.spell_level > 0 ? `Rolar cura (${level(spell.spell_level)})` : 'Rolar cura',
        testid: `spell-heal-${id}`, variant: 'primary', ariaLabel: `Rolar cura de ${spell.name}`,
        onClick: () => RPG.ui.rolls.heal(ctx, ctx.characterId, {
          label: spell.name, dice: heal.dice, bonus: heal.bonus,
          vars: { ...sheet.vars, spell_mod: spell.casting.mod },
        }),
      }));
    }
    return { field, actions };
  }

  function spellCard(ctx, sheet, spell) {
    const { h } = RPG.ui.dom;
    const { card, badge, automationBadge } = RPG.ui.components;
    const text = RPG.ui.text;
    const { resourceName } = RPG.ui.format;
    const row = RPG.ui.format.find(ctx.db, 'spells', spell.spell_id) || {};
    const free = spell.free_resource ? sheet.resources.find((r) => r.key === spell.free_resource) : null;
    const controls = rollControls(ctx, sheet, spell, row);
    const heal = (row.effects || []).find((e) => e.type === 'heal' && e.per_slot_dice);
    return card({
      testid: `spell-${spell.spell_id}`,
      title: spell.name,
      nameEn: spell.name_en,
      badges: [
        badge(level(spell.spell_level), 'muted'),
        badge(spell.always_prepared ? 'Sempre preparada' : 'Preparada', 'success'),
        badge(`Origem: ${text.origin(spell.origin)}`, 'info'),
        automationBadge(spell.automation),
      ],
      body: [
        h('p', { class: ['notice', spell.castable ? 'tone-success' : 'tone-warn'], testid: `spell-state-${spell.spell_id}` },
          spell.castable ? 'Pode ser conjurada.' : spell.reason),
        free ? h('p', { class: 'muted' }, `Uso sem espaço: ${resourceName(ctx.db, free.key)} (${free.current}/${free.max}).`) : null,
        h('p', null, spell.description),
        spell.automation_note ? h('p', { class: 'reason' }, `Automação: ${spell.automation_note}`) : null,
        spellFacts(ctx, row, spell),
        controls.field,
        heal && controls.actions.length
          ? h('p', { class: 'muted' }, `Com espaços maiores: +${heal.per_slot_dice} por círculo (não incluído nesta rolagem).`) : null,
      ],
      actions: controls.actions,
    });
  }

  function summary(ctx, sheet) {
    const { section, facts, resourceList } = RPG.ui.components;
    const { signed } = RPG.ui.format;
    const casting = sheet.spellcasting;
    const free = new Set(sheet.spells.map((s) => s.free_resource).filter(Boolean));
    const pools = sheet.resources.filter((r) => r.key.startsWith('spell_slot_') || free.has(r.key));
    return section('Conjuração', 'spell-summary',
      casting ? facts([
        ['Atributo', RPG.ui.text.abilityName(casting.ability)],
        ['CD de magia', casting.save_dc],
        ['Ataque de magia', signed(casting.attack_bonus)],
      ], 'spell-casting') : null,
      resourceList(pools, { testid: 'spell-slots', emptyText: 'Sem espaços de magia.' }),
      RPG.ui.dom.h('p', { class: 'muted' },
        'As rolagens desta tela não gastam espaços nem aplicam efeitos: a conjuração acontece no combate.'));
  }

  function preparation(ctx, sheet, lock) {
    const { h } = RPG.ui.dom;
    const { section, button, option, badge, automationBadge } = RPG.ui.components;
    const options = RPG.character.spells.options(ctx.characterId, ctx.db);
    if (!options.ok) return null;
    const current = options.prepared.map((s) => s.spell_id);
    const signature = [...current].sort().join(',');
    if (ctx.state.signature !== signature) {
      ctx.state.signature = signature;
      ctx.state.selection = current.slice();
    }
    const selection = ctx.state.selection;
    const changed = [...selection].sort().join(',') !== signature;
    const pool = [...options.prepared, ...options.available]
      .sort((a, b) => a.spell_level - b.spell_level || a.name.localeCompare(b.name, 'pt-BR'));
    let reason = null;
    if (!changed) reason = 'Nenhuma alteração na lista.';
    else if (!lock) {
      reason = RPG.ui.actions.refusal(() => RPG.character.spells.setPrepared(ctx.characterId, selection, ctx.db));
    }
    const toggle = (id, checked) => {
      ctx.state.selection = checked ? [...selection, id] : selection.filter((s) => s !== id);
      ctx.refresh();
    };
    return section('Preparar magias', 'spell-preparation',
      h('p', { testid: 'prepare-count' }, `${selection.length} de ${options.limit} magias de classe selecionadas.`),
      h('p', { class: 'muted' }, options.can_swap
        ? 'Após o Descanso Longo é possível trocar 1 magia preparada. Vagas livres podem ser preenchidas.'
        : 'Trocar uma magia preparada exige um Descanso Longo. Vagas livres podem ser preenchidas.'),
      h('div', { class: 'option-grid' }, pool.map((spell) => option({
        testid: `prepare-${spell.spell_id}`,
        label: `${spell.name} (${level(spell.spell_level)})`,
        extra: spell.automation === 'reference' ? automationBadge(spell.automation)
          : current.includes(spell.spell_id) ? badge('Atual', 'success') : null,
        description: spell.description,
        checked: selection.includes(spell.spell_id),
        lockedBy: lock ? 'combat-lock' : null,
        onChange: (checked) => toggle(spell.spell_id, checked),
      }))),
      h('div', { class: 'card-actions' },
        button({
          label: 'Salvar preparação', testid: 'prepare-save', variant: 'primary',
          lockedBy: lock ? 'combat-lock' : null, disabledReason: lock ? null : reason,
          onClick: () => RPG.ui.actions.perform(ctx,
            (db) => RPG.character.spells.setPrepared(ctx.characterId, ctx.state.selection, db),
            { success: 'Magias preparadas atualizadas.', reason: 'spells' }),
        }),
        button({
          label: 'Desfazer seleção', testid: 'prepare-undo', variant: 'ghost',
          disabledReason: changed ? null : 'Nada para desfazer.',
          onClick: () => { ctx.state.selection = current.slice(); ctx.refresh(); },
        })),
      options.always_prepared.length ? h('p', { class: 'muted' },
        `Sempre preparadas (não ocupam vaga): ${options.always_prepared.map((s) => s.name).join(', ')}.`) : null);
  }

  // Lista de consulta da classe, inclusive circulos ainda sem espacos.
  function classList(ctx, sheet) {
    const { h } = RPG.ui.dom;
    const { section, card, badge, automationBadge, disclosure } = RPG.ui.components;
    if (!sheet.class || !sheet.spellcasting) return null;
    const rows = ctx.db.spells.filter((s) => s.classes.includes(sheet.class.id) && s.spell_level > 0);
    const circles = [...new Set(rows.map((s) => s.spell_level))].sort((a, b) => a - b);
    return section(`Lista de magias de ${sheet.class.name}`, 'spell-catalog',
      circles.map((circle) => {
        const open = Boolean(ctx.state[`circle:${circle}`]);
        const list = rows.filter((s) => s.spell_level === circle).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
        // Os cartoes so sao montados quando o circulo esta aberto.
        const details = disclosure(ctx.state, `circle:${circle}`, `spell-circle-${circle}`,
          `${level(circle)} (${list.length} magias, a partir do nível ${list[0].required_level})`,
          open ? h('div', { class: 'grid grid-wide' }, list.map((row) => card({
            testid: `catalog-spell-${row.id}`, title: row.name, nameEn: row.name_en,
            badges: [badge(`Nível ${row.required_level}`, 'muted'), automationBadge(row.automation),
              sheet.spells.some((s) => s.spell_id === row.id) ? badge('Preparada', 'success') : null].filter(Boolean),
            body: [h('p', null, row.description),
              row.automation_note ? h('p', { class: 'reason' }, row.automation_note) : null,
              spellFacts(ctx, row, null)],
          }))) : null);
        details.addEventListener('toggle', () => { if (details.open && !open) ctx.refresh(); });
        return details;
      }));
  }

  function render(ctx) {
    const { h } = RPG.ui.dom;
    return RPG.ui.components.characterPage(ctx, {
      title: 'Magias', nameEn: 'Spells', description: 'Magias preparadas, disponíveis e espaços de magia.',
    }, (sheet, lock) => {
      const { section, emptyState } = RPG.ui.components;
      if (!sheet.spells.length && !sheet.spellcasting) {
        return emptyState({
          testid: 'spell-none', title: 'Sem magias',
          message: `${sheet.name} não conjura magias.`,
          links: [{ label: 'Ver habilidades', testid: 'spell-none-features', href: ctx.href('habilidades', ctx.characterId) }],
        });
      }
      return [
        summary(ctx, sheet),
        section('Magias preparadas', 'spell-prepared',
          sheet.spells.length ? h('div', { class: 'grid grid-wide' },
            sheet.spells.map((spell) => spellCard(ctx, sheet, spell)))
            : h('p', { class: 'muted' }, 'Nenhuma magia preparada.')),
        preparation(ctx, sheet, lock),
        classList(ctx, sheet),
      ];
    });
  }

  const ui = (RPG.ui = RPG.ui || {});
  (ui.views = ui.views || {}).magias = { render };
})(globalThis.RPG = globalThis.RPG || {});
