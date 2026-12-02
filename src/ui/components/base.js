(function (RPG) {
  'use strict';

  // Componentes genericos. Nenhum controle sem acao; desabilitado sempre explica o motivo:
  // `disabledReason` mostra o texto junto do botao; `lockedBy` aponta o id de um texto ja visivel.
  const AUTOMATION = Object.freeze({
    full: { label: 'Automático', tone: 'success', description: 'O sistema aplica todo o efeito.' },
    partial: { label: 'Parcial', tone: 'warn', description: 'O sistema aplica parte do efeito.' },
    reference: { label: 'Consulta', tone: 'muted', description: 'Apenas para consulta; não há botão de uso.' },
  });

  const automationInfo = (value) => AUTOMATION[value] || AUTOMATION.reference;

  let reasonCount = 0;

  function button(options) {
    const { h, append } = RPG.ui.dom;
    const {
      label, testid, onClick, variant, disabledReason, type, ariaLabel, ariaPressed, ariaControls,
      ariaExpanded, icon, iconOnly, className, lockedBy,
    } = options;
    if (!testid) throw new Error(`button: falta testid (${label})`);
    if (typeof onClick !== 'function' && !disabledReason && !lockedBy) throw new Error(`button: sem ação (${testid})`);
    const reasonId = disabledReason ? `motivo-${(reasonCount += 1)}` : null;
    const el = h('button', {
      type: type || 'button',
      class: ['btn', variant && `btn-${variant}`, iconOnly && 'btn-icon', className],
      testid,
      onClick: disabledReason || lockedBy ? null : onClick,
      disabled: disabledReason || lockedBy ? true : null,
      'aria-label': ariaLabel || (iconOnly ? label : null),
      'aria-pressed': ariaPressed === undefined ? null : Boolean(ariaPressed),
      'aria-expanded': ariaExpanded === undefined ? null : Boolean(ariaExpanded),
      'aria-controls': ariaControls,
      'aria-describedby': reasonId || lockedBy,
      title: iconOnly ? label : null,
    });
    append(el, icon ? RPG.ui.components.icon(icon) : null, iconOnly ? null : h('span', { class: 'btn-label' }, label));
    if (!disabledReason) return el;
    return h('span', { class: 'btn-with-reason' }, el,
      h('small', { class: 'reason', id: reasonId, testid: `${testid}-reason` }, disabledReason));
  }

  function linkButton({ label, href, testid, variant, ariaLabel, ariaCurrent }) {
    if (!testid || !href) throw new Error(`linkButton: faltam testid ou href (${label})`);
    return RPG.ui.dom.h('a', {
      class: ['btn', variant && `btn-${variant}`], href, testid,
      'aria-label': ariaLabel, 'aria-current': ariaCurrent,
    }, label);
  }

  const badge = (label, tone, attrs) => RPG.ui.dom.h('span', {
    ...(attrs || {}), class: ['badge', `tone-${tone || 'muted'}`],
  }, label);

  // Selo de automacao. showNote exibe a explicacao em texto (necessaria para "parcial").
  function automationBadge(value, note, showNote) {
    const { h } = RPG.ui.dom;
    const info = automationInfo(value);
    const seal = badge(info.label, info.tone, { title: note || info.description, 'data-automation': value || 'reference' });
    if (!showNote || !note) return seal;
    return h('span', { class: 'automation' }, seal, h('small', { class: 'reason' }, note));
  }

  // headingLevel mantem a hierarquia de titulos correta em cada tela.
  function card(options) {
    const { h } = RPG.ui.dom;
    const { title, nameEn, subtitle, media, badges, body, actions, testid, className, headingLevel } = options;
    const heading = title ? h(`h${headingLevel || 3}`, { class: 'card-title' }, title,
      nameEn ? h('span', { class: 'name-en', lang: 'en' }, nameEn) : null) : null;
    return h('article', { class: ['card', className], testid },
      heading || media ? h('header', { class: 'card-header' }, media || null,
        h('div', { class: 'card-heading' }, heading,
          subtitle ? h('p', { class: 'card-subtitle' }, subtitle) : null,
          badges && badges.length ? h('p', { class: 'card-badges' }, badges) : null)) : null,
      body ? h('div', { class: 'card-body' }, body) : null,
      actions && actions.length ? h('div', { class: 'card-actions' }, actions) : null);
  }

  function stat(label, value, options) {
    const { h } = RPG.ui.dom;
    const { hint, testid } = options || {};
    return h('div', { class: 'stat', testid },
      h('span', { class: 'stat-label' }, label),
      h('strong', { class: 'stat-value' }, value),
      hint ? h('span', { class: 'stat-hint' }, hint) : null);
  }

  // Painel de atributos: recebe { key, label, short, name_en, score, mod?, save?, saveProficient? }.
  function abilityPanel(abilities, testidPrefix) {
    const { h } = RPG.ui.dom;
    const { signed, known } = RPG.ui.format;
    return h('dl', { class: 'abilities', testid: testidPrefix },
      abilities.map((a) => {
        const hasMod = typeof a.mod === 'number';
        const hasSave = typeof a.save === 'number';
        return h('div', { class: ['ability', a.saveProficient && 'is-proficient'], testid: testidPrefix ? `${testidPrefix}-${a.key}` : null },
          h('dt', { title: `${a.label} (${a.name_en})` },
            h('abbr', { title: a.label }, a.short)),
          h('dd', null,
            h('strong', { class: 'ability-main' }, hasMod ? signed(a.mod) : known(a.score)),
            h('span', { class: 'ability-score' }, hasMod ? `valor ${known(a.score)}` : 'valor'),
            hasSave ? h('span', { class: 'ability-save', title: a.saveProficient ? 'Resistência com proficiência' : 'Resistência' },
              `res. ${signed(a.save)}${a.saveProficient ? ' ●' : ''}`) : null));
      }));
  }

  function emptyState({ title, message, links, testid, headingLevel }) {
    const { h } = RPG.ui.dom;
    return h('section', { class: 'empty-state', testid },
      h(`h${headingLevel || 2}`, null, title),
      message ? h('p', null, message) : null,
      links && links.length ? h('div', { class: 'card-actions' }, links.map((l) => linkButton(l))) : null);
  }

  function pageHeader({ title, nameEn, description }) {
    const { h } = RPG.ui.dom;
    return h('header', { class: 'page-header' },
      h('h1', { testid: 'page-title' }, title, nameEn ? h('span', { class: 'name-en', lang: 'en' }, nameEn) : null),
      description ? h('p', null, description) : null);
  }

  // Troca de personagem nas rotas com :id.
  function characterTabs({ db, routeName, currentId }) {
    const { h } = RPG.ui.dom;
    return h('nav', { class: 'char-tabs', 'aria-label': 'Escolher personagem' },
      RPG.ui.model.characters(db).map((row) => h('a', {
        class: 'char-tab', href: RPG.ui.router.href(routeName, row.id), testid: `char-tab-${row.id}`,
        'aria-current': row.id === currentId ? 'page' : null,
      }, RPG.ui.components.portrait(row, { size: 'xs', decorative: true }), h('span', null, row.name))));
  }

  const ui = (RPG.ui = RPG.ui || {});
  Object.assign(ui.components = ui.components || {}, {
    automationInfo, automationBadge, button, linkButton, badge, card, stat, abilityPanel,
    emptyState, pageHeader, characterTabs,
  });
})(globalThis.RPG = globalThis.RPG || {});
