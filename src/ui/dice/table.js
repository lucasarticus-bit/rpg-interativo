(function (RPG) {
  'use strict';

  // Mesa de dados: lanca os dados numa cena 3D com fisica, por cima do app.
  // O motor de regras ja decidiu os valores; a mesa recebe a notacao com "@valores" e so
  // apresenta o lancamento (a biblioteca vira as faces do dado parado para mostrar o valor).
  // Biblioteca: dice-box-threejs (MIT), embutida pelo build em um bloco <script type="text/plain">
  // e executada so no primeiro lancamento. Aviso em docs/LICENCAS_TERCEIROS.md.
  const VENDOR_ID = 'rpg-vendor-dice-box-threejs';
  const STORAGE_KEY = 'rpg-interativo:mesa-de-dados';
  const MAX_DICE = 12;
  // O d4 fica de fora: a biblioteca nao consegue fixar o valor dele. Rolagens com d4 usam o dado simples.
  const FACES = Object.freeze([6, 8, 10, 12, 20]);
  const SETTLE_LIMIT_MS = 9000;
  const LINGER_MS = 2200; // tempo com os dados parados antes de sumirem
  const FADE_MS = 700;
  const COLORSET = Object.freeze({
    name: 'rpg-interativo', foreground: '#f3cb6f', background: '#7d1d28', outline: '#26090d',
    texture: 'none', material: 'plastic',
  });

  let host = null;
  let box = null;
  let starting = null;
  let failed = false;
  let seq = 0;
  let timers = [];
  let webgl = null;

  const doc = () => globalThis.document;
  const vendorBlock = () => (doc() && doc().getElementById ? doc().getElementById(VENDOR_ID) : null);

  function hasWebGL() {
    if (webgl === null) {
      try {
        const canvas = doc().createElement('canvas');
        webgl = Boolean(canvas.getContext && (canvas.getContext('webgl2') || canvas.getContext('webgl')));
      } catch (error) {
        webgl = false;
      }
    }
    return webgl;
  }

  const reducedMotion = () => Boolean(globalThis.matchMedia && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function stored() {
    try { return globalThis.localStorage.getItem(STORAGE_KEY); } catch (error) { return null; }
  }

  // A mesa existe neste ambiente (biblioteca embutida e WebGL disponivel).
  const supported = () => Boolean(host) && !failed && Boolean(vendorBlock()) && hasWebGL();
  // A pessoa liga ou desliga; sem escolha dela, quem pede "reduzir movimento" no sistema fica com a mesa desligada.
  const enabled = () => supported() && (stored() === 'on' || (stored() !== 'off' && !reducedMotion()));

  function setEnabled(on) {
    try { globalThis.localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off'); } catch (error) { /* sem armazenamento: vale ate recarregar */ }
    if (!on) clear();
  }

  // dice: como em RPG.ui.diceLogic.diceList. Devolve { notation } ou null se algum dado nao cabe na mesa.
  function plan(dice) {
    const list = RPG.ui.diceLogic.diceList(dice);
    if (!list.length || list.length > MAX_DICE) return null;
    const fits = list.every((d) => FACES.includes(d.sides) && Number.isInteger(d.value) && d.value >= 1 && d.value <= d.sides);
    if (!fits) return null;
    return { notation: `${list.map((d) => `1d${d.sides}`).join('+')}@${list.map((d) => d.value).join(',')}` };
  }

  const available = (dice) => enabled() && Boolean(plan(dice));

  function cancelTimers() {
    timers.forEach((id) => globalThis.clearTimeout(id));
    timers = [];
  }

  function clear() {
    cancelTimers();
    if (box) {
      try { box.clearDice(); } catch (error) { /* mesa ainda nao pronta */ }
    }
    if (host) {
      host.classList.toggle('is-active', false);
      host.classList.toggle('is-fading', false);
    }
  }

  function load() {
    if (starting) return starting;
    starting = new Promise((resolve) => {
      const script = doc().createElement('script');
      script.textContent = vendorBlock().textContent; // executa na hora, uma unica vez
      doc().head.appendChild(script);
      const lib = globalThis['dice-box-threejs'];
      const Ctor = lib && (lib.default || lib);
      if (typeof Ctor !== 'function') throw new Error('Mesa de dados indisponível.');
      box = new Ctor(`#${host.id}`, {
        sounds: false, shadows: true, theme_material: 'plastic', theme_customColorset: { ...COLORSET },
      });
      resolve(box.initialize());
    });
    starting.catch((error) => {
      failed = true; // volta ao dado simples
      starting = null;
      if (globalThis.console) globalThis.console.error(error);
    });
    return starting;
  }

  const wait = (ms) => new Promise((resolve) => globalThis.setTimeout(resolve, ms));

  // Lanca os dados e espera eles pararem. Resolve true se a mesa foi mostrada,
  // false se nao deu (o chamador usa entao o dado simples) ou se outro lancamento tomou o lugar.
  async function throwDice(dice) {
    const planned = plan(dice);
    if (!enabled() || !planned) return false;
    seq += 1;
    const mine = seq;
    cancelTimers();
    try {
      await load();
    } catch (error) {
      return false;
    }
    if (mine !== seq) return false;
    host.classList.toggle('is-fading', false);
    host.classList.toggle('is-active', true);
    try {
      box.clearDice();
      await Promise.race([box.roll(planned.notation), wait(SETTLE_LIMIT_MS)]);
    } catch (error) {
      clear();
      return false;
    }
    if (mine !== seq) return false;
    timers.push(globalThis.setTimeout(() => {
      host.classList.toggle('is-fading', true);
      timers.push(globalThis.setTimeout(clear, FADE_MS));
    }, LINGER_MS));
    return true;
  }

  function mount(container) {
    const { h } = RPG.ui.dom;
    box = null;
    starting = null;
    failed = false;
    seq = 0;
    timers = [];
    host = h('div', { id: 'mesa-dados', class: 'dice-table', 'aria-hidden': 'true', testid: 'dice-table' });
    container.appendChild(host);
    return host;
  }

  (RPG.ui = RPG.ui || {}).table = { MAX_DICE, FACES, mount, supported, enabled, setEnabled, plan, available, throw: throwDice, clear };
})(globalThis.RPG = globalThis.RPG || {});
