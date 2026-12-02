# Contratos entre módulos (v1.1)

Só o agente principal altera este arquivo. Se um contrato estiver errado ou incompleto, **não improvise em silêncio**: implemente a saída mais compatível e relate no resumo final.

Leitura obrigatória: `REQUISITOS.md`, `PLANO_TECNICO.md`, este arquivo, `REGRAS.md` e `SIMPLIFICACOES.md` (S-1 a S-49, todas aprovadas).

## 0. Convenções

### Posse de pastas
| Dono | Escreve em |
|---|---|
| Principal | `docs/CONTRATOS.md`, `docs/MIGRACAO.md`, `build.js`, `package.json`, `tests/helpers/` |
| 1 Regras | `docs/REGRAS.md`, `docs/SIMPLIFICACOES.md` |
| 2 Dados | `src/data/`, `src/store/`, `docs/MODELO_DE_DADOS.md`, `tests/data*.test.js`, `tests/store*.test.js` |
| 3 Personagem | `src/character/`, `tests/character*.test.js` |
| 4 Combate | `src/core/`, `src/combat/`, `tests/core*.test.js`, `tests/combat*.test.js`, `tests/fixtures/` |
| 5 Interface | `src/ui/`, `tests/ui*.test.js` |

### Formato de módulo
Sem dependências, sem `import`/`require` dentro de `src/`. Cada arquivo:

```js
(function (RPG) {
  'use strict';
  const rules = {};
  // ...
  (RPG.core = RPG.core || {}).rules = rules;
})(globalThis.RPG = globalThis.RPG || {});
```

- **Nenhum arquivo acessa outro módulo em tempo de carga**, só dentro de funções. Assim a ordem de concatenação não importa.
- `core`, `character`, `combat` e `store` não usam DOM, `window`, `document`, `Math.random` nem `Date.now` direto (rng e relógio são injetáveis; padrão em `core.rng` e `opts.now`).
- Funções de domínio são puras: **não mutam a entrada**; devolvem cópia (`structuredClone`).
- Recusas devolvem `{ ok:false, reason:'texto em português' }`. Nunca lançar exceção para jogada inválida; exceção só para erro de programação.
- Textos visíveis em português do Brasil; nome oficial em inglês em `name_en`.
- Dependência em um só sentido: `ui -> character/combat -> core -> data`; `store` é usado só por `ui`.
- Nenhum número de regra (dano, nível, alcance, CD, usos) fixo em `character`, `combat` ou `ui` quando ele puder vir de `RPG.data`. Constantes universais do SRD (1 quadrado = 5 pés, CD mínima de concentração 10 etc.) ficam em `core.rules.constants`.

### Testes e build
`npm test` (= `node --test "tests/**/*.test.js"`), `npm run build` gera `dist/index.html`.
Em testes: `const { loadRPG } = require('./helpers/load'); const RPG = loadRPG(); const db = RPG.store.seed();` Antes de `store.seed` existir, use `loadRPG().data`.
`loadRPG()` carrega `src/data/*.json` em `RPG.data[nomeDoArquivo]` e depois os `.js` de `core`, `store`, `character`, `combat` (`loadRPG({ui:true})` inclui `ui`).

### O objeto `db`
`db = { [tabela]: linha[] }` com **todas** as tabelas (catálogo + instância). Toda função de `character` e `combat` recebe `db`. IDs são strings em `snake_case`; chaves estrangeiras terminam em `_id`. Linhas de instância novas: id determinístico quando possível (`${character_id}:${chave}`).

## 1. Tabelas (um arquivo `src/data/<tabela>.json` por tabela, contendo um array)

Toda linha de **catálogo** tem `id` e `source: { page }` (página do PDF). Campo `automation`: `"full" | "partial" | "reference"` com `automation_note` quando não for `full` (skills, spells, feats, items).

### Catálogo
- **meta**: `{id, value}`. Ids obrigatórios: `attribution` (texto literal CC-BY-4.0 da p. 1), `compatibility` ("Compatível com 5E").
- **classes**: `{id, name, name_en, description, hit_die:10, primary_attributes:[], saving_throws:[], weapon_proficiencies:[], armor_training:[], skill_choices:{count, from:[]}, spellcasting:{ability}|null, progression_table:"class_levels", playable:bool}`. 12 classes; só `fighter` e `paladin` com `playable:true`.
- **subclasses**: `{id, class_id, name, name_en, description, required_level, spells_by_level:{"3":[spell_id]}}`. Ids `champion`, `oath_of_devotion`.
- **class_levels**: `{id:"fighter_5", class_id, level, proficiency_bonus, features:[skill_id], subclass_feature:bool, asi:bool, columns:{second_wind?, weapon_mastery?, channel_divinity?, prepared_spells?}, spell_slots:[n1,n2,n3,n4,n5]}`. Linhas 1-20 de `fighter` e `paladin`.
- **races**: `{id, name, name_en, description, creature_type, size, speed:30, darkvision, racial_traits:[skill_id], attribute_bonuses:{}, ancestries?:[{id, name, damage_type}]}`. Ids `human`, `dragonborn`, `orc`.
- **backgrounds**: `{id, name, name_en, description, ability_options:[], feat_id, feat_options?, skill_proficiencies:[], tool_proficiencies:[]}`. Ids `acolyte`, `soldier`.
- **skills** (habilidades de classe, subclasse, espécie e monstro; uma linha por habilidade, nunca por nível): `{id, name, name_en, description, class_id|null, subclass_id|null, race_id|null, required_level, action_type, trigger|null, damage:string|null, damage_dice:string|null, damage_type|null, range:number|null, area|null, save|null, resource:{key,cost}|null, grants_resource:Recurso|null, scaling:[{level, ...sobrescritas}], scaling_basis:"class"|"character", requirements:[string], effects:[Efeito], automation}`
  - `action_type`: `action | magic_action | bonus_action | reaction | no_action | passive | attack_replacement | triggered`
  - `area`: `[{shape:"cone"|"line"|"emanation"|"cube"|"sphere", size, width?}]`
  - `save`: `{ability, dc:"8 + con_mod + pb"|"spell_dc", on_success:"half"|"none"}`
  - `scaling`: aplica-se a entrada de maior `level` <= nível; suas chaves (`damage_dice`, `max`, `value`, `radius`) substituem as da habilidade/efeito.
  - Habilidades repetidas na tabela (ex.: Aumento de Atributo nos níveis 4, 6, 8…) são uma única linha, listada em várias `class_levels.features`.
- **Recurso**: `{key, name, max: number|"fórmula"|{column:"second_wind"}, recharge:{short: number|"all"|0, long:"all"|0}}` (quando o máximo muda por nível, usar `scaling:[{level, max}]`).
  - Chaves fixas: `second_wind, action_surge, indomitable, lay_on_hands, channel_divinity, paladin_smite_free, faithful_steed_free, holy_nimbus, breath_weapon, adrenaline_rush, relentless_endurance, draconic_flight, heroic_inspiration, magic_initiate_free, spell_slot_1 … spell_slot_5`.
- **spells**: `{id, name, name_en, description, spell_level, required_level, class_id, classes:[], school, casting_time:{type:"action"|"bonus_action"|"reaction"|"long", trigger:"melee_hit"|null}, range:number|"touch"|"self", components:[], duration:{rounds:number|null, concentration:bool, label}, targets:{kind:"self"|"ally"|"enemy"|"creature", count, per_slot}, attack:bool, save|null, material:{item_id, consumed:bool}|null, damage|null, damage_dice|null, damage_type|null, scaling:[{level, damage_dice}], effects:[Efeito], automation}`. `required_level` = menor nível de paladino que conjura o círculo. Incluir **toda** a lista do Paladino (as não automatizadas com `reference` e `effects:[]`) mais Sacred Flame e Guidance (e Divine Smite).
- **feats**: `{id, name, name_en, description, category:"origin"|"general"|"fighting_style"|"epic_boon", prerequisite:{level?, feature?, abilities?}|null, ability_increase:{options:[], amount, count, max}|null, repeatable:bool, effects:[Efeito], automation}`. Todos os talentos do SRD. `ability_score_improvement` usa `ability_increase:{options:[6 atributos], amount:2, count:1, max:20}` (aceita 2 em um ou 1 em dois).
- **items**: `{id, name, name_en, description, item_type:"weapon"|"armor"|"shield"|"potion"|"ring"|"wondrous"|"gear", rarity:"mundane"|"common"|"uncommon"|"rare"|"very_rare"|"legendary", weight, value (PO, null se não houver), magic_bonus:0, requires_attunement:bool, consumable:bool, effects:[Efeito], automation}`. Incluir `holy_symbol` e `holy_water` (materiais com custo, S-12). Itens de resistência têm uma linha por tipo (`potion_resistance_fire`, `ring_resistance_fire`, `armor_resistance_fire_chain_mail`). +1: pelo menos `longsword_plus1`, `greatsword_plus1`, `javelin_plus1`, `chain_mail_plus1`, `shield_plus1`.
- **weapons**: `{id:item_id, item_id, category:"simple"|"martial", kind:"melee"|"ranged", damage_dice, damage_type, properties:[], versatile_dice|null, range:{normal,long}|null, mastery}`. Todas as armas do SRD (também com linha para as versões +1).
- **armors**: `{id:item_id, item_id, category:"light"|"medium"|"heavy"|"shield", base_ac (escudo: bônus), dex_cap:null|0|2, strength_required|null, stealth_disadvantage, don}`.
- **weapon_masteries**: `{id, name, name_en, description}` ids `cleave, graze, nick, push, sap, slow, topple, vex`.
- **conditions**: `{id, name, name_en, description, effects:[texto]}` as 15, ids em inglês minúsculo.
- **damage_types**: `{id, name, name_en}`.
- **proficiencies**: `{id, name, name_en, type:"skill"|"weapon"|"armor"|"tool"|"save", ability?}`. As 18 perícias usam ids como `athletics`, `sleight_of_hand`.
- **levels**: `{id:"level_5", level, experience, proficiency_bonus}` (tabela de XP).
- **npc_templates**: `{id, name, name_en, base_monster, race_id, size, creature_type, abilities:{strength..charisma}, save_bonuses:{}, ac, ac_breakdown:[{label,value}], hp, hit_dice, speed, cr, xp, proficiency_bonus, darkvision, attacks:[{id, name, kind:"melee"|"ranged", item_id, attack_bonus, reach, range:{normal,long}|null, damage_dice, damage_bonus, damage_type, source}], traits:[skill_id], attacks_per_action, value_origins:{campo:"de onde veio (p. N)"}}`. Ids `orc_tough`, `orc_veteran`.
- **maps**: `{id, name, description, width, height, spawns:[{character_id, x, y}]}`; **map_cells**: `{id, map_id, x, y, terrain:"wall"|"difficult"|"half_cover"|"three_quarters_cover"}`. Mapa padrão `ruined_courtyard` (12 x 10) com parede que bloqueie linha de visão em algum ponto, cobertura, terreno difícil; jogadores à esquerda, Orc à direita, a no mínimo 7 quadrados.

### Instância (dados iniciais, persistidos)
- **characters**: `{id, name, race_id, class_id|null, subclass_id|null, background_id|null, npc_template_id|null, ancestry|null, level, experience, current_hp, max_hp, temp_hp, armor_class, initiative, movement_speed, proficiency_bonus, controller:"player"|"ai", status:"ok"|"unconscious"|"stable"|"dead", death_saves:{successes,failures}, portrait:null, in_default_encounter:bool, spell_swap_available:bool}`. Escolhas dos personagens de teste: tabela da S-30; valores esperados: S-31. Ids `pc_paladin`, `pc_fighter`, `npc_orc`, `npc_orc_veteran` (este com `in_default_encounter:false`). `max_hp`, `armor_class`, `initiative`, `movement_speed`, `proficiency_bonus` são cache de `derive`. NPC: `class_id:null`, `level:0`.
- **attributes**: `{id:character_id, character_id, strength, dexterity, constitution, intelligence, wisdom, charisma}` valores **já com o antecedente**; aumentos de talento vêm de `character_feats`.
- **character_skills**: `{id, character_id, skill_id, unlocked, equipped}`.
- **character_choices**: `{id, character_id, class_level, type:"fighting_style"|"subclass"|"feat"|"weapon_mastery"|"prepared_spells"|"skill", value}` (`value` string ou array).
- **character_proficiencies**: `{id, character_id, proficiency_id, origin}`.
- **character_feats**: `{id, character_id, feat_id, level, options:{abilities?:{strength:2}, cantrips?:[], spell_id?, skills?:[], spellcasting_ability?}}`.
- **character_spells**: `{id, character_id, spell_id, prepared, always_prepared, origin:"class"|"subclass"|"feat"|"feature", casting_ability|null, free_resource|null}`.
- **character_resources**: `{id, character_id, key, current, max}`.
- **character_inventory**: `{id, character_id, item_id, quantity, equipped, slot:"main_hand"|"off_hand"|"armor"|"shield"|"ring"|"cloak"|null, attuned}`.
- **combat_encounters** `{id, name, status, current_turn, current_round, map_id, state, updated_at}`, **combat_participants** `{id, encounter_id, character_id, initiative, position_x, position_y, current_hp, status}`, **combat_logs** `{id, encounter_id, character_id, round, action_type, action_description, dice_result, damage, timestamp}`, **participant_conditions** `{id, encounter_id, participant_id, condition_id, source_participant_id, expires}`, **active_effects** `{id, encounter_id, participant_id, key, source_participant_id, concentration, data, expires}`, **dice_rolls** `{id, encounter_id|null, character_id|null, context, expression, dice, modifier, total, timestamp}`: começam como `[]`.

## 2. Vocabulário de efeitos (`effects[]`)
`{ type, ...params }`. Fórmulas usam: `str_mod dex_mod con_mod int_mod wis_mod cha_mod pb level class_level spell_mod spell_dc slot_level`, números, `+ - *` e dados `NdM`.

| type | params | usado em |
|---|---|---|
| `heal` | `dice, bonus, target?` ; magia: `per_slot_dice` | Second Wind, Cure Wounds, poções |
| `temp_hp` | `value` | Adrenaline Rush |
| `temp_hp_each_turn` | `value` | Heroism |
| `dash` | | Adrenaline Rush |
| `extra_action` | `exclude:["magic"], per_turn:1` | Action Surge |
| `add_die_to_check` | `die, resource, refund_on_fail` | Tactical Mind |
| `move_after` | `trigger:"second_wind"\|"critical_hit", fraction, no_opportunity_attacks` | Tactical Shift, Remarkable Athlete |
| `advantage` | `on:"initiative"\|"check:athletics"\|"death_save"` | Remarkable Athlete, Survivor |
| `crit_range` | `value` | Champion |
| `attacks_per_action` | `value` | Extra Attack, Multiattack |
| `choice` | `choice:"fighting_style"\|"subclass"\|"feat"\|"epic_boon"\|"skill"\|"origin_feat"` | escolhas de nível/espécie |
| `weapon_mastery` | `column` | Weapon Mastery |
| `reroll_save` | `bonus` | Indomitable |
| `mastery_override` | `options:[]` | Tactical Master |
| `gain_inspiration` | `timing:"turn_start"\|"long_rest"` | Heroic Warrior, Resourceful |
| `advantage_after_miss` | | Studied Attacks |
| `death_save_crit_range` | `value` | Survivor |
| `regen` | `amount, timing:"turn_start", when:"bloodied_and_conscious"` | Survivor |
| `healing_pool` | `resource, cure:[{condition, cost}]` | Lay On Hands |
| `extend_cure` | `conditions:[], cost` | Restoring Touch |
| `grant_spell` | `spell_id, free_resource\|null` | Paladin's Smite, Faithful Steed |
| `weapon_imbue` | `attack_bonus, min, damage_type_option, duration_rounds` | Sacred Weapon |
| `save_condition` | `condition, targets, duration_rounds, ends_on_damage, one_of_move_action_bonus` | Abjure Foes |
| `aura` | `radius (pés), effect:{type,...}` ; radius `"protection"` = raio da Aura of Protection | auras |
| `aura_radius` | `value` | Aura Expansion |
| `aura_cover` | `cover:"half", trigger:"divine_smite"` | Smite of Protection |
| `nimbus` | `damage, damage_type, duration_rounds, advantage_vs:["fiend","undead"]` | Holy Nimbus |
| `extra_damage` | `dice, damage_type, on:"melee_weapon_or_unarmed_hit"\|"weapon_hit"\|"this_hit", per_slot_dice?, vs?:{creature_types:[], dice}` | Radiant Strikes, Divine Favor, smites |
| `ongoing_damage` | `dice, damage_type, per_slot_dice, save:{ability}, timing:"turn_start"` | Searing Smite |
| `grant_advantage_against` | | Shining Smite |
| `attackers_disadvantage` | `creature_types:[]` | Protection from Evil and Good |
| `bonus_die` | `die, applies_to:["attack","save"]` | Bless |
| `check_bonus_die` | `die` | Guidance |
| `command` | `options:["approach","flee","grovel","halt"]` | Command |
| `hp_max_increase` | `value, per_slot` | Aid |
| `remove_condition` | `conditions:[], count` | Lesser Restoration |
| `area_damage` | (usa `area`, `save`, `damage_dice` da linha) | Breath Weapon |
| `save_damage` | (usa `save`, `damage_dice` da linha); `ignore_cover:true` | Sacred Flame |
| `survive_at_1` | | Relentless Endurance |
| `pack_tactics` | `range` | Orc |
| `parry` | `ac_bonus` | Veterano |
| `ac_bonus` | `value, condition?:"wearing_armor"` | Defense, Shield of Faith, anel/manto |
| `save_bonus` | `value, min?` | anel/manto, auras |
| `attack_bonus` | `value, filter:"ranged_weapon"` | Archery |
| `damage_die_min` | `min, filter:"two_handed_melee"` | Great Weapon Fighting |
| `offhand_ability_damage` | | Two-Weapon Fighting |
| `savage_attacker` | | Savage Attacker |
| `miss_to_hit` | `once_per:"turn"` | Boon of Combat Prowess |
| `initiative_bonus` | `value` | Alert |
| `resistance` | `damage_type` (`"ancestry"` = tipo da ancestralidade), `duration_rounds?` | Dragonborn, itens |
| `condition_immunity` | `condition` | Heroism, auras |

Se precisar de um tipo que não está aqui, crie-o com nome descritivo e **relate no resumo**.

## 3. `core`
```
core.rng.seeded(seed, state?) -> { die(sides), getState() }          // estado serializável (número)
core.rng.scripted(valores)    -> { die(sides) }                      // testes; lança se esgotar ou valor > sides
core.dice.parse(expr, vars?)  -> { terms:[{count,sides,sign}], flat }
core.dice.roll(expr, {rng, vars, crit, minDie}) -> { expression, dice:[{sides,value,sign,raw?}], modifier, total }
core.dice.average(expr, vars?) -> number
core.dice.format(expr, vars?)  -> "1d10 + 3"
core.rules.constants
core.rules.abilityMod(score), proficiencyBonus(level), squares(pes)
core.rules.evalFormula(formula, vars) -> number                       // sem dados
core.rules.d20Test({kind:"attack"|"check"|"save"|"death"|"initiative", mod, dc, adv, dis, critRange, bonusDice:[{expr,label}], flat:[{value,label}], rng})
   -> { rolls:[], natural, mode:"normal"|"advantage"|"disadvantage", mod, bonus:[{label,value}], total, success, crit, autoMiss }
core.rules.applyDamage(target:{hp,max_hp,temp_hp,resistances,vulnerabilities,immunities}, parts:[{amount,type}], ctx?)
   -> { final, hp, temp_hp, overflow, steps:[{label,type,before,after}], events:[] }
core.rules.heal(target, amount) -> { hp, healed }
core.rules.concentrationDC(dano) -> number
```
Ataque: 1 natural sempre erra; 20 natural sempre acerta e é crítico; resultado dentro de `critRange` abaixo de 20 é crítico **somente se acertar**.

## 4. `character`
```
character.derive(charId, db) -> Ficha
character.checks.roll(charId, {kind:"check"|"save"|"attack", ability?, skill?, attackId?, dc?, adv?, dis?}, db, {rng}) -> { ok, result(d20Test), label }
character.checks.damage(charId, {attackId?|skillId?|spellId?|inventoryId?, slotLevel?, crit?, versatile?}, db, {rng}) -> { ok, reason?, label, rolls:[{expression, roll, damage_type}], total }
character.progression.preview(charId, db) -> { ok, reason?, level, hp_gain, gains:[{type,label,detail}], choices:[Escolha] }
character.progression.levelUp(charId, escolhas, db) -> { ok, reason?, db, gains }
character.progression.reset(charId, db) -> { ok, db }      // volta as linhas do personagem ao seed (RPG.data)
character.progression.restore(charId, db) -> { ok, db, log? }   // S-50: preparar para nova luta (NPC = reset)
character.progression.rest(charId, "short"|"long", db, {rng, hitDice?}) -> { ok, db, log:[] }
character.inventory.equip(charId, invId, db, {slot?}) / unequip(charId, invId, db) -> { ok, reason?, db }
character.inventory.attune(charId, invId, db) / unattune(...) -> { ok, reason?, db }   // S-42, máx. 3
character.progression.recover(charId, db, {rng}) -> { ok, reason?, db, log }   // S-25, estável: 1d4 h, 1 PV
character.inventory.add(charId, itemId, qty, db) / remove(charId, invId, qty, db) -> { ok, reason?, db }
character.inventory.use(charId, invId, db, {rng, targetId?}) -> { ok, reason?, db, log:[] }   // fora de combate
character.spells.options(charId, db) -> { limit, prepared:[], available:[] }
character.spells.setPrepared(charId, spellIds, db) -> { ok, reason?, db }
character.sync(charId, db) -> db      // recalcula caches, character_skills, recursos (preserva usos gastos), magias de juramento
```
`Escolha`: `{ id, type, label, count, required, options:[{id,label,description,recommended?,disabled?,reason?}], needsAbilities? }`.
`escolhas` (entrada de `levelUp`): `{ [escolha.id]: string | string[] | {feat_id, abilities?:{strength:1,...}, options?} }`.
`levelUp` não exige XP (é simulação), mas ajusta `experience` ao mínimo do novo nível. Nível máximo 20.

### Ficha (saída de `derive`)
```
{ id, name, controller, is_npc, level, experience, next_level_xp|null, cr|null, xp|null, portrait,
  race:{id,name}, class:{id,name,hit_die}|null, subclass:{id,name}|null, background:{id,name}|null, npc_template_id|null,
  creature_type, size, proficiency_bonus,
  abilities:{ strength:{score, mod, save, save_proficient}, ... },
  checks:{ athletics:{name, ability, mod, proficient, advantage}, ... 18 perícias },
  passive_perception,
  hp:{current, max, temp}, status, death_saves,
  ac:{value, breakdown:[{label,value}]},
  initiative:{mod, advantage, breakdown:[]},
  speed:{value (pés), squares, breakdown:[]},
  resistances:[], immunities:[], vulnerabilities:[], condition_immunities:[],
  attacks_per_action, crit_range,
  attacks:[{ id, inventory_id|null, item_id|null, name, kind:"melee"|"ranged"|"unarmed", ability, attack_bonus,
             damage:[{dice|null, bonus, type}], reach (pés), range:{normal,long}|null, thrown:bool, properties:[],
             mastery|null (só se o personagem pode usar), two_handed:bool, quantity|null, versatile_dice|null, breakdown:[] }],
  spellcasting:{ability, mod, save_dc, attack_bonus}|null,
  spells:[{ spell_id, name, name_en, spell_level, prepared, always_prepared, origin, free_resource|null,
            casting:{ability, mod, save_dc, attack_bonus}, castable, reason|null, damage_preview|null, automation }],
  slots:[{level, current, max}],
  resources:[{key, name, current, max, recharge}],
  skills:[{ skill_id, name, name_en, description, origin:"class"|"subclass"|"race"|"feat"|"monster", required_level, unlocked,
            locked_reason|null, action_type, damage_preview|null, damage_type|null, range|null, resource_key|null, requirements:[], automation, automation_note }],
  feats:[{feat_id, name, level, options, automation}],
  effects:[ {...efeito, origin_id, origin_name} ],     // todos os efeitos passivos e de habilidades desbloqueadas/talentos/itens equipados
  inventory:[{ inventory_id, item_id, name, name_en, description, item_type, rarity, quantity, equipped, slot, attuned, requires_attunement, weight, value, consumable, effects, automation, summary }],
  carried_weight, carrying_capacity, warnings:[] }
```
- `attacks` inclui sempre `unarmed`. Azagaia (arremesso) gera um ataque com `kind:"melee"` e `thrown:true`+`range` (o motor usa corpo a corpo se o alvo está no alcance, senão arremesso). `id` do ataque = `inventory_id` (monstro: id do ataque do template).
- `skills` lista as da classe, subclasse, espécie, **inclusive bloqueadas** com `locked_reason` ("Requer nível 5 de Guerreiro"). Para subclasse ainda não escolhida, listar as da subclasse do SRD daquela classe como bloqueadas.
- `castable` fora de combate considera preparo, nível e recursos.
- A CA não inclui efeitos temporários de combate (o motor soma).

### 4.1 Divisão entre `derive` e o motor (v1.1)
Para nada ser somado em dobro:

**`derive` já embute nos números** (o motor **não** reaplica): `ac_bonus` permanente (Defense, anel, manto, +1); `save_bonus` de itens em `abilities[].save`; `attack_bonus` filtrado (Archery) no ataque; `magic_bonus` no ataque e dano; `initiative_bonus` (Alert); `attacks_per_action`; `crit_range`; resistências e imunidades permanentes; vantagem permanente em iniciativa e Atletismo (`initiative.advantage`, `checks.athletics.advantage`); desvantagens por armadura; velocidade.

**O motor aplica** a partir de `sheet.effects`/`sheet.skills`: auras (inclusive no próprio Paladino), efeitos temporários, `extra_damage` (Radiant Strikes, Divine Favor), `damage_die_min`, `savage_attacker`, `offhand_ability_damage`, `advantage` em `death_save`, `death_save_crit_range`, `regen`, `gain_inspiration` de início de turno, `advantage_after_miss`, `miss_to_hit`, `pack_tactics`, `parry`, reações e gatilhos.

Regras de formato:
- `sheet.effects[i]` = efeito já **escalado** pelo nível e com `"ancestry"` resolvido, mais `origin_id`, `origin_name`, `origin_type:"skill"|"feat"|"item"|"monster"`. Só habilidades desbloqueadas, talentos que o personagem tem e itens equipados (e sintonizados quando exigido). Nenhuma fonte aparece duas vezes (talento vem de `character_feats`, não de `character_choices`).
- `sheet.skills[i]` traz `damage_dice`, `damage_type`, `area`, `save` e `effects` já escalados/resolvidos.
- `sheet.resources` contém **todos** os recursos, inclusive `spell_slot_N`; `sheet.slots` é só uma visão dos espaços.
- `sheet.inventory` contém tudo que o personagem carrega.
- `character` lê catálogo e instância do `db`; `combat` lê o catálogo de `RPG.data` (o estado de combate não carrega o catálogo).
- Magia: o motor lê a linha da magia no catálogo e aplica o escalonamento (truque pelo nível do personagem; círculo superior por `per_slot_dice`/`per_slot`), usando `sheet.spells[i].casting`.

## 5. `combat`
```
combat.engine.start({id?, name, map_id, participants:[{character_id, team:"players"|"enemies", x?, y?}], options?:{npcPotion:"auto"|"start"|"never", master?:boolean}}, db, {seed?, rng?, now?}) -> { ok, reason?, state, events, pending }
// npcPotion (padrão "auto", S-14): "start" = o NPC começa já sob efeito da poção, que é consumida
// master (padrão false, S-53): true = modo mestre; combat.ai.next(state) devolve sempre null e a interface entrega a vez de todos ao usuário. O motor não muda: participant.controller continua valendo para a ordem de iniciativa (S-3). state.options.master fica salvo no estado.
combat.engine.legalActions(state, participantId) -> Acao[]
combat.engine.dispatch(state, intent, {rng?, now?}) -> { ok, reason?, state, events, pending }
combat.engine.current(state) -> participantId
combat.engine.finish(state, db) -> db            // grava HP, status, recursos e inventário nos personagens; atualiza XP na vitória
combat.persist.toTables(state) -> { combat_encounters:[linha], combat_participants, combat_logs, participant_conditions, active_effects, dice_rolls }
combat.grid.distance(a,b) -> pés (diagonal = 5)
combat.grid.reachable(state, pid) -> [{x,y,cost,path:[{x,y}]}]      // só destinos onde pode terminar
combat.grid.lineOfSight(state, a, b) -> bool
combat.grid.cover(state, attackerPid|ponto, targetPid) -> "none"|"half"|"three_quarters"|"total"
combat.grid.areaCells(state, origem, {shape,size,width}, direcao:{x,y}) -> [{x,y}]
combat.ai.next(state) -> intent|null            // turno ou decisão pendente de participante controlado por "ai"
```
`participantId` = `character_id`. O estado é **100% serializável em JSON** (o RNG guarda `state.rng={seed,state}`); um combate recarregado continua igual.

```
state = { version:1, id, name, map:{id,width,height,cells:[]}, status:"active"|"victory"|"defeat", round, turnIndex, order:[pid],
  participants:{ pid:{ id, character_id, name, team, controller, x, y, sheet:Ficha, hp, max_hp, temp_hp,
      status:"ok"|"unconscious"|"stable"|"dead"|"fled", death_saves, initiative:{total,natural},
      conditions:[{id, source_pid|null, expires|null, data?}], effects:[{id, key, name, source_pid, concentration, data, expires}],
      resources:{key:{current,max,name}}, inventory:[...], concentration:effectId|null,
      turn:{ movement_used, movement_max, action_available, extra_actions, bonus_available, reaction_available, attacks_remaining, ... } } },
  log:[{id, round, pid|null, action_type, text, dice_result|null, damage|null, timestamp}],
  rolls:[{id, pid, context, expression, dice, modifier, total, timestamp}],
  pending:null | { id, type, pid, prompt, options:[{id,label,description?}], context },
  rng:{seed,state} }
```
`events`: `[{type, pid, targetId?, text, ...}]` com os mesmos textos do log.

### Intenções
```
{type:"move", pid, to:{x,y}}
{type:"attack", pid, attackId, targetId, mode?:"melee"|"thrown", versatile?, damageType?}
{type:"unarmed", pid, targetId, mode:"damage"|"grapple"|"shove_push"|"shove_prone"}
{type:"cast", pid, spellId, slotLevel?|free:true, targets:[pid], option?}
{type:"use_skill", pid, skillId, targets?:[pid], options?:{amount?, cure?:[], shape?, direction?:{x,y}, attackId?, damageType?}}
{type:"use_item", pid, inventoryId, targetId?}
{type:"dash"|"disengage"|"dodge"|"stand_up"|"escape_grapple"|"drop_concentration"|"end_turn", pid}
{type:"stabilize", pid, targetId}
{type:"resolve", pid, decisionId, choice, data?}
```
`Acao` (de `legalActions`): `{ id, type, group:"attack"|"magic"|"skill"|"item"|"basic"|"movement"|"turn", label, description, cost:"action"|"attack"|"bonus_action"|"reaction"|"free"|"movement"|"none", enabled, reason|null, targeting:{ kind:"none"|"creature"|"cell"|"area", count, range, validTargets:[pid], invalidTargets:[{pid,reason}], shapes?:[] }, slotOptions?:[], optionList?:[{id,label}], intent:{...base} }`.
- A UI monta a intenção copiando `intent` e preenchendo alvo/opções; nunca decide regra.
- Ações desabilitadas aparecem com `reason`. Habilidades/magias `reference` não aparecem.
- Prévia de área: a UI chama `combat.grid.areaCells`.

### Decisões pendentes (`pending.type`)
`initiative_tie (S-3), knockout (S-24), opportunity_attack, on_hit (smites), heroic_inspiration, tactical_mind, indomitable, relentless_endurance, mastery (Tactical Master / Cleave), combat_prowess, move_after, parry`. Enquanto há pendência, só `resolve` é aceito. Opções sempre incluem `{id:"skip"}` quando a regra permite recusar. Efeitos obrigatórios ou sem desvantagem (Savage Attacker: usar o maior; Graze) são automáticos e registrados no log.

### IA
Segue `SIMPLIFICACOES.md` / plano §8. `ai.next` nunca devolve intenção recusada pelo motor; no pior caso `end_turn`.

## 6. `store`
```
store.seed() -> db                                    // cópia profunda de RPG.data (com character.sync se existir)
store.createRepository(adapter) -> repo
repo.load() -> Promise<db>                            // catálogo de RPG.data + instância salva (ou seed)
repo.list(tabela, filtro?) / get(tabela,id) / put(tabela,linha) / remove(tabela,id) -> Promise
repo.commit(db) -> Promise                            // salva só as tabelas de instância
repo.export() -> Promise<string> ; repo.import(texto) -> Promise<{ok,reason?,db?}> ; repo.reset() -> Promise<db>
store.localStorageAdapter(storage, chave) ; store.memoryAdapter()   // { read():Promise<string|null>, write(texto), clear() }
store.migrations                                      // versão do esquema salvo (schema_version = 1)
```
Importação inválida é recusada sem apagar o estado atual. Falha do `localStorage` (cheio, bloqueado) não derruba o app: `commit` devolve `{ok:false, reason}`.

## 7. `ui`
- `src/ui/*.css` e `src/ui/**/*.js` são embutidos pelo build. O HTML base tem `<div id="app"></div>`. Inicialização: `RPG.ui.app.start(elemento)`, chamada pelo build após `DOMContentLoaded`.
- Rotas por hash: `#/dashboard, #/personagens, #/ficha/:id, #/habilidades/:id, #/magias/:id, #/inventario/:id, #/combate, #/progressao/:id`. Rolador de dados acessível em todas.
- `?seed=123` na URL fixa a semente dos combates (QA).
- A UI não calcula regra: usa `derive`, `legalActions`, `reachable`, `preview` etc.
- Todo controle interativo tem `data-testid` estável. Nenhum botão sem ação; desabilitado mostra o motivo.
- Texto dinâmico (nomes, importação) sempre via `textContent` ou escape.
- A tela mostra a atribuição de `meta.attribution`. Nome do app: "RPG Interativo — compatível com 5E". Sem marca ou arte da Wizards.
- Sem recursos externos (fontes, imagens, CDNs).
