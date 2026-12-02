(function (RPG) {
  'use strict';

  // Inventario: cada acao chama character.inventory; os motivos de bloqueio vem de la.

  const RESULT_LIMIT = 20;

  const inventory = () => RPG.character.inventory;

  // Executa a acao e registra o que mudou na ficha.
  function change(ctx, title, run, options) {
    const { actions } = RPG.ui;
    const before = RPG.character.derive(ctx.characterId, ctx.store.db());
    return actions.perform(ctx, run, {
      ...(options || {}),
      reason: 'inventory',
      success: title,
      before: (result) => {
        const after = RPG.character.derive(ctx.characterId, result.db);
        ctx.state.impact = {
          title,
          changes: actions.sheetChanges(result.db, before, after),
          log: result.log || [],
        };
        if (result.inventoryId) ctx.state.highlight = result.inventoryId;
      },
    });
  }

  function overview(ctx, sheet) {
    const { h } = RPG.ui.dom;
    const { section, stat, breakdown, facts } = RPG.ui.components;
    const { signed } = RPG.ui.format;
    const attuned = sheet.inventory.filter((i) => i.attuned).length;
    const limit = RPG.core.rules.constants.ATTUNEMENT_LIMIT;
    return section('Efeito no personagem', 'inventory-overview',
      h('div', { class: 'vitals' },
        h('div', { class: 'vital' }, stat('CA', sheet.ac.value, { testid: 'inventory-ac' }), breakdown(sheet.ac.breakdown)),
        h('div', { class: 'vital' }, stat('Carga', sheet.carried_weight,
          { testid: 'inventory-weight', hint: `de ${sheet.carrying_capacity} lb` })),
        h('div', { class: 'vital' }, stat('Sintonizados', `${attuned}/${limit}`, { testid: 'inventory-attuned' })),
        h('div', { class: 'vital' }, stat('Deslocamento', `${sheet.speed.value} pés`, { testid: 'inventory-speed' }))),
      facts(sheet.attacks.map((a) => [a.name,
        `${signed(a.attack_bonus)} para atingir · ${RPG.ui.actions.damageText(ctx.db, a)}`]), 'inventory-attacks'),
      sheet.warnings.length ? h('ul', { class: 'stack' },
        sheet.warnings.map((w) => h('li', { class: 'notice tone-warn' }, w))) : null);
  }

  function impact(ctx) {
    const { h } = RPG.ui.dom;
    const data = ctx.state.impact;
    if (!data) return null;
    return h('div', { class: 'notice tone-info', role: 'status', testid: 'inventory-impact' },
      h('strong', null, `Última ação: ${data.title}`),
      data.log.length ? h('ul', { class: 'log' }, data.log.map((line) => h('li', null, line))) : null,
      data.changes.length ? h('ul', { class: 'log' }, data.changes.map((line) => h('li', null, line)))
        : h('p', null, 'CA, ataques, resistências e deslocamento não mudaram.'),
      RPG.ui.components.button({
        label: 'Ocultar', testid: 'inventory-impact-close', variant: 'ghost',
        onClick: () => { ctx.state.impact = null; ctx.refresh(); },
      }));
  }

  function equipButtons(ctx, item, lock) {
    const { button } = RPG.ui.components;
    const text = RPG.ui.text;
    const id = item.inventory_id;
    const list = [];
    if (item.equipped) {
      list.push(button({
        label: 'Desequipar', testid: `unequip-${id}`, lockedBy: lock ? 'combat-lock' : null,
        ariaLabel: `Desequipar ${item.name}`,
        onClick: () => change(ctx, `${item.name} desequipado.`,
          (db) => inventory().unequip(ctx.characterId, id, db)),
      }));
    }
    for (const slot of item.equippable_slots) {
      if (item.equipped && item.slot === slot) continue;
      const open = item.open_slots.includes(slot);
      const label = item.equippable_slots.length > 1 ? `Equipar: ${text.slot(slot)}` : 'Equipar';
      list.push(button({
        label, testid: `equip-${id}-${slot}`, variant: open ? 'primary' : null,
        ariaLabel: `Equipar ${item.name} (${text.slot(slot)})`,
        lockedBy: lock ? 'combat-lock' : null,
        disabledReason: lock || open ? null
          : RPG.ui.actions.refusal(() => inventory().equip(ctx.characterId, id, ctx.db, { slot })),
        onClick: () => change(ctx, `${item.name} equipado (${text.slot(slot)}).`,
          (db) => inventory().equip(ctx.characterId, id, db, { slot })),
      }));
    }
    return list;
  }

  function attuneButton(ctx, item, lock) {
    if (!item.requires_attunement) return null;
    const { button } = RPG.ui.components;
    const id = item.inventory_id;
    if (item.attuned) {
      return button({
        label: 'Encerrar sintonização', testid: `unattune-${id}`, lockedBy: lock ? 'combat-lock' : null,
        ariaLabel: `Encerrar sintonização com ${item.name}`,
        onClick: () => change(ctx, `Sintonização com ${item.name} encerrada.`,
          (db) => inventory().unattune(ctx.characterId, id, db)),
      });
    }
    return button({
      label: 'Sintonizar', testid: `attune-${id}`, ariaLabel: `Sintonizar ${item.name}`,
      lockedBy: lock ? 'combat-lock' : null, disabledReason: lock ? null : item.attune_reason,
      onClick: () => change(ctx, `${item.name} sintonizado.`, (db) => inventory().attune(ctx.characterId, id, db)),
    });
  }

  function useControls(ctx, item, lock) {
    if (!item.consumable && !item.can_use) return { field: null, action: null };
    const { h } = RPG.ui.dom;
    const { button } = RPG.ui.components;
    const id = item.inventory_id;
    const key = `target:${id}`;
    const chosen = RPG.ui.format.find(ctx.db, 'characters', ctx.state[key]) ? ctx.state[key] : ctx.characterId;
    const field = item.can_use ? h('div', { class: 'field field-narrow' },
      h('label', { for: `use-target-${id}` }, 'Usar em'),
      h('select', {
        id: `use-target-${id}`, testid: `use-target-${id}`, value: chosen,
        onChange: (event) => { ctx.state[key] = event.target.value; ctx.refresh(); },
      }, RPG.ui.model.characters(ctx.db).map((c) => h('option', { value: c.id },
        `${c.name} (${c.current_hp}/${c.max_hp} PV)`)))) : null;
    let reason = item.can_use ? null : item.use_reason;
    if (item.can_use && !lock) {
      reason = RPG.ui.actions.combatLock(ctx.db, chosen) || RPG.ui.actions.refusal(
        (rng) => inventory().use(ctx.characterId, id, ctx.db, { rng, targetId: chosen }));
    }
    const action = button({
      label: 'Usar', testid: `use-${id}`, ariaLabel: `Usar ${item.name}`,
      lockedBy: lock ? 'combat-lock' : null, disabledReason: lock ? null : reason,
      onClick: () => change(ctx, `${item.name} usado.`,
        (db) => inventory().use(ctx.characterId, id, db, { rng: ctx.rng(), targetId: chosen }),
        { ids: [ctx.characterId, chosen] }),
    });
    return { field, action };
  }

  function removeControls(ctx, item, lock) {
    const { h } = RPG.ui.dom;
    const { button } = RPG.ui.components;
    const id = item.inventory_id;
    const key = `remove:${id}`;
    const value = () => (ctx.state[key] === undefined ? '1' : ctx.state[key]);
    return h('div', { class: 'inline-form' },
      h('div', { class: 'field field-quantity' },
        h('label', { for: `remove-qty-${id}` }, 'Quantidade'),
        h('input', {
          id: `remove-qty-${id}`, testid: `remove-qty-${id}`, type: 'number', inputmode: 'numeric', min: 1,
          max: item.quantity, step: 1, value: value(), disabled: lock ? true : null,
          onInput: (event) => { ctx.state[key] = event.target.value; },
        })),
      button({
        label: 'Remover', testid: `remove-${id}`, variant: 'danger', ariaLabel: `Remover ${item.name}`,
        lockedBy: lock ? 'combat-lock' : null,
        onClick: async () => {
          const amount = value() === '' ? NaN : Number(value());
          // A recusa (quantidade invalida) aparece antes de pedir confirmacao.
          const trial = inventory().remove(ctx.characterId, id, amount, ctx.store.db());
          if (!ctx.toast.result(trial)) return;
          const sure = await ctx.modal.confirm({
            title: 'Remover item?', testid: 'confirm-remove', confirmLabel: 'Remover', danger: true,
            message: `${amount} × ${item.name} sairá do inventário.`,
          });
          if (!sure) return;
          delete ctx.state[key];
          await change(ctx, `${amount} × ${item.name} removido.`,
            (db) => inventory().remove(ctx.characterId, id, amount, db));
        },
      }));
  }

  function itemCard(ctx, item, lock) {
    const { h } = RPG.ui.dom;
    const { card, badge, automationBadge, facts } = RPG.ui.components;
    const text = RPG.ui.text;
    const rarity = text.rarity(item.rarity);
    const use = useControls(ctx, item, lock);
    return card({
      testid: `item-${item.inventory_id}`,
      className: ctx.state.highlight === item.inventory_id ? 'is-highlighted' : null,
      title: item.name,
      nameEn: item.name_en,
      subtitle: `${text.itemType(item.item_type)} · quantidade ${item.quantity}`,
      badges: [
        badge(rarity.label, rarity.tone),
        item.equipped ? badge(`Equipado: ${text.slot(item.slot)}`, 'success') : null,
        item.attuned ? badge('Sintonizado', 'info') : null,
        item.requires_attunement && !item.attuned ? badge('Exige sintonização', 'warn') : null,
        item.consumable ? badge('Consumível', 'muted') : null,
        automationBadge(item.automation),
      ].filter(Boolean),
      body: [
        h('p', { testid: `item-summary-${item.inventory_id}` }, item.summary),
        item.summary !== item.description ? h('p', { class: 'muted' }, item.description) : null,
        item.automation_note ? h('p', { class: 'reason' }, `Automação: ${item.automation_note}`) : null,
        facts([
          ['Peso (unidade)', item.weight === null ? '—' : `${item.weight} lb`],
          ['Valor (unidade)', item.value === null ? '—' : `${item.value} PO`],
          ['Efeitos e bônus', item.effects.length ? h('ul', { class: 'effects' },
            item.effects.map((e) => h('li', null, text.effect(e, ctx.db)))) : 'Nenhum além das estatísticas'],
        ]),
        use.field,
        removeControls(ctx, item, lock),
      ],
      actions: [...equipButtons(ctx, item, lock), attuneButton(ctx, item, lock), use.action].filter(Boolean),
    });
  }

  function matches(ctx) {
    const text = RPG.ui.text;
    const query = text.searchKey(ctx.state.search).trim();
    const type = ctx.state.type || '';
    return ctx.db.items.filter((item) => (!type || item.item_type === type)
      && (!query || text.searchKey(`${item.name} ${item.name_en}`).includes(query)))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }

  function catalog(ctx, lock) {
    const { h, replace } = RPG.ui.dom;
    const { section, button, badge, automationBadge } = RPG.ui.components;
    const text = RPG.ui.text;
    const results = h('div', { testid: 'catalog-results' });
    const quantity = () => (ctx.state.addQty === undefined ? '1' : ctx.state.addQty);
    // So a lista e redesenhada durante a digitacao, para o campo de busca manter o foco.
    const draw = () => {
      const list = matches(ctx);
      replace(results,
        h('p', { class: 'muted', testid: 'catalog-count', 'aria-live': 'polite' },
          list.length > RESULT_LIMIT
            ? `${list.length} itens encontrados; mostrando ${RESULT_LIMIT}. Refine a busca.`
            : `${list.length} item(ns) encontrado(s).`),
        h('ul', { class: 'catalog-list' }, list.slice(0, RESULT_LIMIT).map((item) => {
          const rarity = text.rarity(item.rarity);
          return h('li', null,
            h('div', { class: 'catalog-info' },
              h('strong', null, item.name, h('span', { class: 'name-en', lang: 'en' }, item.name_en)),
              h('p', { class: 'card-badges' }, badge(text.itemType(item.item_type), 'muted'),
                badge(rarity.label, rarity.tone), automationBadge(item.automation)),
              h('small', { class: 'muted' },
                `${item.weight === null || item.weight === undefined ? 'peso —' : `${item.weight} lb`} · ${item.value === null || item.value === undefined ? 'sem preço' : `${item.value} PO`}`),
              h('small', { class: 'muted' }, item.description)),
            button({
              label: 'Adicionar', testid: `add-${item.id}`, ariaLabel: `Adicionar ${item.name}`,
              lockedBy: lock ? 'combat-lock' : null,
              onClick: () => {
                const amount = quantity() === '' ? NaN : Number(quantity());
                return change(ctx, `${amount} × ${item.name} adicionado.`,
                  (db) => inventory().add(ctx.characterId, item.id, amount, db));
              },
            }));
        })));
    };
    draw();
    return section('Adicionar item do catálogo', 'inventory-catalog',
      h('div', { class: 'toolbar' },
        h('div', { class: 'field field-grow' },
          h('label', { for: 'catalog-search' }, 'Buscar por nome'),
          h('input', {
            id: 'catalog-search', testid: 'catalog-search', type: 'search', value: ctx.state.search || '',
            placeholder: 'Ex.: poção, espada, shield',
            onInput: (event) => { ctx.state.search = event.target.value; draw(); },
          })),
        h('div', { class: 'field' },
          h('label', { for: 'catalog-type' }, 'Tipo'),
          h('select', {
            id: 'catalog-type', testid: 'catalog-type', value: ctx.state.type || '',
            onChange: (event) => { ctx.state.type = event.target.value; draw(); },
          }, h('option', { value: '' }, 'Todos'),
          Object.entries(text.ITEM_TYPE).map(([id, label]) => h('option', { value: id }, label)))),
        h('div', { class: 'field field-quantity' },
          h('label', { for: 'catalog-qty' }, 'Quantidade'),
          h('input', {
            id: 'catalog-qty', testid: 'catalog-qty', type: 'number', inputmode: 'numeric', min: 1, step: 1,
            value: quantity(), onInput: (event) => { ctx.state.addQty = event.target.value; },
          }))),
      results);
  }

  function render(ctx) {
    const { h } = RPG.ui.dom;
    return RPG.ui.components.characterPage(ctx, {
      title: 'Inventário', nameEn: 'Inventory', description: 'Itens carregados, equipamentos e sintonização.',
    }, (sheet, lock) => {
      const { section } = RPG.ui.components;
      const order = (i) => (i.equipped ? 0 : 1);
      const items = sheet.inventory.slice().sort((a, b) => order(a) - order(b));
      return [
        impact(ctx),
        overview(ctx, sheet),
        section('Itens carregados', 'inventory-items', items.length
          ? h('div', { class: 'grid grid-wide' }, items.map((item) => itemCard(ctx, item, lock)))
          : h('p', { class: 'muted' }, 'O inventário está vazio.')),
        catalog(ctx, lock),
      ];
    });
  }

  const ui = (RPG.ui = RPG.ui || {});
  (ui.views = ui.views || {}).inventario = { render };
})(globalThis.RPG = globalThis.RPG || {});
