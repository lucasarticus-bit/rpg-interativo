(function (RPG) {
  'use strict';

  // Lancamento dos dados no combate: depois que o motor decide a acao de um personagem do jogador,
  // a tela pede "Lancar" para o acerto e para o dano e mostra os dados rolando na mesa.
  // Nada aqui decide regra: os valores vem das rolagens que o motor ja gravou no estado novo,
  // e o estado so e aplicado ao salvar quando a pessoa termina (ou pula) o lancamento.

  let layer = null;
  let card = null;
  let live = null; // lancamento em andamento: { finish }

  const allD20 = (roll) => roll.dice.length > 0 && roll.dice.every((d) => d.sides === 20);
  const sum = (rolls) => rolls.reduce((n, r) => n + r.total, 0);
  const expressions = (rolls) => rolls.map((r) => r.expression).join(' + ');

  // Passos do lancamento a partir das rolagens novas dos personagens do jogador.
  // before: estado antes da acao; result: retorno do dispatch. Devolve { title, steps } ou null.
  function plan(before, result) {
    const { state, events } = result;
    const fresh = state.rolls.slice(before.rolls.length).filter((r) => {
      return RPG.ui.combatSession.isHuman(state, r.pid) && r.dice.length > 0;
    });
    if (!fresh.length) return null;
    const attack = [];
    while (attack.length < fresh.length && allD20(fresh[attack.length])) attack.push(fresh[attack.length]);
    const rest = fresh.slice(attack.length);
    const steps = [];
    if (attack.length) {
      const strike = /ataque/i.test(attack[0].context || '');
      const hit = events.find((e) => e.hit !== undefined && e.pid === attack[0].pid);
      steps.push({
        id: strike ? 'attack' : 'check', chip: strike ? 'Acerto' : 'Teste',
        label: strike ? 'Lançar o d20 de ataque' : 'Lançar o d20', dice: attack.flatMap((r) => r.dice),
        text: strike && hit ? hit.text : `Total: ${sum(attack)}.`,
      });
    }
    if (rest.length) {
      const isDamage = rest.some((r) => /dano/i.test(r.context || ''));
      const damage = events.filter((e) => e.type === 'damage' && e.source === rest[0].pid).map((e) => e.text);
      steps.push({
        id: isDamage ? 'damage' : 'roll', chip: isDamage ? 'Dano' : 'Rolagem',
        label: isDamage && attack.length ? `Lançar o dano (${expressions(rest)})` : `Lançar ${expressions(rest)}`,
        dice: rest.flatMap((r) => r.dice),
        text: isDamage && damage.length ? damage.join(' ') : `Total: ${sum(rest)}.`,
      });
    }
    const first = fresh[0];
    return { title: `${state.participants[first.pid].name}: ${first.context}`, steps };
  }

  function mount(container) {
    const { h } = RPG.ui.dom;
    card = h('section', { class: 'combat-roll-card', testid: 'combat-roll-card' });
    layer = h('div', {
      class: 'combat-roll', testid: 'combat-roll', hidden: true, role: 'dialog', 'aria-modal': 'true',
      'aria-labelledby': 'combat-roll-title',
      onKeydown: (event) => {
        if (event.key === 'Escape' && live) {
          event.preventDefault();
          live.finish();
        }
      },
    }, h('div', { class: 'combat-roll-backdrop' }), card);
    container.appendChild(layer);
    live = null;
    return layer;
  }

  const busy = () => live !== null;

  // Mostra os passos e espera. Resolve quando a pessoa continua ou pula.
  function run(planned) {
    const { h, replace, focus, byTestId } = RPG.ui.dom;
    const { button } = RPG.ui.components;
    if (live) live.finish();
    return new Promise((resolve) => {
      let index = 0;
      let phase = 'ready'; // ready -> throwing -> done
      let simple = false; // dado simples no cartao quando a mesa nao pode mostrar
      let over = false;

      const finish = () => {
        if (over) return;
        over = true;
        live = null;
        try {
          layer.setAttribute('hidden', '');
          replace(card);
          RPG.ui.table.clear();
        } finally {
          resolve(); // a acao do combate nunca fica presa esperando o lancamento
        }
      };
      live = { finish };

      const draw = () => {
        const step = planned.steps[index];
        const last = index === planned.steps.length - 1;
        const skip = button({
          label: 'Pular animação', testid: 'combat-roll-skip', variant: 'ghost', onClick: finish,
        });
        let body;
        if (phase === 'ready') {
          body = [
            h('p', { class: 'muted' }, 'Lance os dados para ver o resultado.'),
            button({ label: step.label, testid: 'combat-roll-throw', variant: 'primary', onClick: () => throwStep(step) }),
          ];
        } else if (phase === 'throwing') {
          body = [h('p', { class: 'muted', testid: 'combat-roll-rolling' }, 'Lançando os dados…')];
        } else {
          body = [
            simple ? RPG.ui.components.diceStage(step.dice, { size: 52, testid: 'combat-roll-stage' }) : null,
            h('p', { class: 'combat-roll-result', testid: 'combat-roll-result', role: 'status' }, step.text),
            last
              ? button({ label: 'Continuar', testid: 'combat-roll-done', variant: 'primary', onClick: finish })
              : button({
                label: planned.steps[index + 1].label, testid: 'combat-roll-throw', variant: 'primary',
                onClick: () => { index += 1; return throwStep(planned.steps[index]); },
              }),
          ];
        }
        replace(card,
          h('h2', { id: 'combat-roll-title' }, planned.title),
          h('ol', { class: 'combat-roll-steps' }, planned.steps.map((s, i) => h('li', {
            class: i === index ? 'is-current' : i < index ? 'is-done' : null,
          }, s.chip))),
          ...body,
          h('div', { class: 'card-actions' }, skip));
      };

      async function throwStep(step) {
        phase = 'throwing';
        draw();
        let shown = false;
        if (RPG.ui.table.available(step.dice)) shown = await RPG.ui.table.throw(step.dice);
        if (over) return;
        simple = !shown;
        phase = 'done';
        draw();
        if (planned.onResult) planned.onResult(step); // ex.: o golpe (acerto ou erro) no resultado do d20
        focus(byTestId(card, 'combat-roll-done') || byTestId(card, 'combat-roll-throw'));
      }

      layer.removeAttribute('hidden');
      draw();
      focus(byTestId(card, 'combat-roll-throw'));
    });
  }

  (RPG.ui = RPG.ui || {}).combatRoll = { plan, mount, run, busy };
})(globalThis.RPG = globalThis.RPG || {});
