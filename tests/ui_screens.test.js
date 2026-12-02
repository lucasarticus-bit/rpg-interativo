'use strict';
// Telas ligadas aos modulos de personagem (ficha, habilidades, magias, inventario, progressao).
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot, audit, tick, FULL, consoleErrors } = require('./ui_dom.test.js');

const store = (app) => app.RPG.ui.app.store();
const saved = (app) => app.saved().tables;
const row = (app, id) => saved(app).characters.find((c) => c.id === id);

test('ficha: valores, testes com CD, vantagem e dano crítico', async () => {
  const app = await boot({ search: '?seed=5' }, FULL);
  await app.go('#/ficha/pc_paladin');
  audit(app, 'ficha');
  assert.equal(app.get('sheet-ac').textContent.includes('18'), true);
  assert.match(app.get('sheet-ac').parentNode.textContent, /Cota de malha/);
  assert.equal(app.get('ability-mod-strength').textContent, '+2');
  assert.equal(app.get('ability-save-charisma').textContent, '+5');
  assert.equal(app.get('skill-mod-athletics').textContent, '+4');

  await app.type('sheet-dc', '10');
  await app.click('sheet-mode-advantage');
  await app.click('roll-check-strength');
  const total = app.get('roll-total').textContent;
  const first = saved(app).dice_rolls.at(-1);
  assert.equal(String(first.total), total);
  assert.equal(first.dice.length, 2);
  assert.equal(first.dice.filter((d) => d.dropped).length, 1);
  assert.match(first.context, /Teste de Força/);
  assert.match(app.get('roll-badges').textContent, /Vantagem/);
  assert.match(app.get('roll-badges').textContent, /Sucesso|Falha/);
  audit(app, 'resultado');

  await app.click('sheet-mode-normal');
  await app.click('roll-attack-pc_paladin:longsword');
  assert.match(app.get('roll-title').textContent, /Ataque: Espada longa/);
  await app.click('roll-follow');
  assert.match(app.get('roll-title').textContent, /Dano: Espada longa/);
  await app.click('roll-crit-pc_paladin:longsword');
  assert.match(app.get('roll-title').textContent, /crítico/);
  assert.match(saved(app).dice_rolls.at(-1).expression, /2d8/);
  assert.equal(app.get('attack-versatile-pc_paladin:longsword').disabled, true);

  await app.type('sheet-dc', 'abc');
  await app.click('roll-check-dexterity');
  assert.match(app.get('toast-error').textContent, /número inteiro/);
  assert.deepEqual(consoleErrors, []);
});

test('ficha: descansos, estável e personagem inconsciente', async () => {
  const app = await boot({ search: '?seed=5' }, FULL);
  await app.go('#/ficha/pc_fighter');
  assert.equal(app.get('rest-recover').disabled, true);
  assert.match(app.get('rest-recover-reason').textContent, /estável/);
  await store(app).update((db) => {
    const fighter = db.characters.find((c) => c.id === 'pc_fighter');
    fighter.current_hp = 4;
    db.character_resources.find((r) => r.id === 'pc_fighter:second_wind').current = 0;
  });
  await tick();
  await app.type('rest-hit-dice', '1');
  await app.click('rest-short');
  assert.match(app.get('rest-log').textContent, /Dado de Vida/);
  assert.equal(row(app, 'pc_fighter').current_hp > 4, true);
  assert.equal(saved(app).character_resources.find((r) => r.id === 'pc_fighter:second_wind').current, 1);
  await app.click('rest-long');
  assert.equal(row(app, 'pc_fighter').current_hp, 12);

  await store(app).update((db) => {
    const fighter = db.characters.find((c) => c.id === 'pc_fighter');
    Object.assign(fighter, { current_hp: 0, status: 'stable' });
  });
  await tick();
  assert.equal(app.get('roll-check-strength').disabled, true);
  assert.match(app.get('roll-lock').textContent, /inconsciente/);
  assert.equal(app.get('roll-save-wisdom').disabled, false);
  assert.equal(app.get('roll-save-strength').disabled, true);
  audit(app, 'ficha estável');
  await app.click('rest-recover');
  assert.equal(row(app, 'pc_fighter').status, 'ok');
  assert.equal(row(app, 'pc_fighter').current_hp, 1);
});

test('NPCs têm ficha, habilidades e inventário sem erros', async () => {
  const app = await boot({}, FULL);
  for (const id of ['npc_orc', 'npc_orc_veteran']) {
    for (const name of ['ficha', 'habilidades', 'magias', 'inventario', 'progressao']) {
      await app.go(`#/${name}/${id}`);
      assert.equal(app.find('view-error'), null, `${name}/${id}`);
      assert.equal(app.find('sheet-error'), null, `${name}/${id}`);
      audit(app, `${name}/${id}`);
    }
  }
  assert.match(app.get('progress-blocked').textContent, /Monstros não sobem de nível/);
});

test('habilidades: bloqueadas com motivo, botão de dano só onde há dado e catálogo', async () => {
  const app = await boot({ search: '?seed=2' }, FULL);
  await app.go('#/habilidades/pc_fighter');
  assert.match(app.get('feature-locked-action_surge').textContent, /Requer nível 2 de Guerreiro/);
  assert.ok(app.get('feature-action_surge').classList.contains('is-locked'));
  assert.equal(app.find('feature-damage-action_surge'), null);
  assert.ok(app.find('feature-damage-breath_weapon'));
  assert.equal(app.find('feature-crit-breath_weapon'), null);
  assert.ok(app.find('feature-heal-second_wind'));
  assert.match(app.get('feature-breath_weapon').textContent, /1d10 \(Fogo\)/);
  await app.click('feature-damage-breath_weapon');
  assert.match(app.get('roll-title').textContent, /Sopro Dracônico/);
  await app.click('feature-heal-second_wind');
  assert.match(app.get('roll-title').textContent, /Cura/);
  await app.click('feature-filter-locked');
  assert.equal(app.find('feature-second_wind'), null);
  assert.ok(app.find('feature-action_surge'));
  await app.click('feature-source-paladin');
  assert.ok(app.find('feature-aura_of_protection'));
  audit(app, 'catalogo');
});

test('magias: cartões, rolagens, espaços e preparação com troca', async () => {
  const app = await boot({ search: '?seed=4' }, FULL);
  await app.go('#/magias/pc_paladin');
  audit(app, 'magias');
  assert.match(app.get('spell-slots').textContent, /2\/2/);
  assert.match(app.get('spell-state-searing_smite').textContent, /Pode ser conjurada/);
  await app.click('spell-damage-sacred_flame');
  assert.match(app.get('roll-title').textContent, /Chama Sagrada/);
  await app.click('spell-damage-searing_smite');
  assert.match(app.get('roll-title').textContent, /Destruição Cauterizante/);
  assert.equal(app.find('spell-damage-bless'), null);
  assert.equal(app.get('prepare-save').disabled, true);
  assert.match(app.get('prepare-save-reason').textContent, /Nenhuma alteração/);

  // Trocar sem Descanso Longo: o motor recusa e o motivo aparece.
  await app.click('prepare-heroism');
  app.get('prepare-heroism').checked = false;
  app.get('prepare-heroism').dispatch('change');
  await tick();
  app.get('prepare-cure_wounds').checked = true;
  app.get('prepare-cure_wounds').dispatch('change');
  await tick();
  assert.equal(app.get('prepare-save').disabled, true);
  assert.match(app.get('prepare-save-reason').textContent, /Descanso Longo/);

  await store(app).update((db) => { db.characters.find((c) => c.id === 'pc_paladin').spell_swap_available = true; });
  await tick();
  assert.equal(app.get('prepare-save').disabled, false);
  await app.click('prepare-save');
  const ids = saved(app).character_spells.filter((s) => s.character_id === 'pc_paladin').map((s) => s.spell_id);
  assert.ok(ids.includes('cure_wounds') && !ids.includes('heroism'));
  await app.click('spell-heal-cure_wounds');
  assert.match(app.get('roll-title').textContent, /Cura/);
  await app.go('#/magias/pc_fighter');
  assert.ok(app.find('spell-none'));
});

test('inventário: equipar, impacto na CA, adicionar, remover, sintonizar e usar', async () => {
  const app = await boot({ search: '?seed=6' }, FULL);
  await app.go('#/inventario/pc_paladin');
  audit(app, 'inventario');
  assert.equal(app.get('inventory-ac').textContent.includes('18'), true);
  await app.click('unequip-pc_paladin:shield');
  assert.match(app.get('inventory-impact').textContent, /Classe de Armadura: 18 → 16/);
  assert.match(app.get('inventory-ac').textContent, /16/);
  assert.equal(app.get('equip-pc_paladin:longsword-off_hand').disabled, false);
  await app.click('equip-pc_paladin:shield-shield');
  assert.match(app.get('inventory-impact').textContent, /18/);
  // Espada na mao secundaria ocupada pelo escudo: recusa com motivo.
  assert.equal(app.get('equip-pc_paladin:javelin-off_hand').disabled, true);
  assert.match(app.get('equip-pc_paladin:javelin-off_hand-reason').textContent, /ocupada/);

  await app.type('catalog-search', 'protecao');
  assert.ok(app.find('add-ring_of_protection'));
  await app.type('catalog-qty', '2');
  await app.click('add-ring_of_protection');
  const ring = saved(app).character_inventory.find((r) => r.item_id === 'ring_of_protection');
  assert.equal(ring.quantity, 2);
  await app.go('#/inventario/pc_paladin');
  await app.click(`attune-${ring.id}`);
  assert.equal(saved(app).character_inventory.find((r) => r.id === ring.id).attuned, true);
  await app.click(`equip-${ring.id}-ring`);
  assert.match(app.get('inventory-impact').textContent, /Resistência/);
  const equipped = saved(app).character_inventory.find((r) => r.item_id === 'ring_of_protection' && r.equipped);
  assert.ok(equipped);

  await app.type('catalog-qty', '1');
  await app.type('catalog-search', 'cura');
  await app.click('add-potion_healing');
  await store(app).update((db) => { db.characters.find((c) => c.id === 'pc_paladin').current_hp = 3; });
  await tick();
  const potion = saved(app).character_inventory.find((r) => r.item_id === 'potion_healing');
  await app.click(`use-${potion.id}`);
  assert.equal(row(app, 'pc_paladin').current_hp > 3, true);
  assert.equal(saved(app).character_inventory.some((r) => r.item_id === 'potion_healing'), false);

  await app.type('remove-qty-pc_paladin:javelin', '2');
  await app.click('remove-pc_paladin:javelin');
  await app.click('confirm-remove-ok');
  assert.equal(saved(app).character_inventory.find((r) => r.id === 'pc_paladin:javelin').quantity, 4);
  await app.type('remove-qty-pc_paladin:javelin', '99');
  await app.click('remove-pc_paladin:javelin');
  assert.match(app.get('toast-error').textContent, /Só há/);
  assert.deepEqual(consoleErrors, []);
});

test('progressão: tabela, escolhas, subida até o nível 20 e reinício', async () => {
  const app = await boot({}, FULL);
  await app.go('#/progressao/pc_paladin');
  audit(app, 'progressao');
  assert.ok(app.get('class-level-1').classList.contains('is-current'));
  assert.equal(app.body.querySelectorAll('tr').length, 21);
  assert.equal(app.get('progress-confirm').disabled, true);
  assert.match(app.get('progress-confirm-reason').textContent, /Falta escolher/);
  assert.match(app.get('progress-preview').textContent, /Pontos de Vida máximos/);

  const RPG = app.RPG;
  for (let level = 2; level <= 20; level += 1) {
    const plan = RPG.character.progression.preview('pc_paladin', store(app).db());
    for (const choice of plan.choices.filter((c) => c.required)) {
      const prefix = `choice-${choice.id}`;
      if (['feat', 'epic_boon', 'origin_feat'].includes(choice.type)) {
        const feat = choice.options.find((o) => o.id === 'ability_score_improvement' && !o.disabled)
          || choice.options.find((o) => !o.disabled && !(o.fields || []).length);
        app.get(`${prefix}-feat`).value = feat.id;
        app.get(`${prefix}-feat`).dispatch('change');
        await tick();
        let left = feat.ability_increase ? feat.ability_increase.total : 0;
        for (const ability of feat.ability_increase ? feat.ability_increase.options : []) {
          if (!left || ability.disabled) continue;
          const take = Math.min(left, feat.ability_increase.amount, feat.ability_increase.max - ability.score);
          if (take <= 0) continue;
          await app.type(`${prefix}-ability-${ability.id}`, String(take));
          left -= take;
        }
      } else {
        for (let i = 0; i < choice.count; i += 1) {
          const input = app.body.all().find((e) => e.tagName === 'input'
            && (e.getAttribute('data-testid') || '').startsWith(`${prefix}-`) && !e.disabled && !e.checked
            && !e.getAttribute('data-testid').endsWith('-keep') && !e.getAttribute('data-testid').endsWith('-contagem'));
          input.checked = true;
          input.dispatch('change');
          await tick();
        }
      }
    }
    assert.equal(app.get('progress-confirm').disabled, false, `nivel ${level}: ${(app.find('progress-confirm-reason') || {}).textContent}`);
    await app.click('progress-confirm');
    assert.equal(row(app, 'pc_paladin').level, level);
  }
  assert.match(app.get('progress-blocked').textContent, /nível máximo/);
  assert.ok(app.find('progress-applied'));
  assert.equal(app.get('progress-xp').textContent.length > 0, true);
  await app.go('#/habilidades/pc_paladin');
  assert.equal(app.find('feature-locked-aura_of_protection'), null);
  await app.go('#/progressao/pc_paladin');
  await app.click('progress-reset-button');
  await app.click('confirm-character-reset-ok');
  assert.equal(row(app, 'pc_paladin').level, 1);
  assert.deepEqual(consoleErrors, []);
});

test('feats com campos extras: Iniciado em Magia filtra magias pela lista escolhida', async () => {
  const app = await boot({}, FULL);
  const RPG = app.RPG;
  let db = store(app).db();
  // Leva o Guerreiro ao nivel 4 pelo dominio e abre a escolha de talento na tela.
  for (let level = 2; level <= 3; level += 1) {
    const plan = RPG.character.progression.preview('pc_fighter', db);
    const picks = {};
    for (const c of plan.choices.filter((x) => x.required)) picks[c.id] = c.options.filter((o) => !o.disabled).slice(0, c.count).map((o) => o.id);
    db = RPG.character.progression.levelUp('pc_fighter', picks, db).db;
  }
  await store(app).replace(db);
  await app.go('#/progressao/pc_fighter');
  app.get('choice-feat-feat').value = 'magic_initiate';
  app.get('choice-feat-feat').dispatch('change');
  await tick();
  assert.match(app.get('choice-feat-chosen').textContent, /Iniciado em Magia/);
  assert.match(app.body.textContent, /Escolha primeiro a lista de magias/);
  const list = app.body.all().find((e) => e.tagName === 'input'
    && (e.getAttribute('data-testid') || '').startsWith('choice-feat-field-spell_list-') && !e.disabled);
  assert.ok(list, 'lista de magias disponivel');
  list.checked = true;
  list.dispatch('change');
  await tick();
  const cantrips = app.body.all().filter((e) => (e.getAttribute('data-testid') || '').startsWith('choice-feat-field-cantrips-')
    && e.tagName === 'input');
  assert.ok(cantrips.length > 0);
  // Truques e magia so listam o que pertence a lista escolhida (Clerigo).
  const spells = app.body.all().filter((e) => e.tagName === 'input'
    && (e.getAttribute('data-testid') || '').startsWith('choice-feat-field-spell_id-'));
  assert.ok(spells.length > 0 && spells.length <= app.RPG.data.spells.filter((x) => x.spell_level === 1 && x.classes.includes('cleric')).length);
  assert.deepEqual(app.body.all().filter((e) => (e.getAttribute('data-testid') || '').startsWith('choice-feat-field-cantrips-') && e.tagName === 'input').map((e) => e.getAttribute('data-testid').replace('choice-feat-field-cantrips-', '')).filter((id) => !app.RPG.data.spells.find((x) => x.id === id).classes.includes('cleric')), []);
  assert.equal(app.get('progress-confirm').disabled, true);
});

test('com combate ativo, inventário, descanso e nível ficam bloqueados com motivo', async () => {
  const app = await boot({ search: '?seed=9' }, FULL);
  const RPG = app.RPG;
  const started = RPG.combat.engine.start({
    name: 'bloqueio', map_id: 'ruined_courtyard',
    participants: [{ character_id: 'pc_paladin', team: 'players' }, { character_id: 'npc_orc', team: 'enemies' }],
  }, store(app).db(), { seed: 1 });
  await RPG.ui.combatSession.save(store(app), started.state);
  await app.go('#/inventario/pc_paladin');
  assert.match(app.get('combat-lock').textContent, /combate ativo/);
  assert.equal(app.get('unequip-pc_paladin:shield').disabled, true);
  await app.type('catalog-search', 'protecao');
  assert.equal(app.get('add-ring_of_protection').disabled, true);
  audit(app, 'bloqueio inventario');
  await app.go('#/ficha/pc_paladin');
  assert.equal(app.get('rest-long').disabled, true);
  await app.go('#/progressao/pc_paladin');
  assert.equal(app.get('progress-confirm').disabled, true);
  assert.equal(app.get('progress-reset-button').disabled, true);
  await app.go('#/inventario/pc_fighter');
  assert.equal(app.find('combat-lock'), null);
  assert.equal(app.get('unequip-pc_fighter:chain_mail') ? app.get('unequip-pc_fighter:chain_mail').disabled : false, false);
});
