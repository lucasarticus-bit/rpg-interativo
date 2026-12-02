(function (RPG) {
  'use strict';

  // Golpe de espada no combate: animação em SVG/CSS e som sintetizado (Web Audio), sem arquivos externos.
  // Só visual e sonoro: o motor já decidiu acerto, erro e crítico; aqui só se apresenta.
  //   swing(fx)  -> a espada corta o alvo (ao atacar), com o "vush"
  //   impact(fx) -> o resultado: acerto (faíscas e pancada), crítico (dourado) ou erro
  //   attack(fx) -> os dois em sequência
  // fx = { outcome: 'hit' | 'crit' | 'miss', targetId, cell: {x, y} } (veja fromAttack)
  const KEYS = Object.freeze({ animation: 'rpg-interativo:golpe-animacao', sound: 'rpg-interativo:golpe-som' });
  const SWING_MS = 430;
  const IMPACT_MS = 700;
  const LABEL = Object.freeze({ hit: 'Acerto!', crit: 'Crítico!', miss: 'Errou' });

  let layer = null;
  let audio = null;

  const doc = () => globalThis.document;
  const wait = (ms) => new Promise((resolve) => globalThis.setTimeout(resolve, ms));

  function stored(key) {
    try { return globalThis.localStorage.getItem(key); } catch (error) { return null; }
  }

  function store(key, on) {
    try { globalThis.localStorage.setItem(key, on ? 'on' : 'off'); } catch (error) { /* vale ate recarregar */ }
  }

  const reduced = () => Boolean(globalThis.matchMedia && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const AudioCtor = () => globalThis.AudioContext || globalThis.webkitAudioContext || null;

  // O que o navegador sabe fazer.
  const canAnimate = () => Boolean(layer) && typeof globalThis.requestAnimationFrame === 'function';
  const canSound = () => Boolean(AudioCtor());
  const supported = () => canAnimate() || canSound();

  // O que a pessoa deixou ligado ("reduzir movimento" desliga a animação, a menos que ela ligue).
  const animationOn = () => canAnimate() && (stored(KEYS.animation) === 'on' || (stored(KEYS.animation) !== 'off' && !reduced()));
  const soundOn = () => canSound() && stored(KEYS.sound) !== 'off';
  const enabled = () => animationOn() || soundOn();

  function setAnimation(on) { store(KEYS.animation, on); }
  function setSound(on) { store(KEYS.sound, on); }

  // ---------- som ----------

  function context() {
    if (!audio) {
      try {
        audio = new (AudioCtor())();
      } catch (error) {
        return null;
      }
    }
    if (audio.state === 'suspended' && typeof audio.resume === 'function') audio.resume();
    return audio;
  }

  function noise(ac, seconds) {
    const length = Math.max(1, Math.floor(ac.sampleRate * seconds));
    const buffer = ac.createBuffer(1, length, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ac.createBufferSource();
    source.buffer = buffer;
    return source;
  }

  // Envelope: sobe rapido e cai exponencialmente.
  function envelope(ac, t0, peak, attack, decay) {
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
    return gain;
  }

  // "Vush" da lamina cortando o ar: ruido filtrado com a frequencia subindo (ou descendo).
  function swoosh(ac, t0, { volume, from, to, duration }) {
    const source = noise(ac, duration + 0.05);
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(from, t0);
    filter.frequency.exponentialRampToValueAtTime(to, t0 + duration);
    const gain = envelope(ac, t0, volume, duration * 0.35, duration * 0.65);
    source.connect(filter).connect(gain).connect(ac.destination);
    source.start(t0);
    source.stop(t0 + duration + 0.05);
  }

  // Pancada grave do golpe no corpo.
  function thump(ac, t0, volume) {
    const osc = ac.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(170, t0);
    osc.frequency.exponentialRampToValueAtTime(45, t0 + 0.16);
    const gain = envelope(ac, t0, volume, 0.005, 0.2);
    osc.connect(gain).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + 0.25);
  }

  // "Tchin" de metal: parciais nao harmonicos com queda rapida, mais um estalo de ruido agudo.
  function clang(ac, t0, volume, pitch) {
    for (const ratio of [1, 1.47, 2.09]) {
      const osc = ac.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = pitch * ratio;
      const gain = envelope(ac, t0, volume / (ratio * ratio), 0.004, 0.35 / ratio);
      osc.connect(gain).connect(ac.destination);
      osc.start(t0);
      osc.stop(t0 + 0.45);
    }
    const crack = noise(ac, 0.08);
    const high = ac.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = 3000;
    crack.connect(high).connect(envelope(ac, t0, volume * 0.8, 0.002, 0.06)).connect(ac.destination);
    crack.start(t0);
    crack.stop(t0 + 0.08);
  }

  function play(kind) {
    if (!soundOn()) return;
    const ac = context();
    if (!ac) return;
    try {
      const t = ac.currentTime + 0.01;
      if (kind === 'swing') swoosh(ac, t, { volume: 0.5, from: 700, to: 3200, duration: 0.3 });
      else if (kind === 'hit') { thump(ac, t, 0.6); clang(ac, t, 0.16, 1500); }
      else if (kind === 'crit') {
        thump(ac, t, 0.55);
        clang(ac, t, 0.17, 1700);
        clang(ac, t + 0.09, 0.12, 2300);
      } else if (kind === 'miss') swoosh(ac, t, { volume: 0.22, from: 2200, to: 500, duration: 0.22 });
    } catch (error) {
      // som e opcional: qualquer falha do navegador so silencia
    }
  }

  // ---------- imagem ----------

  const ARC = 'M -78 -62 Q 12 -20 78 66';

  function swordSvg(size) {
    const { svg } = RPG.ui.dom;
    // Brilho dourado por tras e risco branco por cima (sem gradiente nem filtro de arquivo: so formas).
    return svg('svg', { class: 'slash-svg', viewBox: '-100 -100 200 200', width: size, height: size, 'aria-hidden': 'true' },
      svg('path', { class: 'slash-trail slash-trail-glow', d: ARC, pathLength: '1', stroke: '#f3cb6f' }),
      svg('path', { class: 'slash-trail', d: ARC, pathLength: '1', stroke: '#ffffff' }),
      svg('g', { transform: 'translate(0 70)' },
        svg('g', { class: 'slash-sword' },
          svg('path', { class: 'sword-blade', d: 'M 0 -150 L 9 -128 L 9 -22 L -9 -22 L -9 -128 Z' }),
          svg('path', { class: 'sword-edge', d: 'M 0 -150 L 0 -22' }),
          svg('rect', { class: 'sword-guard', x: '-26', y: '-22', width: '52', height: '9', rx: '3' }),
          svg('rect', { class: 'sword-grip', x: '-5', y: '-13', width: '10', height: '28', rx: '3' }),
          svg('circle', { class: 'sword-pommel', cx: '0', cy: '19', r: '7' }))));
  }

  function burstSvg(size, outcome) {
    const { svg } = RPG.ui.dom;
    const points = [];
    for (let i = 0; i < 16; i += 1) {
      const radius = i % 2 ? 34 : 86;
      const angle = (Math.PI * 2 * i) / 16;
      points.push(`${(Math.cos(angle) * radius).toFixed(1)},${(Math.sin(angle) * radius).toFixed(1)}`);
    }
    return svg('svg', { class: `slash-svg slash-impact-${outcome}`, viewBox: '-100 -100 200 200', width: size, height: size, 'aria-hidden': 'true' },
      outcome === 'miss'
        ? svg('path', { class: 'slash-whiff', d: 'M -60 40 Q 0 10 60 -10', pathLength: '1' })
        : [svg('circle', { class: 'slash-ring', r: '60' }), svg('polygon', { class: 'slash-burst', points: points.join(' ') })]);
  }

  // Centro do quadrado do alvo na tela (ou o centro da janela) e um tamanho proporcional ao tabuleiro.
  function spot(fx) {
    const view = globalThis.window || globalThis;
    let x = (view.innerWidth || 800) / 2;
    let y = (view.innerHeight || 600) / 2;
    let size = 180;
    const cell = fx && fx.cell && doc().querySelector ? doc().querySelector(`[data-testid="cell-${fx.cell.x}-${fx.cell.y}"]`) : null;
    if (cell && typeof cell.getBoundingClientRect === 'function') {
      const rect = cell.getBoundingClientRect();
      if (rect.width) {
        x = rect.left + rect.width / 2;
        y = rect.top + rect.height / 2;
        size = Math.min(260, Math.max(150, rect.width * 4.2));
      }
    }
    return { x, y, size };
  }

  function place(content, fx, extra) {
    const { h } = RPG.ui.dom;
    const where = spot(fx);
    const node = h('div', {
      class: ['slash-fx', extra], 'aria-hidden': 'true',
      style: { left: `${where.x}px`, top: `${where.y}px`, '--slash-size': `${where.size}px` },
    }, typeof content === 'function' ? content(where.size) : content);
    layer.appendChild(node);
    return node;
  }

  function remove(node, ms) {
    globalThis.setTimeout(() => {
      if (node.parentNode) node.parentNode.removeChild(node);
    }, ms);
  }

  function shake(strong) {
    const app = doc().querySelector ? doc().querySelector('.app') : null;
    if (!app || !app.classList) return;
    const name = strong ? 'is-shaking-strong' : 'is-shaking';
    app.classList.toggle(name, true);
    globalThis.setTimeout(() => app.classList.toggle(name, false), 320);
  }

  // ---------- API ----------

  function swing(fx) {
    play('swing');
    if (!animationOn()) return Promise.resolve();
    remove(place(swordSvg, fx, 'slash-swing'), SWING_MS + 120);
    return wait(SWING_MS);
  }

  function impact(fx) {
    const outcome = (fx && fx.outcome) || 'miss';
    play(outcome);
    if (!animationOn()) return Promise.resolve();
    const node = place((size) => [
      burstSvg(size, outcome),
      RPG.ui.dom.h('p', { class: 'slash-label' }, LABEL[outcome] || ''),
    ], fx, `slash-impact slash-${outcome}`);
    if (outcome !== 'miss') shake(outcome === 'crit');
    remove(node, IMPACT_MS + 150);
    return wait(IMPACT_MS);
  }

  async function attack(fx) {
    await swing(fx);
    await impact(fx);
  }

  // Do estado antes e do retorno de dispatch: o primeiro ataque corpo a corpo com arma do resultado
  // (vindo de um ataque, ou da resposta a uma decisao que o continua). Devolve fx ou null
  // (arco, arremesso, magia, ataque desarmado ou nenhum ataque no resultado).
  function fromAttack(before, result) {
    if (!result || !result.ok || !before) return null;
    const event = (result.events || []).find((e) => e.type === 'attack' && e.hit !== undefined);
    if (!event || event.mode !== 'melee' || event.attackKind !== 'melee') return null;
    const target = before.participants[event.targetId];
    if (!target) return null;
    return {
      outcome: event.hit ? (event.crit ? 'crit' : 'hit') : 'miss',
      targetId: event.targetId,
      cell: { x: target.x, y: target.y },
    };
  }

  function mount(container) {
    layer = RPG.ui.dom.h('div', { class: 'slash-layer', 'aria-hidden': 'true', testid: 'slash-layer' });
    container.appendChild(layer);
    return layer;
  }

  (RPG.ui = RPG.ui || {}).slash = {
    SWING_MS, IMPACT_MS, mount, supported, canAnimate, canSound, enabled, animationOn, soundOn,
    setAnimation, setSound, swing, impact, attack, fromAttack,
  };
})(globalThis.RPG = globalThis.RPG || {});
