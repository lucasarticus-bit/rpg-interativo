# Modelo de dados

Complemento de `CONTRATOS.md`. Descreve o que está em `src/data/` e `src/store/` e como levar para Postgres/Supabase.

## 1. Visão geral

- Um arquivo `src/data/<tabela>.json` por tabela, contendo um array. Em execução: `RPG.data[tabela]`.
- `db = { [tabela]: linha[] }`. A lista canônica está em `RPG.store.tables.catalog` e `.instance`.
- **Catálogo**: somente leitura, vem do build, toda linha tem `id` e `source: { page }` (página do SRD 5.2.1).
- **Instância**: estado do jogo; é a única parte salva.
- Ids são texto em `snake_case`. Chaves estrangeiras terminam em `_id`. Ids de instância: `character_id:chave` (ex.: `pc_paladin:lay_on_hands`).
- Textos em português; nome oficial em `name_en`.

| Grupo | Tabelas |
|---|---|
| Catálogo (20) | meta, classes, subclasses, class_levels, levels, races, backgrounds, proficiencies, damage_types, weapon_masteries, conditions, skills, feats, spells, items, weapons, armors, npc_templates, maps, map_cells |
| Instância (15) | characters, attributes, character_skills, character_choices, character_proficiencies, character_feats, character_spells, character_resources, character_inventory, combat_encounters, combat_participants, combat_logs, participant_conditions, active_effects, dice_rolls |

`maps.source`, `map_cells.source` e parte dos textos de `npc_templates` apontam para a regra usada; o desenho do mapa e a composição do Orc são criação do projeto (S-45, S-47).

## 2. Diagrama de relacionamentos

```mermaid
erDiagram
  classes ||--o{ subclasses : "tem"
  classes ||--o{ class_levels : "progressao"
  classes ||--o{ skills : "class_id"
  subclasses ||--o{ skills : "subclass_id"
  races ||--o{ skills : "race_id"
  class_levels }o--o{ skills : "features"
  feats ||--o{ backgrounds : "feat_id"
  items ||--o| weapons : "1 para 1"
  items ||--o| armors : "1 para 1"
  weapon_masteries ||--o{ weapons : "mastery"
  damage_types ||--o{ weapons : "damage_type"
  items ||--o{ spells : "material.item_id"
  races ||--o{ npc_templates : "race_id"
  npc_templates }o--o{ skills : "traits"
  maps ||--o{ map_cells : "map_id"

  races ||--o{ characters : "race_id"
  classes |o--o{ characters : "class_id"
  subclasses |o--o{ characters : "subclass_id"
  backgrounds |o--o{ characters : "background_id"
  npc_templates |o--o{ characters : "npc_template_id"
  characters ||--|| attributes : "1 para 1"
  characters ||--o{ character_skills : ""
  skills ||--o{ character_skills : ""
  characters ||--o{ character_choices : ""
  characters ||--o{ character_proficiencies : ""
  proficiencies ||--o{ character_proficiencies : ""
  characters ||--o{ character_feats : ""
  feats ||--o{ character_feats : ""
  characters ||--o{ character_spells : ""
  spells ||--o{ character_spells : ""
  characters ||--o{ character_resources : ""
  characters ||--o{ character_inventory : ""
  items ||--o{ character_inventory : ""

  maps ||--o{ combat_encounters : "map_id"
  combat_encounters ||--o{ combat_participants : ""
  characters ||--o{ combat_participants : ""
  combat_encounters ||--o{ combat_logs : ""
  combat_encounters ||--o{ participant_conditions : ""
  conditions ||--o{ participant_conditions : ""
  combat_encounters ||--o{ active_effects : ""
  combat_encounters |o--o{ dice_rolls : ""
```

## 3. Catálogo: campos

`?` indica campo que pode ser `null` ou estar ausente. Todas as tabelas têm `id: texto (PK)` e `source: {page: 1..364}`.

| Tabela | Campos (além de id e source) |
|---|---|
| meta | value |
| classes | name, name_en, description, hit_die:int, primary_attributes[], primary_mode:"any"\|"all", saving_throws[], weapon_proficiencies[] (FK proficiencies), armor_training[] (FK proficiencies), skill_choices{count, from[]}, spellcasting?{ability}, progression_table, playable:bool |
| subclasses | class_id (FK), name, name_en, description, required_level, spells_by_level{"3":[spell_id]} |
| class_levels | class_id (FK), level 1..20, proficiency_bonus, features[] (FK skills), subclass_feature:bool, asi:bool, columns{second_wind?, weapon_mastery?, channel_divinity?, prepared_spells?}, spell_slots[5] |
| levels | level, experience, proficiency_bonus |
| races | name, name_en, description, creature_type, size, size_options[], speed (ft), darkvision (ft), racial_traits[] (FK skills), attribute_bonuses{} (sempre vazio), ancestries?[{id, name, name_en, damage_type}] |
| backgrounds | name, name_en, description, ability_options[], feat_id (FK), feat_options?, skill_proficiencies[], tool_proficiencies[] |
| proficiencies | name, name_en, type:"skill"\|"weapon"\|"armor"\|"tool"\|"save", ability? |
| damage_types | name, name_en |
| weapon_masteries | name, name_en, description, params{} |
| conditions | name, name_en, description, effects[texto] |
| skills | name, name_en, description, class_id?, subclass_id?, race_id?, required_level 0..20, action_type, trigger?, damage?, damage_dice?, damage_type?, range? (ft), area?[{shape,size,width?}], save?{ability,dc,on_success}, resource?{key,cost}, grants_resource?{key,name,max,recharge{short,long},scaling?,restore_with?}, scaling[], scaling_basis, requirements[], effects[], automation, automation_note? |
| feats | name, name_en, description, category, prerequisite?{level?, feature?, abilities?, abilities_mode?}, ability_increase?{options[],amount,count,max}, repeatable, effects[], grants_resource?, options?, automation, automation_note? |
| spells | name, name_en, description, spell_level 0..5, required_level, class_id, classes[], school, casting_time{type, trigger?, label?}, range (número, "touch", "self"), components[], duration{rounds?, concentration, label}, targets{kind,count,per_slot}, attack, save?, material?{item_id, consumed}, material_note?, damage?, damage_dice?, damage_type?, scaling[], scaling_basis?, effects[], ritual, automation, automation_note? |
| items | name, name_en, description, item_type, rarity, weight? (lb), value? (PO), magic_bonus, requires_attunement, consumable, effects[], automation, automation_note?, action_type?, range?, duration_hours?, uses?, bundle_size?, slot? |
| weapons | item_id (= id, FK items), base_item_id (FK weapons), category, kind, damage_dice, damage_type, properties[], versatile_dice?, range?{normal,long}, mastery (FK), ammunition_item_id? (FK items) |
| armors | item_id (= id, FK items), category, base_ac (escudo: bônus), dex_cap? (null sem limite, 2, 0), strength_required?, speed_penalty, stealth_disadvantage, don (texto), don_minutes, doff_minutes, don_action? |
| npc_templates | name, name_en, base_monster, race_id, size, creature_type, abilities{}, save_bonuses{}, skill_bonuses{}, passive_perception, ac, ac_breakdown[], hp, hit_dice, speed, initiative_bonus, cr (texto: "1/2"), xp, proficiency_bonus, darkvision, attacks[{id, name, name_en, kind, item_id, attack_bonus, reach, range?, thrown, properties[], damage_dice, damage_bonus, damage_type, source}], traits[] (FK skills), attacks_per_action, value_origins{} |
| maps | name, description, width, height, spawns[{character_id, x, y}] |
| map_cells | map_id (FK), x, y, terrain:"wall"\|"difficult"\|"half_cover"\|"three_quarters_cover" |

## 4. Instância: campos

| Tabela | Campos | Chaves |
|---|---|---|
| characters | id, name, race_id, class_id?, subclass_id?, background_id?, npc_template_id?, ancestry?, level, experience, current_hp, max_hp, temp_hp, armor_class, initiative, movement_speed (ft), proficiency_bonus, controller, status, death_saves{successes,failures}, portrait?, in_default_encounter, spell_swap_available | PK id |
| attributes | id, character_id, strength, dexterity, constitution, intelligence, wisdom, charisma (já com o antecedente) | PK = FK character_id |
| character_skills | id, character_id, skill_id, unlocked, equipped | único (character_id, skill_id) |
| character_choices | id, character_id, class_level, type, value (texto ou lista) | PK id |
| character_proficiencies | id, character_id, proficiency_id, origin ("class", "background", "species", "feat", "monster") | único (character_id, proficiency_id) |
| character_feats | id, character_id, feat_id, level, options{} | PK id (talento repetível precisa de sufixo no id) |
| character_spells | id, character_id, spell_id, prepared, always_prepared, origin, casting_ability?, free_resource? | PK id |
| character_resources | id, character_id, key, current, max | único (character_id, key) |
| character_inventory | id, character_id, item_id, quantity, equipped, slot?, attuned | PK id |
| combat_encounters | id, name, status, current_turn, current_round, map_id, state, updated_at | PK id |
| combat_participants | id, encounter_id, character_id, initiative, position_x, position_y, current_hp, status | PK id |
| combat_logs | id, encounter_id, character_id?, round, action_type, action_description, dice_result?, damage?, timestamp | PK id |
| participant_conditions | id, encounter_id, participant_id, condition_id, source_participant_id?, expires? | PK id |
| active_effects | id, encounter_id, participant_id, key, source_participant_id?, concentration, data, expires? | PK id |
| dice_rolls | id, encounter_id?, character_id?, context, expression, dice, modifier, total, timestamp | PK id |

As seis tabelas de combate e rolagens começam vazias e são preenchidas por `combat.persist.toTables`.

Regras de quem lê:

- `max_hp`, `armor_class`, `initiative`, `movement_speed` e `proficiency_bonus` são cache de `character.derive`.
- Efeitos de talentos vêm de `character_feats`. `character_choices` é o registro da escolha (um Estilo de Luta aparece nas duas; aplicar só uma vez).
- `character_proficiencies` guarda perícias e ferramentas. Resistências, armas e armaduras vêm de `classes` (não são duplicadas).
- NPC: estatísticas e ataques vêm de `npc_templates`; `character_inventory` é o estoque (munição, poção), sem somar de novo à CA.

## 5. Efeitos, fórmulas e escalonamento

Os efeitos seguem a seção 2 de `CONTRATOS.md`. Fórmulas: variáveis do contrato, números, `+ - *` e `NdM`.

Parâmetros acrescentados ao vocabulário:

| Efeito | Parâmetro | Significado |
|---|---|---|
| choice | count, extra_options[] (ids de skills), recommended (id de talento), replace_on_level_up, include_tools | detalhes da escolha |
| heal | bonus numérico | poções: `{dice:"2d4", bonus:2}` |
| grant_spell | from_option ("cantrips" ou "spell_id"), casting_ability | `spell_id:null` quando vem de `character_feats.options` |
| save_condition | targets (fórmula), min_targets | Repelir Inimigos: `cha_mod`, mínimo 1 |
| aura_cover | until | fim da cobertura |
| nimbus | radius | `"protection"` |
| command | log_only_options | ordens que só encerram o turno (S-37) |
| condition_immunity | vs_creature_types[] | imunidade apenas contra esses tipos |
| survive_at_1 | hp | PV restantes |
| savage_attacker | once_per | frequência |

`damage_type: "ancestry"` (Sopro e Resistência a Dano) resolve por `races.ancestries[characters.ancestry].damage_type`.

`scaling`: vale a entrada de maior `level` menor ou igual ao nível; `scaling_basis` diz se é nível de classe ou de personagem. `max` altera `grants_resource.max` (o mesmo array é repetido em `grants_resource.scaling`); `damage_dice` altera o dano; `radius` altera o raio.

Máximo de recurso: número, fórmula (`"pb"`, `"5 * class_level"`) ou `{column}` de `class_levels.columns`. `recharge.short` e `.long`: quantidade recuperada, `"all"` ou 0. Espaços de magia vêm de `class_levels.spell_slots` (chaves `spell_slot_1` a `spell_slot_5`).

## 6. Persistência (`src/store`)

Formato salvo (também o do arquivo exportado):

```json
{ "app": "rpg-interativo", "schema_version": 1, "saved_at": "ISO-8601", "tables": { "characters": [] } }
```

- `store.seed()`: cópia profunda de `RPG.data`; chama `character.sync(id, db)` por personagem, se existir.
- `createRepository(adapter, { now })`: `load, list, get, put, remove, commit, export, import, reset, lastError`.
- `put`, `remove` e `commit` devolvem `{ ok, reason? }`; catálogo é somente leitura.
- `store.validate(tabelas, db)` faz o papel das restrições do banco: tabelas presentes, referências, tipos básicos e ids únicos nas tabelas de personagem. As tabelas de combate só exigem linhas com id. A importação também exige personagens com atributos.
- Falha de gravação: o estado continua valendo na memória e o retorno é `{ ok:false, reason }`. Importação recusada ou não gravada não altera o estado.
- Dados salvos ilegíveis: carrega o seed, sem sobrescrever até a próxima gravação, e `lastError()` explica.
- `migrations`: `schema_version = 1`; `steps[n]` converte da versão n para n + 1. Versão mais nova é recusada.

## 7. Mapeamento sugerido para Postgres / Supabase

### 7.1 Tipos e chaves

- Manter `id text primary key`: preserva as referências dentro de efeitos e opções.
- `source` vira `source_page int not null check (source_page between 1 and 364)`.
- Texto com valores fixos (`action_type`, `automation`, `terrain`, `controller`, `status`, `slot`): `check` ou `enum`.
- Estruturas variáveis em `jsonb`: effects, scaling, area, save, resource, grants_resource, prerequisite, ability_increase, casting_time, duration, targets, material, columns, params, value_origins, attacks, options, value, death_saves, state, data, dice, expires.
- Listas de ids que precisam de integridade viram tabelas de ligação.
- `range` de magia mistura número e texto: separar em `range_kind text` e `range_feet int`.
- `damage_type` de skills aceita `ancestry`: sem FK direta, ou coluna booleana `damage_from_ancestry`.
- `cr` fica `text`.

### 7.2 Tabelas

| JSON | Postgres | Observações |
|---|---|---|
| classes | classes | mais class_proficiencies(class_id, proficiency_id) |
| subclasses | subclasses | spells_by_level vira subclass_spells(subclass_id, level, spell_id) |
| class_levels | class_levels | unique(class_id, level); features vira class_level_features(class_level_id, skill_id); spell_slots `int[]` |
| races | races | race_traits(race_id, skill_id), race_ancestries(race_id, id, damage_type) |
| skills, feats | skills, feats | FKs opcionais para classes, subclasses, races |
| spells | spells | spell_classes(spell_id, class_id) |
| items, weapons, armors | items, weapons, armors | weapons.item_id e armors.item_id são PK e FK |
| npc_templates | npc_templates | npc_template_traits(template_id, skill_id) |
| maps, map_cells | maps, map_cells | unique(map_id, x, y); map_spawns(map_id, character_id, x, y) |
| characters, attributes | characters, attributes | attributes.character_id PK com `on delete cascade` |
| character_* | mesmas | FK com `on delete cascade` e as unicidades da seção 4 |
| combat_*, participant_conditions, active_effects, dice_rolls | mesmas | FK encounter_id com cascade; timestamp `timestamptz` |
| demais catálogos | mesmas | sem mudança |

### 7.3 Acesso (Row Level Security)

- Catálogo: leitura para usuários da aplicação; escrita só por migração/serviço.
- `characters` ganha `owner_id uuid references auth.users`; as tabelas filhas filtram pelo dono do personagem.
- Combate: acrescentar `owner_id` (ou uma campanha com membros) em `combat_encounters` e filtrar as filhas por ele.
- Na troca, `createRepository` mantém a interface e passa a usar um adaptador por tabela; `store.validate` é substituído pelas restrições do banco.

## 8. As 12 entidades do pedido original

| Entidade pedida | Atendida por | Observação |
|---|---|---|
| characters | `characters` | `race_id`, `class_id`, nível, XP, PV, CA, iniciativa, velocidade, proficiência, mais estado e controle |
| races | `races` | rótulo "Espécie"; `attribute_bonuses` fica vazio porque os bônus vêm de `backgrounds` |
| classes | `classes` + `class_levels` | `progression_table` aponta para `class_levels`; só Guerreiro e Paladino têm linhas |
| attributes | `attributes` | 1 para 1 com o personagem; modificadores são calculados |
| skills | `skills` | habilidades de classe, subclasse, espécie e monstro, uma linha por habilidade; todos os campos pedidos. Perícias ficam em `proficiencies` |
| character_skills | `character_skills` | `unlocked`, `equipped` |
| spells | `spells` + `character_spells` | catálogo e magias preparadas |
| items | `items` + `weapons` + `armors` | detalhes 1 para 1 |
| character_inventory | `character_inventory` | mais `slot` e `attuned` |
| combat_encounters | `combat_encounters` | `status`, `current_turn`, `current_round`, mais `map_id` e o estado serializado |
| combat_participants | `combat_participants` | iniciativa, posição, PV, status; condições em `participant_conditions` |
| combat_logs | `combat_logs` | ação, descrição, dados, dano, horário; rolagens detalhadas em `dice_rolls` |
