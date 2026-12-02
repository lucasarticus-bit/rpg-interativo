(function (RPG) {
  'use strict';

  async function savePortrait(ctx, id, value) {
    let previous = null;
    const apply = (portrait) => ctx.store.update((draft) => {
      const target = draft.characters.find((c) => c.id === id);
      if (!target) return { ok: false, reason: 'Personagem não encontrado.' };
      previous = target.portrait;
      target.portrait = portrait;
      return undefined;
    }, 'portrait');
    const saved = await apply(value);
    if (!saved.ok) {
      // Uma imagem que nao cabe no armazenamento nao pode travar os salvamentos seguintes.
      if (ctx.store.status() === 'error') await apply(previous);
      RPG.ui.toast.result(saved);
      return false;
    }
    return true;
  }

  function portraitControls(ctx, row) {
    const { h } = RPG.ui.dom;
    const { button } = RPG.ui.components;
    const input = h('input', {
      type: 'file', hidden: true, accept: RPG.ui.image.LIMITS.types.join(','),
      testid: `portrait-file-${row.id}`, 'aria-label': `Imagem de ${row.name}`,
      onChange: async (event) => {
        const file = event.target.files && event.target.files[0];
        event.target.value = '';
        if (!file) return;
        const image = await RPG.ui.image.resizePortrait(file);
        if (!image.ok) {
          RPG.ui.toast.result(image);
          return;
        }
        if (await savePortrait(ctx, row.id, image.dataUrl)) RPG.ui.toast.success('Retrato atualizado.');
      },
    });
    return h('div', { class: 'portrait-controls' }, input,
      button({
        label: 'Enviar imagem', testid: `portrait-upload-${row.id}`, ariaLabel: `Enviar imagem de ${row.name}`,
        onClick: () => input.click(),
      }),
      row.portrait ? button({
        label: 'Usar retrato padrão', testid: `portrait-remove-${row.id}`, variant: 'ghost',
        ariaLabel: `Usar o retrato padrão de ${row.name}`,
        onClick: async () => {
          if (await savePortrait(ctx, row.id, null)) RPG.ui.toast.success('Retrato padrão restaurado.');
        },
      }) : null);
  }

  function sheetCard(ctx, row) {
    const { h } = RPG.ui.dom;
    const { card, portrait, hpBar, stat, badge, abilityPanel, resourceList, linkButton } = RPG.ui.components;
    const { format, model } = RPG.ui;
    const s = model.summary(ctx.db, row.id);
    const state = format.status(s.status);
    const origin = [
      s.race ? `${s.race.name} (${s.race.name_en})` : null,
      s.ancestry ? `ancestral ${s.ancestry.name.toLowerCase()}` : null,
      s.cls ? `${s.cls.name} (${s.cls.name_en}) nível ${s.level}` : null,
      s.subclass ? s.subclass.name : null,
      s.background ? `Antecedente: ${s.background.name}` : null,
      s.template ? `Ficha: ${s.template.name}` : null,
    ].filter(Boolean).join(' · ');
    const routes = ['ficha', 'habilidades', 'magias', 'inventario', s.isNpc ? null : 'progressao'].filter(Boolean);

    return card({
      testid: `char-card-${s.id}`,
      className: 'character-card',
      headingLevel: 2,
      title: s.name,
      subtitle: origin,
      media: portrait(row, { size: 'lg', testid: `portrait-${s.id}` }),
      badges: [
        badge(state.label, state.tone),
        badge(s.controller === 'player' ? 'Jogador' : 'Controlado pelo sistema', s.controller === 'player' ? 'success' : 'info'),
        s.isNpc && !s.inDefaultEncounter ? badge('Reserva', 'muted') : null,
      ].filter(Boolean),
      body: [
        portraitControls(ctx, row),
        s.warning ? h('p', { class: 'notice tone-warn' }, s.warning) : null,
        hpBar({ ...s.hp, label: `Pontos de vida de ${s.name}`, testid: `char-hp-${s.id}` }),
        h('div', { class: 'stats' },
          stat('CA', format.known(s.ac), { testid: `char-ac-${s.id}`, hint: 'Classe de Armadura' }),
          stat('Iniciativa', format.signed(s.initiative)),
          stat('Desloc.', format.known(s.speed), { hint: 'pés' }),
          stat('Proficiência', format.signed(s.proficiencyBonus)),
          s.sheet ? stat('Percepção', s.sheet.passive_perception, { hint: 'passiva' }) : null,
          s.isNpc ? stat('ND', format.known(s.cr), { hint: 'Nível de Desafio' })
            : stat('XP', format.known(s.experience), { hint: `nível ${s.level}` })),
        h('h3', null, 'Atributos'),
        abilityPanel(s.abilities, `char-abilities-${s.id}`),
        s.derived ? null : h('p', { class: 'muted' }, 'Valores de atributo salvos, sem aumentos posteriores.'),
        h('h3', null, 'Recursos'),
        resourceList(s.resources, { testid: `char-resources-${s.id}` }),
      ],
      actions: routes.map((name) => {
        const route = RPG.ui.router.info(name);
        return linkButton({
          label: route.label, testid: `char-${name}-${s.id}`, href: ctx.href(name, s.id),
          variant: name === 'ficha' ? 'primary' : null, ariaLabel: `${route.label} de ${s.name}`,
        });
      }),
    });
  }

  function render(ctx) {
    const { h } = RPG.ui.dom;
    const { pageHeader } = RPG.ui.components;
    return [
      pageHeader({
        title: 'Personagens',
        description: 'Resumo do grupo e dos oponentes. O retrato pode ser trocado por uma imagem sua.',
      }),
      h('div', { class: 'grid grid-characters' }, RPG.ui.model.characters(ctx.db).map((row) => sheetCard(ctx, row))),
    ];
  }

  const ui = (RPG.ui = RPG.ui || {});
  (ui.views = ui.views || {}).personagens = { render };
})(globalThis.RPG = globalThis.RPG || {});
