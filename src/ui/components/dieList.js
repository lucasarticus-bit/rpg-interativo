(function (RPG) {
  'use strict';

  function dieChip(die) {
    const { h } = RPG.ui.dom;
    const natural = die.sides === 20 && (die.value === 20 || die.value === 1);
    return h('li', {
      class: ['die', die.dropped && 'is-dropped', natural && `is-natural-${die.value}`],
      'aria-label': `d${die.sides || '?'}: ${die.value}${die.raw !== undefined ? `, rolou ${die.raw}` : ''}${die.dropped ? ' (descartado)' : ''}`,
      title: die.raw !== undefined ? `Rolou ${die.raw}, conta como ${die.value}` : null,
    },
    h('span', { class: 'die-value' }, die.sign < 0 ? `−${die.value}` : die.value),
    die.sides ? h('span', { class: 'die-sides' }, `d${die.sides}`) : null);
  }

  // Resultados individuais de cada dado.
  const dieList = (dice, testid) => RPG.ui.dom.h('ul', { class: 'dice-list', testid },
    RPG.ui.diceLogic.diceList(dice).map(dieChip));

  const ui = (RPG.ui = RPG.ui || {});
  (ui.components = ui.components || {}).dieList = dieList;
})(globalThis.RPG = globalThis.RPG || {});
