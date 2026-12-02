(function (RPG) {
  'use strict';

  // Casca do aplicativo: cabecalho, navegacao, router, avisos e ciclo de redesenho.
  const APP_NAME = 'RPG Interativo — compatível com 5E';
  const STATUS_TEXT = Object.freeze({
    loading: 'Carregando', saving: 'Salvando…', saved: 'Salvo', memory: 'Só na memória', error: 'Não salvo',
  });

  let current = null; // tudo o que pertence a uma inicializacao

  // "?seed=123" fixa a semente (QA). Devolve inteiro ou null.
  function parseSeed(search) {
    const match = /[?&]seed=(\d{1,10})(?=&|$)/.exec(String(search || ''));
    return match ? Number(match[1]) : null;
  }

  function randomSeed() {
    const crypto = globalThis.crypto;
    if (crypto && typeof crypto.getRandomValues === 'function') {
      return crypto.getRandomValues(new Uint32Array(1))[0];
    }
    return (Date.now() ^ Math.floor(Math.random() * 4294967296)) >>> 0;
  }

  const seed = () => (current ? parseSeed(current.win.location.search) : null);

  const meta = (id) => {
    const row = ((RPG.data && RPG.data.meta) || []).find((r) => r.id === id);
    return row ? row.value : '';
  };

  function buildShell(root) {
    const { h, replace, focus } = RPG.ui.dom;
    const { button } = RPG.ui.components;
    const els = {};

    els.status = h('span', { class: 'save-status', role: 'status', testid: 'save-status' });
    els.diceButton = button({
      label: 'Rolar dados', testid: 'dice-open', icon: 'd20', variant: 'primary', className: 'topbar-btn',
      ariaLabel: 'Rolar dados', ariaExpanded: false, ariaControls: 'rolador',
      onClick: () => {
        RPG.ui.rollCard.hide();
        RPG.ui.diceRoller.toggle();
      },
    });
    els.dataButton = button({
      label: 'Salvamento', testid: 'data-open', icon: 'save', className: 'topbar-btn', ariaLabel: 'Salvamento',
      onClick: () => openData(),
    });
    els.menuButton = button({
      label: 'Menu', testid: 'nav-toggle', icon: 'menu', className: 'topbar-btn nav-toggle', ariaLabel: 'Menu',
      ariaExpanded: false, ariaControls: 'nav-principal',
      onClick: () => setMenu(els.menuButton.getAttribute('aria-expanded') !== 'true'),
    });

    els.links = {};
    els.nav = h('nav', {
      class: 'mainnav', id: 'nav-principal', 'aria-label': 'Navegação principal', testid: 'main-nav',
    }, h('ul', null, RPG.ui.router.ROUTES.map((route) => {
      els.links[route.name] = h('a', {
        href: RPG.ui.router.href(route.name), testid: `nav-${route.name}`,
        onClick: () => setMenu(false),
      }, route.label);
      return h('li', null, els.links[route.name]);
    })));

    els.banners = h('div', { class: 'banners', testid: 'banners' });
    els.main = h('main', { id: 'conteudo', tabindex: '-1', testid: 'main' },
      h('p', { class: 'loading', role: 'status' }, 'Carregando…'));

    const footer = h('footer', { class: 'footer' },
      h('p', null, h('strong', null, APP_NAME), '. Os dados ficam salvos apenas neste navegador.'),
      h('p', { class: 'attribution', lang: 'en', testid: 'attribution' }, meta('attribution')));

    const skip = button({
      label: 'Pular para o conteúdo', testid: 'skip-link', className: 'skip-link',
      onClick: () => focus(els.main),
    });

    const overlays = h('div', { class: 'overlays' });
    replace(root, h('div', { class: 'app' },
      skip,
      h('header', { class: 'topbar' },
        h('a', { class: 'brand', href: '#/dashboard', testid: 'brand-home' },
          h('span', { class: 'brand-name' }, 'RPG Interativo'),
          h('span', { class: 'brand-sub' }, 'compatível com 5E')),
        h('div', { class: 'topbar-actions' }, els.status, els.diceButton, els.dataButton, els.menuButton)),
      els.nav, els.banners, els.main, footer),
    overlays);

    RPG.ui.table.mount(overlays);
    RPG.ui.combatRoll.mount(overlays);
    RPG.ui.slash.mount(overlays);
    RPG.ui.rollCard.mount(overlays);
    RPG.ui.diceRoller.mount(overlays, {
      store: current.store,
      seed: () => {
        const fixed = seed();
        return fixed === null ? randomSeed() : fixed;
      },
      onToggle: (open) => els.diceButton.setAttribute('aria-expanded', String(open)),
    });
    RPG.ui.modal.mount(overlays);
    RPG.ui.toast.mount(overlays);
    return els;
  }

  function setMenu(open) {
    const { menuButton, nav } = current.els;
    menuButton.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('is-open', open);
  }

  function openData() {
    if (!current.store.db()) {
      RPG.ui.toast.info('Aguarde o carregamento dos dados.');
      return;
    }
    RPG.ui.dataManager.open(current.store);
  }

  function drawStatus() {
    const status = current.store.status();
    const el = current.els.status;
    el.setAttribute('data-status', status);
    el.setAttribute('title', STATUS_TEXT[status] || status);
    RPG.ui.dom.replace(el, RPG.ui.dom.h('span', { class: 'save-status-text' }, STATUS_TEXT[status] || status));
  }

  // Avisos fixos sobre o salvamento (ficam ate serem dispensados ou resolvidos).
  function drawBanners() {
    const { h, replace, keepFocus } = RPG.ui.dom;
    const { button } = RPG.ui.components;
    const state = current.banners;
    const banner = (key, tone, text, extra) => (text ? h('div', {
      class: ['banner', `tone-${tone}`], role: tone === 'danger' ? 'alert' : 'status', testid: `banner-${key}`,
    },
    h('p', null, text),
    h('div', { class: 'card-actions' }, extra || null, button({
      label: 'Dispensar', testid: `banner-${key}-dismiss`, variant: 'ghost',
      onClick: () => {
        state[key] = null;
        if (key === 'problem') state.ignoredSave = null;
        drawBanners();
      },
    }))) : null);

    const backup = state.ignoredSave ? button({
      label: 'Baixar cópia do salvamento ignorado', testid: 'banner-problem-download',
      onClick: () => {
        RPG.ui.toast.result(RPG.ui.dataManager.download(state.ignoredSave, 'rpg-interativo-salvamento-ignorado.json'),
          'Download iniciado.');
      },
    }) : null;
    const problemText = state.problem && state.ignoredSave
      ? `${state.problem} A próxima alteração vai sobrescrever o salvamento antigo.` : state.problem;

    keepFocus(current.els.banners, () => replace(current.els.banners,
      banner('notice', 'warn', state.notice),
      banner('problem', 'danger', problemText, backup),
      banner('saveError', 'danger', state.saveError)));
  }

  function defaultCharacterId(db) {
    if (current.selected && db.characters.some((c) => c.id === current.selected)) return current.selected;
    const first = RPG.ui.model.characters(db)[0];
    return first ? first.id : null;
  }

  // Ajusta o endereco sem criar entrada no historico (o hash relativo preserva ?seed=).
  function replaceHash(hash) {
    try {
      current.win.history.replaceState(null, '', hash);
    } catch (error) {
      // Ambientes que bloqueiam o historico: a tela continua correta, so o endereco nao muda.
      globalThis.console.warn(error);
    }
  }

  // Contexto entregue a cada tela.
  function context(route, characterId) {
    const db = current.store.db();
    const key = `${route.name}:${characterId || ''}`;
    return {
      db,
      route,
      characterId,
      character: characterId ? RPG.ui.format.find(db, 'characters', characterId) : null,
      store: current.store,
      // Estado de tela (selecoes) que sobrevive ao redesenho.
      state: current.viewState[key] || (current.viewState[key] = {}),
      navigate,
      href: RPG.ui.router.href,
      refresh: () => render(false),
      openRoller: (preset) => {
        RPG.ui.rollCard.hide();
        RPG.ui.diceRoller.open(preset);
      },
      recordRoll,
      // Gerador unico das telas: com ?seed= a sequencia se repete.
      rng: () => {
        if (!current.rng) current.rng = RPG.core.rng.seeded(seed() === null ? randomSeed() : seed());
        return current.rng;
      },
      seed,
      newSeed: () => {
        const fixed = seed();
        return fixed === null ? randomSeed() : fixed;
      },
      toast: RPG.ui.toast,
      modal: RPG.ui.modal,
    };
  }

  function errorPanel(title, error) {
    return RPG.ui.components.emptyState({
      title, headingLevel: 1, testid: 'view-error',
      message: `Detalhe: ${(error && error.message) || error}`,
      links: [{ label: 'Voltar ao Dashboard', href: '#/dashboard', testid: 'view-error-home' }],
    });
  }

  function render(navigated) {
    if (!current || !current.store.db()) return;
    const { dom, router, views, components } = RPG.ui;
    const { win, els } = current;
    const db = current.store.db();
    let route = router.parse(win.location.hash);
    if (!route.known) {
      RPG.ui.toast.info('Página não encontrada. Abrindo o Dashboard.');
      replaceHash('#/dashboard');
      route = { name: 'dashboard', id: null, known: true };
    }
    const info = router.info(route.name);
    let characterId = null;
    if (info.needsId) {
      characterId = route.id || defaultCharacterId(db);
      if (!route.id && characterId) replaceHash(router.href(route.name, characterId));
      if (characterId && db.characters.some((c) => c.id === characterId)) current.selected = characterId;
    }

    const linkId = defaultCharacterId(db);
    for (const item of router.ROUTES) {
      const link = els.links[item.name];
      link.setAttribute('href', router.href(item.name, linkId));
      if (item.name === route.name) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }

    const view = views[route.name];
    const ctx = context(route, characterId);
    const draw = () => {
      let node;
      try {
        if (info.needsId && !ctx.character) {
          node = components.emptyState({
            title: 'Personagem não encontrado', headingLevel: 1, testid: 'not-found',
            message: 'O endereço aponta para um personagem que não existe no salvamento atual.',
            links: [{ label: 'Ver personagens', href: '#/personagens', testid: 'not-found-characters' }],
          });
        } else {
          node = view.render(ctx);
        }
      } catch (error) {
        globalThis.console.error(error);
        node = errorPanel('Não foi possível exibir esta tela', error);
      }
      dom.replace(els.main, dom.h('div', { class: ['view', `view-${route.name}`], testid: `view-${route.name}` }, node));
    };

    win.document.title = `${info.label} · ${APP_NAME}`;
    if (navigated) {
      draw();
      if (current.rendered) {
        dom.focus(els.main);
        if (typeof win.scrollTo === 'function') win.scrollTo(0, 0);
      }
    } else {
      dom.keepFocus(els.main, draw);
    }
    current.rendered = true;
  }

  function navigate(name, id) {
    const hash = RPG.ui.router.href(name, id);
    if (current.win.location.hash === hash) render(true);
    else current.win.location.hash = hash;
  }

  // Registra no historico uma rolagem feita por qualquer tela.
  const recordRoll = (result, rollMeta) => RPG.ui.diceRoller.save(result, rollMeta);

  function onStoreChange(db, { reason, status }) {
    drawStatus();
    if (reason === 'status') {
      const saveError = status === 'error' ? current.store.lastError() || 'Não foi possível salvar.' : null;
      if (saveError !== current.banners.saveError) {
        current.banners.saveError = saveError;
        drawBanners();
      }
      return;
    }
    if (reason === 'import' || reason === 'reset') {
      current.viewState = {};
      current.selected = null;
      current.rng = null;
      RPG.ui.combatSession.cancel();
      RPG.ui.rollCard.hide();
      Object.assign(current.banners, { problem: null, ignoredSave: null, saveError: null });
      drawBanners();
      RPG.ui.diceRoller.reset();
    }
    render(false);
    RPG.ui.diceRoller.refresh();
  }

  // Remove os ouvintes de uma inicializacao anterior.
  function detach() {
    if (!current) return;
    for (const [target, type, listener] of current.listeners) target.removeEventListener(type, listener);
    if (current.unsubscribe) current.unsubscribe();
  }

  function start(root) {
    if (!root) throw new Error('elemento raiz ausente');
    detach();
    RPG.ui.combatSession.cancel();
    const win = globalThis.window || globalThis;
    const { dom } = RPG.ui;
    current = {
      root, win, listeners: [], viewState: {}, selected: null, rendered: false,
      banners: { notice: null, problem: null, ignoredSave: null, saveError: null },
      store: RPG.ui.state.create({ storage: () => win.localStorage }),
    };
    const run = current;
    run.els = buildShell(root);
    drawStatus();

    const listen = (target, type, listener) => {
      target.addEventListener(type, listener);
      run.listeners.push([target, type, listener]);
    };
    listen(win, 'hashchange', dom.guard(() => {
      RPG.ui.modal.closeAll();
      RPG.ui.rollCard.hide();
      setMenu(false);
      render(true);
    }));
    listen(win, 'keydown', (event) => {
      if (event.key === 'Escape' && run.els.menuButton.getAttribute('aria-expanded') === 'true') {
        setMenu(false);
        dom.focus(run.els.menuButton);
      }
    });
    listen(win, 'unhandledrejection', (event) => dom.report(event.reason));

    run.ready = run.store.init().then((result) => {
      if (run !== current) return;
      Object.assign(run.banners, {
        notice: result.notice, problem: result.problem, ignoredSave: result.ignoredSave,
      });
      run.unsubscribe = run.store.subscribe(onStoreChange);
      drawStatus();
      drawBanners();
      render(true);
      RPG.ui.diceRoller.refresh();
    }).catch((error) => {
      globalThis.console.error(error);
      dom.replace(run.els.main, errorPanel('Falha ao carregar os dados', error));
    });
    return run.ready;
  }

  (RPG.ui = RPG.ui || {}).app = {
    APP_NAME, start, navigate, parseSeed, randomSeed, seed, recordRoll,
    refresh: () => render(false),
    store: () => (current ? current.store : null),
    selectedCharacter: () => (current ? current.selected : null),
    ready: () => (current ? current.ready : null),
  };
})(globalThis.RPG = globalThis.RPG || {});
