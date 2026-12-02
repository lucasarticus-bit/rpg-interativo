# Plano técnico: RPG interativo, MVP local

Status: **aguardando aprovação**. Nenhum código foi escrito.
Fonte de regras: `SRD_CC_v5.2.1.pdf`. As páginas citadas (p.) são desse PDF.

## 1. O que a análise do PDF mostrou

- **Edição:** System Reference Document 5.2.1 (5ª edição, revisão de 2024), 364 páginas.
- **Licença:** CC-BY-4.0. O HTML precisa exibir o texto de atribuição da p. 1. A licença pede que não se use outra atribuição à Wizards e permite dizer "compatível com 5E".
- **Extração:** o texto é selecionável. A extração simples embaralha as tabelas, e a extração em modo tabela as preserva (testada na tabela do Paladino). Os subagentes receberão as duas versões.

### 1.1 Onde o pedido e o PDF divergem

| Pedido | O que o PDF diz | Tratamento |
|---|---|---|
| Ficha de NPC Orc | **Não existe** ficha de Orc no capítulo de monstros. Orc é só espécie jogável (p. 86) | Compor a ficha (seção 5) e documentar como simplificação |
| `Races.attribute_bonuses` | Espécies não dão bônus. Os bônus vêm do **antecedente** (*background*, p. 83) | Campo mantido e vazio; nova entidade `backgrounds` |
| "Raça" | O termo oficial é *species* | Tabela `races`, rótulo "Espécie" na tela |
| Guerreiro nível 2 "atualiza atributos" | Atributos só sobem por talento: Guerreiro nos níveis 4, 6, 8, 12, 14, 16 e 19; Paladino em 4, 8, 12, 16 e 19 | Nível 2 atualiza HP, recursos e habilidades. Atributos sobem nos níveis certos |
| "Velocidade 7,5 pés" | 1 quadrado = 5 pés; as três espécies escolhidas têm 30 pés = 6 quadrados (p. 13) | `floor(velocidade / 5)`. Com 7,5 pés daria 1 quadrado (7,5 **metros** seriam cerca de 25 pés, 5 quadrados) |
| Falhas críticas | 1 natural no ataque apenas erra. Crítico não existe em teste de atributo nem em resistência comum. Teste contra a morte tem regra própria para 1 e 20 (p. 18) | Implementar exatamente isso |
| Entidade `Skills` | No PDF, *skill* é perícia (Atletismo etc.) | `skills` = habilidades de classe, como você pediu. Perícias ficam em `proficiencies` |
| Várias subclasses | O SRD traz uma por classe: Champion e Oath of Devotion | Implementar essas duas |
| Aplicar resistências | Nenhum dos três resiste a cortante, perfurante ou contundente | Fogo: Dragonborn resiste; o Orc leva Poção de Resistência (fogo) |

## 2. Escopo funcional

**Classes jogáveis:** Guerreiro/Champion e Paladino/Devotion, níveis 1 a 20, com tabela completa. As outras 10 classes entram apenas no documento de regras, sem botão na interface.

Cada habilidade, magia ou item tem um campo `automation`, visível na tela:

| Valor | Significado |
|---|---|
| `full` | O sistema aplica tudo |
| `partial` | Aplica parte; o restante está descrito no card |
| `reference` | Só consulta. Não gera botão de uso |

**Meta de automação**

| Área | Automatizado | Só referência |
|---|---|---|
| Habilidades, níveis 1–5 | Todas as que têm efeito em combate | Divine Sense, Find Steed |
| Habilidades, níveis 6–20 | As numéricas ou passivas: ataques extras, Aura of Protection, Radiant Strikes, Indomitable, margem de crítico, Survivor, Studied Attacks | Epic Boons, exceto Combat Prowess |
| Magias | Bless, Command (parcial), Cure Wounds, Divine Favor, Divine Smite, Heroism, Searing Smite, Shield of Faith, Protection from Evil and Good (parcial), Aid, Shining Smite, Lesser Restoration, Sacred Flame, Guidance | Demais magias da lista do Paladino |
| Itens | Armas e armaduras do SRD, escudo, poções de cura, Poção/Anel/Armadura de Resistência, Anel e Manto de Proteção, armas e armaduras +1 | Demais itens |
| Ações de combate | Atacar, Magia, Disparada (Dash), Desengajar, Esquivar, Ajudar (estabilizar), Usar item, Levantar, Ataque Desarmado (empurrar/agarrar) | Preparar, Influenciar, Procurar, Estudar |

**Fora do MVP:** criação livre de personagem, multiclasse, montarias, combate subaquático, criaturas maiores que Média, comércio e economia.

## 3. Arquitetura

Módulos separados no desenvolvimento, unidos em **um único HTML** por um script Node sem dependências. Cada arquivo é um IIFE no namespace `RPG`: funciona em `file://`, roda nos testes Node e vira módulo ES na migração.

```
rpg-interativo/
  docs/        PLANO_TECNICO, REGRAS, MODELO_DE_DADOS, CONTRATOS, SIMPLIFICACOES, MIGRACAO
  src/
    data/      *.json             (catálogos e personagens iniciais)
    core/      rng, dice, rules   (funções puras)
    store/     repository, localStorageAdapter, migrations
    character/ derive, progression, inventory, proficiencies
    combat/    engine, actions, effects, conditions, grid, ai
    ui/        app, router, views/*, components/*, styles.css
  tests/       *.test.js          (node --test)
  build.js
  dist/index.html                 <- ENTREGÁVEL
```

Camadas, com dependência em um só sentido:

```
ui -> character / combat -> core -> data
 \--------> store <--------/
```

1. **Regras sem DOM.** `core`, `character` e `combat` nunca tocam a interface.
2. **Sem valores de regra na UI.** Danos, níveis, alcances e CDs vêm do JSON, cada um com `source: {page}`.
3. **Valores derivados têm uma só origem.** CA, HP máximo, iniciativa e proficiência são calculados por `derive`; as colunas na tabela são cache.
4. **RNG injetável**, para testar combates de forma determinística.
5. **Motor por eventos.** A UI envia uma intenção; o motor valida, aplica e devolve eventos, que viram `combat_logs`.
6. **Decisões pendentes.** Reações e gatilhos (ataque de oportunidade, smite após acerto, Relentless Endurance, Tactical Mind) pausam o motor até a resposta.
7. **Repositório assíncrono.** A troca por Supabase muda só o adaptador.

## 4. Modelo de dados

Mantém todas as suas 12 entidades e acrescenta:

| Nova entidade | Motivo |
|---|---|
| `backgrounds`, `feats` | Bônus de atributo e talentos (p. 83, 87) |
| `subclasses` | Champion, Oath of Devotion |
| `class_levels` | Tabela de progressão normalizada (1 linha por classe e nível) |
| `weapons`, `armors` | Detalhes 1:1 de `items` |
| `conditions`, `damage_types`, `proficiencies`, `weapon_masteries` | Referências |
| `character_choices` | Estilo de luta, subclasse, talento, maestrias por nível |
| `character_proficiencies`, `character_feats` | Perícias e talentos da ficha |
| `character_spells` | Magias preparadas |
| `character_resources` | Usos, slots, reservas (Second Wind, Lay On Hands etc.) |
| `npc_templates` | Ficha do Orc com origem de cada valor |
| `maps`, `map_cells` | Paredes, cobertura, terreno difícil |
| `participant_conditions`, `active_effects` | Condições e efeitos com duração e concentração |
| `dice_rolls` | Histórico de rolagens |

Efeitos são declarativos, e cada habilidade existe uma única vez:

```json
{
  "id": "breath_weapon",
  "name": "Sopro Dracônico", "name_en": "Breath Weapon",
  "class_id": null, "race_id": "dragonborn", "required_level": 1,
  "action_type": "attack_replacement",
  "resource": { "key": "breath_weapon", "cost": 1 },
  "area": [{ "shape": "cone", "size": 15 }, { "shape": "line", "size": 30, "width": 5 }],
  "save": { "ability": "dexterity", "dc": "8 + con_mod + pb", "on_success": "half" },
  "damage_type": "fire",
  "scaling": [ { "level": 1, "dice": "1d10" }, { "level": 5, "dice": "2d10" },
               { "level": 11, "dice": "3d10" }, { "level": 17, "dice": "4d10" } ],
  "automation": "full",
  "source": { "page": 84 }
}
```

## 5. Personagens de teste

Atributos: Standard Array por classe (p. 21) mais o ajuste do antecedente (p. 83).

| | Paladino | Guerreiro | Orc Guerreiro (NPC) |
|---|---|---|---|
| Origem | Humano, Acólito | Dragonborn vermelho, Soldado | Ficha *Tough* (p. 332) + traços de Orc (p. 86) |
| For / Des / Con | 15 / 10 / 13 | 17 / 14 / 14 | 15 / 12 / 14 |
| Int / Sab / Car | 8 / 13 / 16 | 8 / 10 / 12 | 10 / 10 / 11 |
| HP | 10 + 1 = **11** | 10 + 2 = **12** | **32** (5d8 + 10) |
| CA | Cota 16 + escudo 2 = **18** | Cota 16 + Defense 1 = **17** | Couro 11 + 1 = **12** |
| Velocidade | 30 pés | 30 pés | 30 pés |
| Ataque principal | Espada longa +4, 1d8+2, Sap | Espada grande +5, 2d6+3, Graze | Machado grande +4, 1d12+2 |
| À distância | Azagaia +4, 1d6+2 | Azagaia +5, 1d6+3 | Azagaia +4, 1d6+2 |
| Recursos, nível 1 | Lay On Hands 5; 2 slots; Heroism e Searing Smite; Bless, Sacred Flame e Guidance (Magic Initiate) | Second Wind ×2, Sopro (fogo) ×2, Savage Attacker | Adrenaline Rush ×2, Relentless Endurance, Poção de Resistência (fogo) |
| Nível | 1 | 1 | CR 1/2, 100 XP |

**Simplificações do Orc:** junção de ficha com espécie; troca da maça e da besta por machado grande e azagaias (a p. 255 permite equipar monstros, mas o dano médio sobe de 5 para 8); a poção mágica pode alterar o CR (aviso da p. 255). Pack Tactics é mantido, mas não ativa com um Orc sozinho.

**Dificuldade:** 100 XP para dois personagens de nível 1 = "Low" (50 por personagem, p. 202). O ND real fica um pouco acima, por causa do equipamento.

**Segundo modelo opcional:** "Orc Veterano" (base *Warrior Veteran*, CR 3, p. 337), com Multiattack e Parry, para testar após subir de nível. Não é para nível 1.

Monstro morre ao chegar a 0 HP (p. 17), exceto quando Relentless Endurance entra. Os dois jogadores fazem testes contra a morte.

## 6. Contratos entre módulos

Assinaturas a fixar em `docs/CONTRATOS.md` antes de qualquer código:

```
core.dice.roll(expr, {rng, crit, mode})          -> {dice[], modifier, total}
core.rules.d20Test({kind, mod, dc, adv, dis})    -> {rolls[], natural, total, success, crit, autoMiss}
core.rules.applyDamage(target, parts[], ctx)     -> {final, steps[], events[]}
character.derive(charId, db)                     -> FichaDerivada
character.progression.preview(charId, level)     -> {gains[], choices[]}
character.progression.levelUp(charId, choices)   -> db'
character.inventory.equip(charId, invId)         -> {ok, reason?, db'}
combat.engine.start(encounter, db)               -> estado
combat.engine.legalActions(estado, partId)       -> Acao[]
combat.engine.dispatch(estado, intent)           -> {estado', events[], pending?}
combat.grid.reachable / distance / lineOfSight / cover
combat.ai.next(estado)                           -> intent
store.repo.get / list / put / remove / export / import
```

Toda função que recusa algo devolve `reason` legível, usada pela UI para explicar o bloqueio.

## 7. Subagentes (todos Sonnet 5.5)

Cada agente só escreve nas próprias pastas. O agente principal (eu) é o único que altera contratos.

| Agente | Escreve em | Entrega | Pronto quando |
|---|---|---|---|
| **Principal** | `CONTRATOS.md`, `build.js`, integração | Contratos, build, QA | 19 critérios verificados no navegador |
| **1. Rules Analyst** | `docs/REGRAS.md`, `SIMPLIFICACOES.md` | Regras com página e tabelas | Cada número amostrado bate com o PDF |
| **2. Database Architect** | `src/data`, `src/store`, `MODELO_DE_DADOS.md` | JSON, esquema, repositório | Teste de integridade referencial passa; `source.page` em toda regra |
| **3. Character & Progression** | `src/character` | Ficha, níveis, inventário | Testes dos níveis 1–20 das duas classes passam |
| **4. Combat System** | `src/core`, `src/combat` | Dados, combate, grid, IA | Testes de regra e 200 combates simulados sem erro |
| **5. UI/UX** | `src/ui` | 8 telas | Nenhum botão sem ação; funciona em desktop e celular |

### Dependências

```
Contratos (principal)
   └─> 1. Rules ──> 2. Database ──┬─> 3. Character ──┐
                                  ├─> 4. Combat ─────┼─> Integração e QA
                                  └─> 5. UI (base) ──┴─> 5. UI (telas) ─┘
```

- Agentes 3 e 4 correm em paralelo. O 4 usa `FichaDerivada` fixa de teste até o 3 entregar.
- O agente 5 começa pela base visual junto com 3 e 4, e liga as telas depois.

### Etapas e pontos de controle

| Etapa | Agentes | Verificação antes de seguir |
|---|---|---|
| 1. Análise | 1 | Amostra de números conferida no PDF por mim |
| 2. Arquitetura | Principal, 2 | Integridade dos dados e contratos fechados |
| 3. Desenvolvimento | 3, 4 (e base do 5) | Testes Node passando |
| 4. Interface | 5 | Cada tela usada no navegador |
| 5. Testes | Principal | 19 critérios, um a um, com evidência |
| 6. Entrega | Principal | HTML, documentos e recomendações Supabase/Lovable |

Ao fim de cada etapa você recebe um resumo curto. Só paro para perguntar se surgir uma decisão sua.

## 8. Combate e tabuleiro

**Oficial (SRD):** iniciativa, ação, ação bônus, reação, movimento dividido, diagonal custa 1 quadrado, terreno difícil custa 2, sem cortar quina de parede, atravessar aliado mas não terminar nele, alcance normal/longo com desvantagem, desvantagem à distância com inimigo adjacente, cobertura +2/+5/total, ataque de oportunidade, crítico dobra dados, ordem ajuste → resistência → vulnerabilidade, HP temporário, concentração, inconsciência, testes contra a morte, dano massivo.

**Simplificações previstas (serão documentadas):**
1. O SRD não define algoritmo de linha de visão em grid: será traçada de centro a centro, e a cobertura virá do que a linha cruza.
2. Empate de iniciativa: maior modificador de Destreza, depois jogador antes do NPC (o PDF deixa a cargo do mestre).
3. Todos os personagens são vistos; sem luz, escuridão ou furtividade.
4. Surpresa não é usada.
5. IA do Orc: alvo mais próximo, desempate pelo menor HP; usa Adrenaline Rush, azagaia ou machado conforme a distância.
6. Ao subir de nível, usa-se o HP fixo (6 + Con), opção oficial da p. 23.
7. Textos em português são tradução própria; o nome oficial em inglês aparece ao lado.

## 9. Interface

Tema escuro de fantasia medieval, 8 telas: Dashboard, Personagens, Ficha, Habilidades, Magias, Inventário, Combate e Progressão. O rolador de dados fica acessível em todas. Retratos em SVG próprio, com opção de enviar imagem. Sem arte ou marca da Wizards.

Persistência: salvamento automático em `localStorage`, exportar/importar JSON e restaurar dados iniciais.

## 10. Como os 19 critérios serão verificados

| Critérios | Método |
|---|---|
| 1–4, 7 | Navegador: três fichas, habilidades com dano, bloqueadas com motivo |
| 5–6 | Teste Node dos níveis 1–20 + subida de nível na tela |
| 8 | Remover escudo do Paladino: CA de 18 para 16 |
| 9–10 | Rolador e dano automático com RNG fixo |
| 11–12 | Combate completo na tela, com todas as rodadas |
| 13–15 | Quadrado fora do alcance recusado; ataque fora do alcance e atrás de parede recusado |
| 16–17 | Sopro de fogo no Orc sem e com Poção de Resistência (metade, arredondada para baixo) |
| 18–19 | Histórico visível; recarregar a página no meio do combate e continuar |

## 11. Riscos

| Risco | Resposta |
|---|---|
| Subagente "lembrar" regras de outra edição | Página obrigatória em cada dado e conferência por amostra |
| Colunas embaralhadas na extração | Extração em modo tabela e leitura visual da página em caso de dúvida |
| Interações entre habilidades | Decisões pendentes no motor e testes por combinação |
| Nome "D&D" em publicação futura | No MVP uso "RPG Interativo, compatível com 5E"; "D&D" é marca da Wizards e o SRD não a licencia |

## 12. Decisões que assumi (pode mudar)

1. Só Guerreiro e Paladino jogáveis, níveis 1–20.
2. Humano Acólito e Dragonborn Soldado.
3. Orc = *Tough* + espécie Orc + machado grande.
4. Interface em português, com nomes oficiais em inglês ao lado.
5. Medidas em pés e quadrados.
6. Os três personagens fixos: sem criador de personagens no MVP.
