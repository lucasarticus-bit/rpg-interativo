# Especificação de regras: RPG Interativo (MVP), compatível com 5E

Fonte única: `SRD_CC_v5.2.1.pdf` (364 páginas; página do arquivo = página impressa). `(p. N)` indica a página.

**Como ler este documento**

- O texto é tradução e condensação própria. O nome oficial em inglês aparece entre parênteses. Use o nome em inglês como chave nos dados.
- Aqui só há regra do SRD. Toda decisão do MVP, simplificação ou lacuna do SRD está em `SIMPLIFICACOES.md` (referida como **S-n**).
- Medidas em pés (ft). 1 quadrado = 5 ft (p. 13).
- Abreviações: BP = bônus de proficiência; CA = Classe de Armadura (AC); CD = Classe de Dificuldade (Difficulty Class); PV = pontos de vida (HP); DL = Descanso Longo (Long Rest). O Descanso Curto (Short Rest) é sempre escrito por extenso.

## Índice

1. Atribuição
2. Núcleo
3. Combate
4. Condições
5. Conjuração
6. Progressão
7. Guerreiro / Campeão
8. Paladino / Juramento de Devoção
9. Magias automatizadas
10. Espécies, antecedentes e talentos
11. Equipamento
12. Itens mágicos
13. Monstros e encontros
14. Outras classes (referência)

---

## 1. Atribuição CC-BY-4.0 (p. 1)

O HTML deve exibir este texto, em inglês, sem alteração:

> This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.

Observações (p. 1):

- Nota de extração: no PDF a segunda URL quebra de linha depois de `4.0/`. Acima ela está unida (sem espaço).
- Não incluir nenhuma outra atribuição à Wizards, à controladora ou a afiliadas.
- É permitido declarar que a obra é “compatible with fifth edition” ou “5E compatible”.
- A Seção 5 da CC-BY-4.0 traz isenção de garantias e limitação de responsabilidade.

---

## 2. Núcleo

### 2.1 Atributos (p. 5-6)

Seis atributos: Força (Strength, `str`), Destreza (Dexterity, `dex`), Constituição (Constitution, `con`), Inteligência (Intelligence, `int`), Sabedoria (Wisdom, `wis`), Carisma (Charisma, `cha`). Valores de 1 a 20 para aventureiros, salvo habilidade que diga outra coisa; monstros chegam a 30 (p. 5).

**Modificadores de atributo (Ability Modifiers)** (p. 6)

| Valor | Mod | Valor | Mod |
|---|---|---|---|
| 1 | −5 | 16–17 | +3 |
| 2–3 | −4 | 18–19 | +4 |
| 4–5 | −3 | 20–21 | +5 |
| 6–7 | −2 | 22–23 | +6 |
| 8–9 | −1 | 24–25 | +7 |
| 10–11 | +0 | 26–27 | +8 |
| 12–13 | +1 | 28–29 | +9 |
| 14–15 | +2 | 30 | +10 |

A tabela equivale a `floor((valor − 10) / 2)`.

### 2.2 Arredondamento (Round Down) (p. 5, p. 187)

Toda divisão ou multiplicação com fração arredonda **para baixo**, mesmo com fração de meio ou maior, salvo regra que mande arredondar para cima.

### 2.3 Exceções (p. 5)

Quando uma habilidade, talento, magia, item ou ficha contradiz uma regra geral, a exceção vence.

### 2.4 Bônus de proficiência (Proficiency Bonus) (p. 8)

| Nível ou ND | BP | Nível ou ND | BP |
|---|---|---|---|
| até 4 | +2 | 17–20 | +6 |
| 5–8 | +3 | 21–24 | +7 |
| 9–12 | +4 | 25–28 | +8 |
| 13–16 | +5 | 29–30 | +9 |

- Soma-se em teste de d20 que use perícia, resistência, arma ou ferramenta em que se é proficiente; também em ataques de magia e na CD de magias (p. 8).
- Nunca é somado mais de uma vez à mesma rolagem. Pode ser multiplicado no máximo uma vez e dividido no máximo uma vez (p. 8).

### 2.5 Testes de d20 (D20 Tests) (p. 6-7)

Três tipos: teste de atributo (ability check), teste de resistência (saving throw) e jogada de ataque (attack roll). Algo que afete "D20 Tests" afeta os três (p. 180).

1. Rolar 1d20 (2d20 com vantagem ou desvantagem).
2. Somar: modificador de atributo + BP (se aplicável) + bônus e penalidades circunstanciais.
3. Sucesso se total **≥** número-alvo (CD para teste e resistência; CA para ataque).

| Tipo | Atributo | Quando soma BP |
|---|---|---|
| Teste de atributo | o que a regra pedir | proficiência na perícia ou ferramenta relevante (p. 6) |
| Resistência | o que o efeito pedir | proficiência naquela resistência (p. 7) |
| Ataque corpo a corpo com arma ou desarmado | For | proficiência com a arma (p. 7); desarmado soma BP (p. 190) |
| Ataque à distância com arma | Des | proficiência com a arma (p. 7) |
| Ataque de magia | atributo de conjuração | sempre (p. 7) |

- Resistência: a criatura pode escolher falhar sem rolar (p. 7). Quem não tem o atributo exigido falha automaticamente (p. 187).
- Acuidade (Finesse) permite For ou Des (p. 89).

**CDs típicas** (p. 6): muito fácil 5; fácil 10; média 15; difícil 20; muito difícil 25; quase impossível 30.

**CA base** (p. 7, p. 177): 10 + mod. Des. Só **um** cálculo de CA base pode estar ativo; bônus (escudo, itens, magias) somam por cima.

### 2.6 1 e 20 naturais (p. 7, p. 179)

- **Somente em jogada de ataque:** 20 natural acerta independentemente de modificadores e CA, e é **Acerto Crítico (Critical Hit)**. 1 natural erra independentemente de modificadores e CA.
- O texto não cria sucesso ou falha automática em teste de atributo nem em resistência.
- O teste contra a morte tem regra própria (seção 3.14).
- Margem de crítico ampliada do Campeão: ver 7.3 e **S-16**.

### 2.7 Vantagem e Desvantagem (Advantage / Disadvantage) (p. 7-8)

- Vantagem: 2d20, usa o maior. Desvantagem: 2d20, usa o menor.
- Não acumulam. Várias fontes do mesmo lado ainda são só 2d20.
- Se houver ao menos uma de cada, **anulam-se** e rola-se 1d20, qualquer que seja a quantidade de cada lado.
- Com rerrolagem ou substituição do d20 sob vantagem/desvantagem, só **um** dos dois dados é rerrolado, à escolha (p. 8).

### 2.8 Inspiração Heroica (Heroic Inspiration) (p. 8, p. 183)

- Gasta-se para rerrolar **qualquer dado** imediatamente após rolá-lo; usa-se o novo resultado.
- No máximo uma. Se ganhar outra já tendo uma, ela se perde, a menos que seja dada a um personagem jogador que não tenha.

### 2.9 Perícias (Skills) (p. 9)

| Perícia | Atributo |
|---|---|
| Acrobacia (Acrobatics) | Des |
| Adestrar Animais (Animal Handling) | Sab |
| Arcanismo (Arcana) | Int |
| Atletismo (Athletics) | For |
| Enganação (Deception) | Car |
| História (History) | Int |
| Intuição (Insight) | Sab |
| Intimidação (Intimidation) | Car |
| Investigação (Investigation) | Int |
| Medicina (Medicine) | Sab |
| Natureza (Nature) | Int |
| Percepção (Perception) | Sab |
| Atuação (Performance) | Car |
| Persuasão (Persuasion) | Car |
| Religião (Religion) | Int |
| Prestidigitação (Sleight of Hand) | Des |
| Furtividade (Stealth) | Des |
| Sobrevivência (Survival) | Sab |

- Ferramenta (Tool): proficiência soma BP; se também houver proficiência na perícia usada no mesmo teste, há vantagem (p. 9).
- **Percepção Passiva (Passive Perception)** = 10 + bônus de Sabedoria (Percepção); +5 com vantagem, −5 com desvantagem (p. 22, p. 186).
- **Sangrando (Bloodied):** com metade dos PV ou menos. Não tem efeito próprio (p. 16, p. 178).

### 2.10 Valores derivados de personagem (p. 22-23)

| Valor | Fórmula |
|---|---|
| Iniciativa | mod. Des (p. 22) |
| Ataque corpo a corpo | For + BP (arma com proficiência) |
| Ataque à distância | Des + BP |
| Dano da arma | mesmo mod. usado no ataque (p. 16, p. 22) |
| CD de magia | 8 + mod. de conjuração + BP (p. 23, p. 106) |
| Ataque de magia | mod. de conjuração + BP (p. 23, p. 106) |
| PV no nível 1 (Guerreiro, Paladino, Patrulheiro) | 10 + mod. Con (p. 22) |

**Geração de atributos usada nos personagens de teste** (p. 21): Valores padrão (Standard Array) 15, 14, 13, 12, 10, 8. Sugestão por classe:

| Classe | For | Des | Con | Int | Sab | Car |
|---|---|---|---|---|---|---|
| Guerreiro (Fighter) | 15 | 14 | 13 | 8 | 10 | 12 |
| Paladino (Paladin) | 15 | 10 | 13 | 8 | 12 | 14 |

Depois aplica-se o antecedente: dos três atributos listados, +2 em um e +1 em outro, **ou** +1 nos três; nenhum passa de 20 (p. 21, p. 83).

---

## 3. Combate

### 3.1 Estrutura e iniciativa (p. 13, p. 184)

1. Definir posições. 2. Rolar iniciativa. 3. Turnos em ordem; a rodada (cerca de 6 segundos) termina quando todos agiram. Repete até o combate acabar.

- **Iniciativa (Initiative):** teste de Destreza de cada participante. A ordem não muda entre rodadas.
- Criaturas idênticas: uma única rolagem para o grupo (p. 13).
- **Surpresa (Surprise):** desvantagem na iniciativa (p. 13, p. 189). Incapacitado ao rolar: desvantagem. Invisível ao rolar: vantagem (p. 184).
- **Empates** (p. 13): o mestre decide entre monstros e entre monstro e personagem; os jogadores decidem entre personagens. Ver **S-3**.
- Pontuação fixa opcional: 10 + mod. Des, ±5 com vantagem/desvantagem (p. 184).
- **Fim do combate:** um lado derrotado (mortos, nocauteados, rendidos ou fugidos) ou acordo (p. 14).

### 3.2 Turno (p. 13-14)

Em um turno há: movimento até o Deslocamento (Speed), **1 ação**, no máximo **1 Ação Bônus** (só se alguma regra conceder) e interação livre com um objeto. Movimento antes ou depois da ação, em qualquer ordem. É permitido não fazer nada.

- Comunicação curta não custa ação nem movimento; comunicação longa exige ação (p. 13).
- Efeitos simultâneos: quem está no turno decide a ordem (p. 187).

### 3.3 Ações (p. 9-10 e Glossário p. 176-191)

| Ação | Efeito | p. |
|---|---|---|
| Atacar (Attack) | 1 jogada de ataque com arma ou Ataque Desarmado (mais com Ataque Extra). Pode equipar **ou** guardar 1 arma a cada ataque desta ação, antes ou depois dele (equipar antes não obriga a usá-la). Com vários ataques, pode mover-se entre eles. | 177 |
| Disparada (Dash) | Movimento extra neste turno igual ao Deslocamento já modificado. | 180 |
| Desengajar (Disengage) | Seu movimento não provoca Ataques de Oportunidade até o fim do turno. | 181 |
| Esquivar (Dodge) | Até o início do seu próximo turno: ataques contra você têm desvantagem se você vê o atacante; você tem vantagem em resistências de Des. Perde tudo se Incapacitado ou com Deslocamento 0. | 181 |
| Ajudar (Help) | **Ajudar teste:** escolha uma perícia ou ferramenta sua; um aliado próximo tem vantagem no próximo teste com ela (expira no início do seu próximo turno). **Ajudar ataque:** inimigo a até 5 ft; o próximo ataque de um aliado contra ele tem vantagem (expira no início do seu próximo turno). **Primeiros socorros:** estabilizar criatura com 0 PV, Sab (Medicina) CD 10. | 182-183, 18 |
| Esconder-se (Hide) | Des (Furtividade) CD 15, estando Fortemente Obscurecido ou atrás de cobertura ¾ ou total e fora da linha de visão inimiga. Sucesso: condição Invisível; o total vira a CD para ser achado com Percepção. Termina ao fazer som alto, ser achado, atacar ou conjurar com componente V. | 183 |
| Influenciar (Influence) | Convencer um monstro; se hesitante, teste com CD padrão = maior entre 15 e a Int do monstro. | 184 |
| Magia (Magic) | Conjurar magia de tempo "ação", ou usar habilidade ou item mágico que exija ação de Magia. | 185 |
| Preparar (Ready) | Define gatilho perceptível e a ação (ou mover-se até o Deslocamento); executa com a Reação antes do seu próximo turno, logo após o gatilho. Magia preparada: tempo de "ação", gasta o slot ao conjurar, exige Concentração até ser liberada. | 186-187 |
| Procurar (Search) | Teste de Sab (Intuição, Medicina, Percepção ou Sobrevivência). | 187 |
| Estudar (Study) | Teste de Int (Arcanismo, História, Investigação, Natureza ou Religião). | 189 |
| Usar (Utilize) | Usar objeto não mágico que exija ação, ou segunda interação com objeto. | 191, 13 |

Outras ações vêm de habilidades e fichas; pode-se improvisar (p. 10).

### 3.4 Ação Bônus e Reação (p. 10, p. 177, p. 186)

- **Ação Bônus (Bonus Action):** no seu turno, só quando uma regra conceder; uma por turno; momento livre salvo se especificado. O que impede ações impede ações bônus.
- **Reação (Reaction):** resposta a um gatilho, no seu turno ou no de outro. Gasta, só volta no **início do seu próximo turno**. Ocorre logo após o gatilho, salvo texto contrário. Se interromper um turno, ele continua depois.

### 3.5 Interação com objeto (p. 12-13, p. 92)

- 1 interação gratuita por turno, durante o movimento ou a ação. A segunda exige a ação Usar (Utilize).
- Alguns itens sempre exigem ação.
- Colocar ou tirar escudo: ação Usar (p. 92).

### 3.6 Movimento (p. 13-14, p. 186, p. 188)

- Pode ser dividido antes e depois de ação, Ação Bônus ou Reação (p. 14).
- **Terreno difícil (Difficult Terrain):** cada pé custa 1 pé extra; não acumula (p. 14, p. 181). Contam: criatura que não seja Miúda nem aliada, mobília, entulho, neve pesada, vegetação rasteira, líquido entre canela e cintura, passagem estreita, inclinação de 20° ou mais (p. 181).
- **Rastejar (Crawling):** +1 pé por pé (+2 em terreno difícil) (p. 179). **Escalar** e **Nadar** têm o mesmo custo extra (p. 178, p. 189).
- **Cair no chão (Dropping Prone):** no seu turno, sem ação e sem movimento; não é possível com Deslocamento 0 (p. 14).
- **Levantar:** gasta movimento igual a **metade do Deslocamento** (arredondado para baixo) e encerra Caído; impossível com Deslocamento 0 (p. 186). Não é ação.
- Alterações de Deslocamento valem também para deslocamentos especiais (p. 188).

### 3.7 Grid (p. 13)

| Regra | Valor |
|---|---|
| Quadrado | 5 ft |
| Deslocamento em quadrados | Deslocamento ÷ 5 (30 ft = 6) |
| Entrar em quadrado livre adjacente (ortogonal **ou diagonal**) | 1 quadrado |
| Entrar em terreno difícil | 2 quadrados |
| Custo | É preciso ter movimento suficiente para pagar a entrada |
| Quinas | Movimento diagonal não pode cruzar a quina de parede, árvore grande ou outro elemento que ocupe o quadrado |
| Distância | Contar quadrados a partir de um quadrado adjacente a um dos dois e parar no quadrado do outro, pelo caminho mais curto |

### 3.8 Espaço de criaturas (p. 14, p. 185, p. 191)

| Tamanho | Espaço | Quadrados |
|---|---|---|
| Miúdo (Tiny) | 2½ × 2½ ft | 4 por quadrado |
| Pequeno (Small) | 5 × 5 ft | 1 |
| Médio (Medium) | 5 × 5 ft | 1 |
| Grande (Large) | 10 × 10 ft | 4 (2×2) |
| Enorme (Huge) | 15 × 15 ft | 9 (3×3) |
| Imenso (Gargantuan) | 20 × 20 ft | 16 (4×4) |

- Pode atravessar o espaço de: aliado, criatura Incapacitada, criatura Miúda ou criatura dois tamanhos maior ou menor (p. 14).
- O espaço de outra criatura é terreno difícil, salvo se ela for Miúda ou aliada (p. 14).
- Não se pode terminar o movimento voluntariamente em espaço ocupado. Quem terminar o turno dividindo espaço fica Caído, salvo se Miúdo ou de tamanho maior que a outra (p. 14).
- Espaço ocupado: há criatura ou objeto que o preenche por completo (p. 185).

### 3.9 Ataques (p. 14-15)

Sequência: escolher alvo dentro do alcance → determinar cobertura, vantagem, desvantagem, bônus → rolar → em acerto, rolar dano.

- **Corpo a corpo (Melee):** alcance (reach) padrão 5 ft (p. 15, p. 186). Propriedade Alcance (Reach) soma 5 ft, inclusive para Ataques de Oportunidade (p. 90).
- **À distância (Ranged):** não ataca além do alcance. Com alcance duplo (normal/longo): **desvantagem** além do normal; impossível além do longo (p. 15).
- **Inimigo adjacente:** desvantagem em ataque à distância (arma, magia ou outro) se houver, a até 5 ft, um inimigo que possa ver você e não esteja Incapacitado (p. 15).
- **Não visto (Unseen):** atacar alvo que não vê = desvantagem; atacar quem não vê você = vantagem; alvo fora do local escolhido = erro; atacar escondido revela a posição (p. 14).

### 3.10 Cobertura (Cover) (p. 15, p. 179)

| Grau | Benefício | Quem oferece |
|---|---|---|
| Meia (Half) | +2 CA e +2 resistências de Des | outra criatura, ou objeto que cubra ao menos metade |
| Três quartos (Three-Quarters) | +5 CA e +5 resistências de Des | objeto que cubra ao menos três quartos |
| Total | não pode ser alvo direto | objeto que cubra o alvo inteiro |

- Só vale se o ataque ou efeito vier do lado oposto da cobertura.
- Com várias fontes, vale **apenas o maior grau** (não somam).
- Algoritmo em grid: o SRD não define. Ver **S-1**.

### 3.11 Ataque de Oportunidade (Opportunity Attack) (p. 15, p. 185)

- Gatilho: uma criatura que você **vê** sai do seu alcance usando a ação, Ação Bônus, Reação ou um deslocamento dela.
- Custo: sua Reação; **1** ataque corpo a corpo com arma ou Ataque Desarmado. Acontece **logo antes** de ela sair do alcance.
- Não provoca: quem Desengajou; teleporte (p. 15, p. 190); movimento forçado que não use movimento, ação, Ação Bônus ou Reação da própria criatura.

### 3.12 Ataque Desarmado (Unarmed Strike) (p. 190)

Ataque corpo a corpo com o corpo, alvo a até 5 ft. Escolher um efeito a cada uso:

| Opção | Resolução |
|---|---|
| Dano (Damage) | Ataque: For + BP. Acerto: dano contundente = **1 + mod. For** |
| Agarrar (Grapple) | O alvo faz resistência de For **ou** Des (ele escolhe), CD = **8 + mod. For + BP**; falha: Agarrado. Exige alvo no máximo 1 tamanho maior e uma **mão livre** |
| Empurrar (Shove) | Alvo faz resistência de For ou Des (ele escolhe), mesma CD; falha: empurrado 5 ft **ou** Caído (escolha do atacante). Alvo no máximo 1 tamanho maior |

Agarrar e Empurrar não usam jogada de ataque (p. 190).

**Regras de agarrão (Grappling)** (p. 182):

- Uma agarrada por mão.
- Escapar: o Agarrado usa sua **ação** para testar For (Atletismo) ou Des (Acrobacia) contra a CD de escape.
- Termina se o agarrador ficar Incapacitado, se a distância exceder o alcance do agarrão, ou quando o agarrador soltar (sem ação).
- O agarrador pode arrastar o alvo; cada pé custa 1 pé extra, salvo alvo Miúdo ou 2+ tamanhos menor.

### 3.13 Duas armas e propriedade Leve (Light) (p. 89-90, p. 88)

- Ao usar a ação Atacar e atacar com arma Leve, pode fazer **1 ataque extra como Ação Bônus** mais tarde no mesmo turno, com **outra** arma Leve.
- No ataque extra **não** se soma o mod. de atributo ao dano, salvo se negativo.
- Maestria Nick: o ataque extra pode ser parte da ação Atacar (uma vez por turno).
- Estilo Combate com Duas Armas (Two-Weapon Fighting): soma o mod. ao dano do ataque extra se ainda não somar.

### 3.14 Dano, cura, 0 PV e morte (p. 16-18)

**Rolagem de dano** (p. 16): dados + modificadores. Penalidades podem levar a 0, nunca a negativo. Dano fixo sem rolagem não recebe mod. de atributo.

**Acerto Crítico** (p. 16): rolar **duas vezes todos os dados de dano do ataque** (inclusive dados extras como smites), somar e aplicar modificadores **uma vez**.

**Dano em vários alvos (Damage against Multiple Targets)** (p. 16): efeito que força resistências simultâneas rola o dano **uma vez** para todos. **Metade no sucesso** arredonda para baixo.

**Tipos de dano (Damage Types)** (p. 180): Ácido (Acid), Contundente (Bludgeoning), Frio (Cold), Fogo (Fire), Energia (Force), Elétrico (Lightning), Necrótico (Necrotic), Perfurante (Piercing), Veneno (Poison), Psíquico (Psychic), Radiante (Radiant), Cortante (Slashing), Trovejante (Thunder).

**Resistência, Vulnerabilidade, Imunidade** (p. 17):

- Resistência: metade (arredondar para baixo). Vulnerabilidade: dobro.
- Não acumulam: várias instâncias para o mesmo tipo contam como uma.
- Imunidade: não sofre aquele tipo (ou não é afetado pela condição).

**Ordem de aplicação** (p. 17):

1. Ajustes (bônus, penalidades, multiplicadores, incluindo a metade de uma resistência bem-sucedida, ver **S-20**);
2. Resistência;
3. Vulnerabilidade.

Exemplo do SRD: 28 de fogo, redução de 5 → 23; Resistência → 11; Vulnerabilidade → 22.

**PV Temporários (Temporary Hit Points)** (p. 18, p. 190):

- Perdidos primeiro; o excedente passa para os PV.
- Duram até acabar ou até terminar um DL.
- Não somam: ao receber novos, escolhe-se manter os atuais ou trocar.
- Não são PV nem cura; não podem ser curados; com 0 PV, recebê-los não desperta.

**Cura (Healing)** (p. 17): soma aos PV atuais; excedente acima do máximo se perde.

**Chegar a 0 PV** (p. 17):

| Caso | Resultado |
|---|---|
| Monstro | Morre na hora (o mestre pode tratar um indivíduo como personagem) |
| PV máximo 0 | Morre |
| **Dano massivo (Massive Damage):** personagem cai a 0 e o dano **restante ≥ PV máximo** | Morre |
| Demais | Inconsciente até recuperar qualquer PV; faz testes contra a morte |

**Testes contra a morte (Death Saving Throws)** (p. 17-18):

- No **início de cada turno** com 0 PV. 1d20, sem atributo: **10 ou mais** = sucesso.
- 3 sucessos: **Estável (Stable)**. 3 falhas: morre. Não precisam ser consecutivos.
- **1 natural = 2 falhas. 20 natural = recupera 1 PV.**
- Contadores zeram ao recuperar qualquer PV ou ficar estável.
- **Dano com 0 PV:** 1 falha; se for crítico, 2 falhas; se o dano **≥ PV máximo**, morre.

**Estabilizar** (p. 18, p. 97): ação Ajudar + Sab (Medicina) CD 10; ou Kit de Curandeiro (Healer's Kit), ação Usar, gasta 1 de 10 usos, sem teste.

- Estável: não faz testes, continua Inconsciente com 0 PV. Se sofrer dano, deixa de ser estável. Sem cura, recupera 1 PV após 1d4 horas (p. 18, p. 188).

**Nocautear (Knocking Out)** (p. 17, p. 184): quando um ataque **corpo a corpo** reduziria uma criatura a 0 PV, pode-se deixá-la com **1 PV** e Inconsciente. Ela inicia um Descanso Curto, ao fim do qual a condição termina (p. 17). A condição termina antes se recuperar qualquer PV ou receber primeiros socorros (ação, Sab (Medicina) CD 10).

**Morto (Dead)** (p. 180): sem PV; não recupera sem magia de ressurreição; perde sintonização com itens.

### 3.15 Descansos

**Descanso Curto (Short Rest)** (p. 187): 1 hora de atividade leve; exige ≥ 1 PV para começar.

- Gastar Dados de Vida (Hit Dice): para cada um, rolar + mod. Con e recuperar o total (**mínimo 1**); decide-se um a um.
- Recarrega habilidades que digam "Descanso Curto".
- Interrompido por: rolar iniciativa, conjurar magia que não seja truque, sofrer dano. Interrompido não dá benefício.

**Descanso Longo (Long Rest)** (p. 185): ao menos 8 horas (6 dormindo; até 2 de atividade leve); exige ≥ 1 PV; depois, esperar 16 horas para iniciar outro. Durante o sono há a condição Inconsciente.

Recupera: **todos os PV**; **todos os Dados de Vida gastos**; PV máximo reduzido volta ao normal; atributos reduzidos voltam; Exaustão −1; habilidades de DL. Também restaura slots de magia (p. 104) e encerra PV temporários (p. 18). Humano ganha Inspiração Heroica (p. 86).

- Interrompido por: rolar iniciativa, conjurar magia que não seja truque, sofrer dano, 1 hora de caminhada ou esforço. Com 1+ hora descansada, ganha o benefício de Descanso Curto. Pode retomar, com +1 hora por interrupção.
- Dados de Vida: 1 por nível, do tipo da classe (p. 22-23).

---

## 4. Condições (Conditions)

As 15 do Glossário. Condição não acumula consigo mesma, exceto Exaustão (p. 179).

| id | Condição | Efeitos (todos) | p. |
|---|---|---|---|
| blinded | Cego (Blinded) | Não vê; falha automática em teste que exija visão. Ataques contra você: vantagem. Seus ataques: desvantagem. | 177 |
| charmed | Enfeitiçado (Charmed) | Não pode atacar o encantador nem mirá-lo com habilidades ou efeitos mágicos que causem dano. O encantador tem vantagem em testes sociais contra você. | 178 |
| deafened | Surdo (Deafened) | Não ouve; falha automática em teste que exija audição. | 181 |
| exhaustion | Exaustão (Exhaustion) | Cumulativa em níveis; **morre no nível 6**. Testes de d20: −2 × nível. Deslocamento: −5 ft × nível. DL remove 1 nível; em 0 a condição acaba. | 181 |
| frightened | Amedrontado (Frightened) | Desvantagem em testes de atributo e ataques enquanto a fonte do medo estiver na linha de visão. Não pode se aproximar voluntariamente da fonte. | 182 |
| grappled | Agarrado (Grappled) | Deslocamento 0, não pode aumentar. Desvantagem em ataques contra quem não seja o agarrador. O agarrador pode arrastar/carregar (+1 pé por pé, salvo você Miúdo ou 2+ tamanhos menor). | 182 |
| incapacitated | Incapacitado (Incapacitated) | Sem ação, Ação Bônus ou Reação. Concentração quebrada. Não fala. Desvantagem na iniciativa se estiver assim ao rolar. | 184 |
| invisible | Invisível (Invisible) | Vantagem na iniciativa. Não é afetado por efeitos que exijam ver o alvo (salvo se o criador puder vê-lo); equipamento oculto. Ataques contra você: desvantagem; seus ataques: vantagem (não vale contra quem possa vê-lo). | 184 |
| paralyzed | Paralisado (Paralyzed) | Incapacitado. Deslocamento 0. Falha automática em resistências de For e Des. Ataques contra você: vantagem. Todo ataque que acerte é crítico se o atacante estiver a até 5 ft. | 186 |
| petrified | Petrificado (Petrified) | Vira substância inanimada (peso ×10, não envelhece). Incapacitado. Deslocamento 0. Ataques contra você: vantagem. Falha automática For e Des. Resistência a todo dano. Imunidade a Envenenado. | 186 |
| poisoned | Envenenado (Poisoned) | Desvantagem em ataques e testes de atributo. | 186 |
| prone | Caído (Prone) | Só rasteja ou gasta metade do Deslocamento (para baixo) para levantar; com Deslocamento 0 não levanta. Seus ataques: desvantagem. Ataque contra você: vantagem se atacante a até 5 ft; senão desvantagem. | 186 |
| restrained | Contido (Restrained) | Deslocamento 0. Ataques contra você: vantagem; seus ataques: desvantagem. Desvantagem em resistências de Des. | 187 |
| stunned | Atordoado (Stunned) | Incapacitado. Falha automática For e Des. Ataques contra você: vantagem. (O texto **não** zera o Deslocamento.) | 189 |
| unconscious | Inconsciente (Unconscious) | Incapacitado e Caído; larga o que segura; ao terminar, continua Caído. Deslocamento 0. Ataques contra você: vantagem. Falha automática For e Des. Acerto a até 5 ft é crítico. Não percebe o entorno. | 191 |

**Perigo usado como referência: Em Chamas (Burning)** (p. 178): 1d4 de fogo no início de cada turno; ação para apagar, ficando Caído. Não é condição.

---

## 5. Conjuração (Spellcasting)

### 5.1 Preparação, níveis e slots (p. 104)

- É preciso ter a magia preparada (ou item que a conceda).
- Paladino troca **uma** magia preparada ao fim de um DL (p. 54, p. 104).
- Magia "sempre preparada" não conta no limite.
- Nível 0 = truque (cantrip), sem slot. Nível 1+ gasta um slot **do nível da magia ou superior**; conjurada em slot superior, passa a ter aquele nível (upcast, quando a descrição prever ganho).
- DL restaura todos os slots.
- Conjurar sem slot: truques, rituais (+10 minutos; não aumenta de nível, p. 187), habilidades especiais, itens mágicos.
- **Armadura:** sem treino na armadura usada, não conjura (p. 104).

### 5.2 Um slot por turno (p. 105)

Em um turno só se pode **gastar um slot de magia**. Não se pode gastar slot com a ação de Magia e outro com Ação Bônus no mesmo turno. A restrição é sobre gastar slot: truques e conjurações sem slot não gastam.

### 5.3 Tempo de conjuração (p. 105)

Ação de Magia, Ação Bônus, Reação ou 1 minuto ou mais. Algumas magias de Ação Bônus ou Reação têm gatilho definido na própria entrada. Tempo longo exige ação de Magia em cada turno e Concentração; se quebrar, a magia falha sem gastar o slot.

### 5.4 Alcance e componentes (p. 105-106)

- Alcance: distância em pés, Toque (Touch: tocar dentro do seu alcance corpo a corpo) ou Pessoal (Self). Efeitos móveis não ficam presos ao alcance.
- **V:** fala em voz normal; impossível amordaçado ou em silêncio mágico.
- **S:** ao menos uma mão.
- **M:** mão livre (pode ser a mesma do S). Não consome, salvo texto. Sem custo e sem consumo, pode ser substituído por bolsa de componentes ou foco (o foco precisa ser empunhado, salvo descrição). Foco do Paladino: Símbolo Sagrado (Holy Symbol) (p. 54), que pode ser amuleto (usado ou empunhado), emblema em tecido ou **escudo**, ou relicário (empunhado) (p. 97).
- Não podendo fornecer um componente, não conjura. Ver **S-12**.

### 5.5 Duração e Concentração (p. 106, p. 179)

- Instantânea, tempo determinado ou Concentração. Magia de duração determinada pode ser encerrada pelo conjurador sem ação, se não Incapacitado.
- **Concentração (Concentration):**
  - Perde-a ao **começar** a conjurar outra magia de Concentração ou ativar outro efeito de Concentração.
  - Ao sofrer dano: resistência de **Constituição**, CD = **maior entre 10 e metade do dano** (para baixo), **máximo 30**.
  - Perde ao ficar Incapacitado ou morrer.
  - Pode encerrar quando quiser (sem ação).

### 5.6 Alvos (p. 106)

- Caminho livre: alvo não pode estar atrás de **cobertura total**.
- Pode escolher a si mesmo, salvo exigência de alvo hostil ou "outra criatura".
- Alvo inválido: nada acontece, mas o slot é gasto.
- "Que você possa ver" é exigência de magias específicas.

### 5.7 CD e ataque de magia (p. 106)

- CD = 8 + mod. de conjuração + BP.
- Ataque = mod. de conjuração + BP.

### 5.8 Efeitos combinados (p. 106)

Magias **diferentes** somam. A **mesma** magia não acumula: vale o efeito mais potente (ou o mais recente, se iguais) enquanto as durações se sobrepõem.

### 5.9 Áreas de efeito (Areas of Effect) (p. 177-191)

Regra geral (p. 177): há um ponto de origem. Um local é excluído se **todas** as linhas retas da origem até ele estiverem bloqueadas por **cobertura total**. Se a origem for colocada em ponto não visto com obstáculo no meio, ela surge no lado próximo do obstáculo.

| Forma | Definição | Origem incluída? | p. |
|---|---|---|---|
| Cone | Parte da origem numa direção. Largura em um ponto = distância desse ponto à origem. Efeito define o comprimento. | Não (salvo escolha do criador) | 179 |
| Linha (Line) | Caminho reto a partir da origem; efeito define comprimento e largura. | Não (salvo escolha) | 184 |
| Cubo (Cube) | Origem em qualquer ponto de uma face; efeito define a aresta. | Não (salvo escolha) | 179 |
| Cilindro (Cylinder) | Origem no centro do topo ou da base; raio e altura. | Sim | 180 |
| Emanação (Emanation) | Estende-se em todas as direções a partir de criatura ou objeto; move-se com a origem, salvo se instantânea ou estacionária. | Não (salvo escolha) | 181 |
| Esfera (Sphere) | Estende-se da origem em todas as direções; raio. | Sim | 188 |

**O SRD 5.2.1 não define como converter áreas em quadrados do grid.** As únicas regras de grid são as da seção 3.7 (p. 13). Os moldes do MVP estão em **S-2**.

---

## 6. Progressão

### 6.1 XP e nível (Character Advancement) (p. 23)

| Nível | XP | BP | Nível | XP | BP |
|---|---|---|---|---|---|
| 1 | 0 | +2 | 11 | 85.000 | +4 |
| 2 | 300 | +2 | 12 | 100.000 | +4 |
| 3 | 900 | +2 | 13 | 120.000 | +5 |
| 4 | 2.700 | +2 | 14 | 140.000 | +5 |
| 5 | 6.500 | +3 | 15 | 165.000 | +5 |
| 6 | 14.000 | +3 | 16 | 195.000 | +5 |
| 7 | 23.000 | +3 | 17 | 225.000 | +6 |
| 8 | 34.000 | +3 | 18 | 265.000 | +6 |
| 9 | 48.000 | +4 | 19 | 305.000 | +6 |
| 10 | 64.000 | +4 | 20 | 355.000 | +6 |

Iniciando em nível superior, o personagem tem o XP mínimo daquele nível (p. 24). Após o 20, o mestre pode dar 1 talento a cada 30.000 XP acima de 355.000 (p. 24).

### 6.2 Subir de nível (p. 23)

1. Escolher a classe (multiclasse fora do MVP).
2. +1 Dado de Vida; PV máximo += rolagem + mod. Con (**mínimo 1**) **ou** valor fixo.
3. Registrar habilidades e fazer escolhas.
4. Ajustar BP.
5. Ajustar modificadores. Se o mod. de Con subir 1, PV máximo sobe **1 por nível já alcançado** (retroativo), além do ganho do nível.

**PV fixos por nível (Fixed Hit Points by Class)** (p. 23)

| Classe | PV por nível |
|---|---|
| Bárbaro (Barbarian) | 7 + Con |
| Guerreiro, Paladino ou Patrulheiro (Fighter, Paladin, Ranger) | 6 + Con |
| Bardo, Clérigo, Druida, Monge, Ladino ou Bruxo | 5 + Con |
| Feiticeiro ou Mago (Sorcerer, Wizard) | 4 + Con |

Guerreiro e Paladino com Dado de Vida d10: `PVmax(n) = 10 + con + (n − 1) × (6 + con)`.

**PV no nível 1** (p. 22): Bárbaro 12 + Con; Guerreiro/Paladino/Patrulheiro 10 + Con; Bardo/Clérigo/Druida/Monge/Ladino/Bruxo 8 + Con; Feiticeiro/Mago 6 + Con.

### 6.3 Talentos na progressão

| Classe | Talento (Ability Score Improvement ou outro qualificado) | Dádiva Épica |
|---|---|---|
| Guerreiro (p. 47-48) | níveis 4, 6, 8, 12, 14, 16 | 19 |
| Paladino (p. 53, 55) | níveis 4, 8, 12, 16 | 19 |

Requisitos e regras de talentos na seção 10.

---

## 7. Guerreiro (Fighter)

### 7.1 Traços básicos (p. 47)

| Traço | Valor |
|---|---|
| Atributo principal | Força ou Destreza |
| Dado de Vida | d10 |
| Resistências proficientes | Força, Constituição |
| Perícias | escolher 2: Acrobacia, Adestrar Animais, Atletismo, História, Intuição, Intimidação, Persuasão, Percepção, Sobrevivência |
| Armas | simples e marciais |
| Armaduras | leves, médias, pesadas e escudos |
| Equipamento inicial | (A) Cota de malha, Espada grande, Mangual (Flail), 8 Azagaias, Pacote de Masmorra, 4 PO; (B) Couro batido, Cimitarra, Espada curta, Arco longo, 20 flechas, Aljava, Pacote de Masmorra, 11 PO; (C) 155 PO |

### 7.2 Tabela do Guerreiro, níveis 1-20 (Fighter Features) (p. 47)

| Nv | BP | Habilidades de classe | Retomar o Fôlego (usos) | Maestria em Armas |
|---|---|---|---|---|
| 1 | +2 | Fighting Style, Second Wind, Weapon Mastery | 2 | 3 |
| 2 | +2 | Action Surge (1 uso), Tactical Mind | 2 | 3 |
| 3 | +2 | Fighter Subclass | 2 | 3 |
| 4 | +2 | Ability Score Improvement | 3 | 4 |
| 5 | +3 | Extra Attack, Tactical Shift | 3 | 4 |
| 6 | +3 | Ability Score Improvement | 3 | 4 |
| 7 | +3 | Subclass feature | 3 | 4 |
| 8 | +3 | Ability Score Improvement | 3 | 4 |
| 9 | +4 | Indomitable (1 uso), Tactical Master | 3 | 4 |
| 10 | +4 | Subclass feature | 4 | 5 |
| 11 | +4 | Two Extra Attacks | 4 | 5 |
| 12 | +4 | Ability Score Improvement | 4 | 5 |
| 13 | +5 | Indomitable (2 usos), Studied Attacks | 4 | 5 |
| 14 | +5 | Ability Score Improvement | 4 | 5 |
| 15 | +5 | Subclass feature | 4 | 5 |
| 16 | +5 | Ability Score Improvement | 4 | 6 |
| 17 | +6 | Action Surge (2 usos), Indomitable (3 usos) | 4 | 6 |
| 18 | +6 | Subclass feature | 4 | 6 |
| 19 | +6 | Epic Boon | 4 | 6 |
| 20 | +6 | Three Extra Attacks | 4 | 6 |

### 7.3 Habilidades de classe

| Nv | Habilidade | Mecânica | p. |
|---|---|---|---|
| 1 | Estilo de Luta (Fighting Style) | Um talento de Estilo de Luta (Defense recomendado). A cada nível de Guerreiro pode trocá-lo por outro. | 47 |
| 1 | Retomar o Fôlego (Second Wind) | **Ação Bônus:** recupera **1d10 + nível de Guerreiro** PV. Usos pela tabela. Recupera **1 uso** no Descanso Curto e **todos** no DL. | 48 |
| 1 | Maestria em Armas (Weapon Mastery) | Usa a maestria de N tipos de armas simples ou marciais (coluna). Ao fim de um DL pode trocar **uma** escolha. | 48 |
| 2 | Surto de Ação (Action Surge) | No seu turno, **1 ação adicional**, exceto a ação de **Magia**. Recarrega em Descanso Curto ou Longo. No nível 17: 2 usos entre descansos, mas só **1 por turno**. | 48 |
| 2 | Mente Tática (Tactical Mind) | Ao **falhar em um teste de atributo**, gaste 1 uso de Second Wind: some 1d10 ao teste. Se ainda falhar, o uso **não** é gasto. | 48 |
| 3 | Subclasse (Fighter Subclass) | Campeão (Champion). Ganha as características da subclasse de nível ≤ nível de Guerreiro. | 48 |
| 4, 6, 8, 12, 14, 16 | Aumento de Atributo (Ability Score Improvement) | Talento ASI ou outro para o qual se qualifique. | 48 |
| 5 | Ataque Extra (Extra Attack) | 2 ataques ao usar a ação Atacar no seu turno. | 48 |
| 5 | Mudança Tática (Tactical Shift) | Ao ativar Second Wind com Ação Bônus, pode mover até **metade do Deslocamento** sem provocar Ataques de Oportunidade. | 48 |
| 9 | Indomável (Indomitable) | Ao **falhar em uma resistência**, rerrole com bônus = **nível de Guerreiro**; usa o novo resultado. 1 uso por DL; 2 no nível 13; 3 no nível 17. | 48 |
| 9 | Mestre Tático (Tactical Master) | Ao atacar com arma cuja maestria você pode usar, pode trocar aquela propriedade por **Push, Sap ou Slow** naquele ataque. | 48 |
| 11 | Dois Ataques Extras (Two Extra Attacks) | 3 ataques na ação Atacar. | 48 |
| 13 | Ataques Estudados (Studied Attacks) | Se errar um ataque contra uma criatura, tem **vantagem** no próximo ataque contra ela antes do fim do seu próximo turno. | 48 |
| 19 | Dádiva Épica (Epic Boon) | Talento de Dádiva Épica ou outro qualificado (Boon of Combat Prowess recomendado). | 48 |
| 20 | Três Ataques Extras (Three Extra Attacks) | 4 ataques na ação Atacar. | 48 |

### 7.4 Subclasse Campeão (Champion) (p. 49)

| Nv | Habilidade | Mecânica |
|---|---|---|
| 3 | Crítico Aprimorado (Improved Critical) | Ataques com **armas e Ataques Desarmados** podem ser críticos com **19 ou 20** no d20. (Não se aplica a ataques de magia.) |
| 3 | Atleta Notável (Remarkable Athlete) | Vantagem em **iniciativa** e em testes de **For (Atletismo)**. Logo após um crítico, pode mover até metade do Deslocamento sem provocar Ataques de Oportunidade. |
| 7 | Estilo de Luta Adicional (Additional Fighting Style) | Ganha outro talento de Estilo de Luta. |
| 10 | Guerreiro Heroico (Heroic Warrior) | Em combate, ao **começar o turno** sem Inspiração Heroica, pode dá-la a si mesmo. |
| 15 | Crítico Superior (Superior Critical) | Crítico com **18 a 20** (armas e desarmado). |
| 18 | Sobrevivente (Survivor) | **Desafiar a Morte (Defy Death):** vantagem em testes contra a morte; resultado **18-20** no d20 vale como 20. **Reagrupamento Heroico (Heroic Rally):** no início de cada turno, se Sangrando e com ≥ 1 PV, recupera **5 + mod. Con** PV. |

---

## 8. Paladino (Paladin)

### 8.1 Traços básicos (p. 53)

| Traço | Valor |
|---|---|
| Atributo principal | Força e Carisma |
| Dado de Vida | d10 |
| Resistências proficientes | Sabedoria, Carisma |
| Perícias | escolher 2: Atletismo, Intuição, Intimidação, Medicina, Persuasão, Religião |
| Armas | simples e marciais |
| Armaduras | leves, médias, pesadas e escudos |
| Equipamento inicial | (A) Cota de malha, Escudo, Espada longa, 6 Azagaias, Símbolo Sagrado, Pacote de Sacerdote, 9 PO; (B) 150 PO |

### 8.2 Tabela do Paladino, níveis 1-20 (Paladin Features) (p. 53)

| Nv | BP | Habilidades de classe | Canalizar Divindade | Magias preparadas | 1º | 2º | 3º | 4º | 5º |
|---|---|---|---|---|---|---|---|---|---|
| 1 | +2 | Lay On Hands, Spellcasting, Weapon Mastery | — | 2 | 2 | — | — | — | — |
| 2 | +2 | Fighting Style, Paladin’s Smite | — | 3 | 2 | — | — | — | — |
| 3 | +2 | Channel Divinity, Paladin Subclass | 2 | 4 | 3 | — | — | — | — |
| 4 | +2 | Ability Score Improvement | 2 | 5 | 3 | — | — | — | — |
| 5 | +3 | Extra Attack, Faithful Steed | 2 | 6 | 4 | 2 | — | — | — |
| 6 | +3 | Aura of Protection | 2 | 6 | 4 | 2 | — | — | — |
| 7 | +3 | Subclass feature | 2 | 7 | 4 | 3 | — | — | — |
| 8 | +3 | Ability Score Improvement | 2 | 7 | 4 | 3 | — | — | — |
| 9 | +4 | Abjure Foes | 2 | 9 | 4 | 3 | 2 | — | — |
| 10 | +4 | Aura of Courage | 2 | 9 | 4 | 3 | 2 | — | — |
| 11 | +4 | Radiant Strikes | 3 | 10 | 4 | 3 | 3 | — | — |
| 12 | +4 | Ability Score Improvement | 3 | 10 | 4 | 3 | 3 | — | — |
| 13 | +5 | — | 3 | 11 | 4 | 3 | 3 | 1 | — |
| 14 | +5 | Restoring Touch | 3 | 11 | 4 | 3 | 3 | 1 | — |
| 15 | +5 | Subclass feature | 3 | 12 | 4 | 3 | 3 | 2 | — |
| 16 | +5 | Ability Score Improvement | 3 | 12 | 4 | 3 | 3 | 2 | — |
| 17 | +6 | — | 3 | 14 | 4 | 3 | 3 | 3 | 1 |
| 18 | +6 | Aura Expansion | 3 | 14 | 4 | 3 | 3 | 3 | 1 |
| 19 | +6 | Epic Boon | 3 | 15 | 4 | 3 | 3 | 3 | 2 |
| 20 | +6 | Subclass feature | 3 | 15 | 4 | 3 | 3 | 3 | 2 |

### 8.3 Habilidades de classe

| Nv | Habilidade | Mecânica | p. |
|---|---|---|---|
| 1 | Imposição de Mãos (Lay On Hands) | Reserva = **5 × nível de Paladino** PV, restaurada no DL. **Ação Bônus**, tocar criatura (pode ser você): restaura qualquer quantidade até o restante. Gastando **5 PV** da reserva remove Envenenado (esses 5 não curam). | 53-54 |
| 1 | Conjuração (Spellcasting) | Atributo: **Carisma**. Foco: Símbolo Sagrado. Slots e preparadas pela tabela. Nível 1: escolher 2 magias de 1º círculo (recomendadas Heroism e Searing Smite). As magias devem ser de círculo para o qual há slot. Troca **1** por DL. Slots voltam no DL. | 54 |
| 1 | Maestria em Armas (Weapon Mastery) | Maestria de **2** tipos de armas com proficiência; ao fim de um DL pode trocar os tipos escolhidos. | 54 |
| 2 | Estilo de Luta (Fighting Style) | Um talento de Estilo de Luta **ou** Guerreiro Abençoado (Blessed Warrior): 2 truques de Clérigo (recomendados Guidance e Sacred Flame), contam como magias de Paladino, usam Carisma; a cada nível pode trocar 1. | 54 |
| 2 | Castigo do Paladino (Paladin’s Smite) | **Divine Smite** sempre preparada. Pode conjurá-la **1 vez sem gastar slot**; recarrega no DL. | 54 |
| 3 | Canalizar Divindade (Channel Divinity) | 2 usos (3 a partir do nível 11). Recupera **1** no Descanso Curto, todos no DL. A cada uso, escolher um efeito. CD de resistência = CD de magia. | 54-55 |
| 3 | Sentido Divino (Divine Sense) | Efeito de Canalizar. **Ação Bônus**; por 10 minutos ou até ficar Incapacitado, sabe a localização e o tipo de Celestiais, Ínferos e Mortos-vivos a até 60 ft, e detecta lugares/objetos consagrados ou profanados (como Hallow). | 55 |
| 3 | Subclasse (Paladin Subclass) | Juramento de Devoção (Oath of Devotion). | 55 |
| 4, 8, 12, 16 | Aumento de Atributo | Talento ASI ou outro qualificado. | 55 |
| 5 | Ataque Extra (Extra Attack) | 2 ataques na ação Atacar. | 55 |
| 5 | Corcel Fiel (Faithful Steed) | **Find Steed** sempre preparada; 1 conjuração sem slot por DL. | 55 |
| 6 | Aura de Proteção (Aura of Protection) | **Emanação de 10 ft**; inativa se você estiver Incapacitado. Você e aliados na aura somam **mod. Car (mínimo +1)** a **resistências**. Com mais de um Paladino, a criatura beneficia-se de só uma aura por vez (ela escolhe). | 55 |
| 9 | Repelir Inimigos (Abjure Foes) | **Ação de Magia**, 1 uso de Canalizar. Alvos: até **mod. Car (mínimo 1)** criaturas que veja a até 60 ft. Resistência de **Sab** ou Amedrontado por 1 minuto **ou até sofrer dano**. Amedrontado assim, no turno só pode **uma** dentre: mover, ação ou Ação Bônus. | 55 |
| 10 | Aura de Coragem (Aura of Courage) | Você e aliados na aura têm **imunidade a Amedrontado**; aliado já amedrontado que entre ignora a condição enquanto estiver nela. | 55 |
| 11 | Golpes Radiantes (Radiant Strikes) | Ao **acertar com jogada de ataque** usando **arma corpo a corpo ou Ataque Desarmado**: +**1d8 radiante**. | 55 |
| 14 | Toque Restaurador (Restoring Touch) | Ao usar Imposição de Mãos, remove uma ou mais: Cego, Enfeitiçado, Surdo, Amedrontado, Paralisado, Atordoado. **5 PV** da reserva por condição (não curam). | 55 |
| 18 | Expansão da Aura (Aura Expansion) | A Aura de Proteção passa a **30 ft**. | 55 |
| 19 | Dádiva Épica (Epic Boon) | Talento de Dádiva Épica ou outro (Boon of Truesight recomendado). | 55 |

### 8.4 Juramento de Devoção (Oath of Devotion) (p. 56-57)

**Preceitos:** Que sua palavra seja sua promessa; proteja os fracos e nunca tema agir; que seus feitos honrados sirvam de exemplo (p. 56).

**Magias do Juramento (Oath of Devotion Spells)**, sempre preparadas, não contam no limite (p. 56, p. 54):

| Nível de Paladino | Magias |
|---|---|
| 3 | Protection from Evil and Good, Shield of Faith |
| 5 | Aid, Zone of Truth |
| 9 | Beacon of Hope, Dispel Magic |
| 13 | Freedom of Movement, Guardian of Faith |
| 17 | Commune, Flame Strike |

| Nv | Habilidade | Mecânica | p. |
|---|---|---|---|
| 3 | Arma Sagrada (Sacred Weapon) | **Ao realizar a ação Atacar**, gasta 1 uso de Canalizar para imbuir **uma arma corpo a corpo que esteja empunhando**. Por **10 minutos** ou até usar de novo: **+mod. Car (mínimo +1)** nas jogadas de ataque com ela; a cada acerto, causa o tipo normal **ou radiante**. Emite luz plena 20 ft + penumbra 20 ft. Pode encerrar sem ação; termina se deixar de portar a arma. | 56 |
| 7 | Aura de Devoção (Aura of Devotion) | Você e aliados na Aura de Proteção têm **imunidade a Enfeitiçado**; aliado enfeitiçado que entre ignora a condição enquanto estiver nela. | 56 |
| 15 | Castigo Protetor (Smite of Protection) | Sempre que conjurar Divine Smite, você e aliados têm **Meia Cobertura** enquanto na aura, **até o início do seu próximo turno**. | 57 |
| 20 | Nimbo Sagrado (Holy Nimbus) | **Ação Bônus**; 10 minutos ou até encerrar (sem ação). **Proteção Sagrada (Holy Ward):** vantagem em resistências forçadas por Ínfero ou Morto-vivo. **Dano Radiante:** inimigo que **começa o turno na aura** sofre radiante = **mod. Car + BP**. **Luz Solar (Sunlight):** a aura fica com luz plena solar. 1 uso por DL; pode restaurar gastando um **slot de 5º círculo** (sem ação). | 57 |

### 8.5 Lista de magias do Paladino (Paladin Spell List) (p. 55-56)

C = Concentração; R = Ritual; M = exige material específico.

| Círculo | Magia | Escola | Especial |
|---|---|---|---|
| 1 | Bênção (Bless) | Enchantment | C, M |
| 1 | Comando (Command) | Enchantment | — |
| 1 | Curar Ferimentos (Cure Wounds) | Abjuration | — |
| 1 | Detectar o Bem e o Mal (Detect Evil and Good) | Divination | C |
| 1 | Detectar Magia (Detect Magic) | Divination | C, R |
| 1 | Detectar Veneno e Doença (Detect Poison and Disease) | Divination | C, R |
| 1 | Favor Divino (Divine Favor) | Transmutation | — |
| 1 | Destruição Divina (Divine Smite) | Evocation | — |
| 1 | Heroísmo (Heroism) | Enchantment | C |
| 1 | Proteção contra o Bem e o Mal (Protection from Evil and Good) | Abjuration | C, M |
| 1 | Purificar Alimentos e Bebidas (Purify Food and Drink) | Transmutation | R |
| 1 | Destruição Cauterizante (Searing Smite) | Evocation | — |
| 1 | Escudo da Fé (Shield of Faith) | Abjuration | C |
| 2 | Auxílio (Aid) | Abjuration | — |
| 2 | Convocar Montaria (Find Steed) | Conjuration | — |
| 2 | Repouso Tranquilo (Gentle Repose) | Necromancy | R, M |
| 2 | Restauração Menor (Lesser Restoration) | Abjuration | — |
| 2 | Localizar Objeto (Locate Object) | Divination | C |
| 2 | Arma Mágica (Magic Weapon) | Transmutation | — |
| 2 | Oração de Cura (Prayer of Healing) | Abjuration | — |
| 2 | Proteção contra Veneno (Protection from Poison) | Abjuration | — |
| 2 | Destruição Reluzente (Shining Smite) | Transmutation | C |
| 2 | Vínculo Protetor (Warding Bond) | Abjuration | M |
| 2 | Zona da Verdade (Zone of Truth) | Enchantment | — |
| 3 | Criar Alimentos e Água (Create Food and Water) | Conjuration | — |
| 3 | Luz do Dia (Daylight) | Evocation | — |
| 3 | Dissipar Magia (Dispel Magic) | Abjuration | — |
| 3 | Círculo Mágico (Magic Circle) | Abjuration | M |
| 3 | Remover Maldição (Remove Curse) | Abjuration | — |
| 3 | Revivificar (Revivify) | Necromancy | M |
| 4 | Aura de Vida (Aura of Life) | Abjuration | C |
| 4 | Banimento (Banishment) | Abjuration | C |
| 4 | Proteção contra a Morte (Death Ward) | Abjuration | — |
| 4 | Localizar Criatura (Locate Creature) | Divination | C |
| 5 | Dissipar o Bem e o Mal (Dispel Evil and Good) | Abjuration | C |
| 5 | Missão (Geas) | Enchantment | — |
| 5 | Restauração Maior (Greater Restoration) | Abjuration | M |
| 5 | Reviver os Mortos (Raise Dead) | Necromancy | M |

Totais: 13 de 1º, 11 de 2º, 6 de 3º, 4 de 4º, 4 de 5º = 38. Beacon of Hope, Freedom of Movement, Guardian of Faith, Commune e Flame Strike aparecem só nas magias do Juramento.

---

## 9. Magias automatizadas

### 9.1 Quadro geral

| Magia | Círculo / escola | Tempo | Alcance | Componentes | Duração | Conc. | p. |
|---|---|---|---|---|---|---|---|
| Bênção (Bless) | 1, Enchantment | Ação (Magia) | 30 ft | V, S, M (Símbolo Sagrado 5+ PO) | até 1 min | **Sim** | 113 |
| Comando (Command) | 1, Enchantment | Ação | 60 ft | V | Instantânea | Não | 116 |
| Curar Ferimentos (Cure Wounds) | 1, Abjuration | Ação | Toque | V, S | Instantânea | Não | 121 |
| Favor Divino (Divine Favor) | 1, Transmutation | **Ação Bônus** | Pessoal | V, S | 1 min | **Não** | 125 |
| Destruição Divina (Divine Smite) | 1, Evocation | **Ação Bônus imediatamente após acertar** com arma corpo a corpo ou Ataque Desarmado | Pessoal | V | Instantânea | Não | 125 |
| Heroísmo (Heroism) | 1, Enchantment | Ação | Toque | V, S | até 1 min | **Sim** | 140 |
| Destruição Cauterizante (Searing Smite) | 1, Evocation | **Ação Bônus imediatamente após acertar** com arma corpo a corpo ou Ataque Desarmado | Pessoal | V | 1 min | **Não** | 160 |
| Escudo da Fé (Shield of Faith) | 1, Abjuration | Ação Bônus | 60 ft | V, S, M (pergaminho de oração) | até 10 min | **Sim** | 162 |
| Proteção contra o Bem e o Mal (Protection from Evil and Good) | 1, Abjuration | Ação | Toque | V, S, M (frasco de Água Benta 25+ PO, **consumido**) | até 10 min | **Sim** | 157 |
| Auxílio (Aid) | 2, Abjuration | Ação | 30 ft | V, S, M (tira de pano branco) | 8 h | Não | 107 |
| Destruição Reluzente (Shining Smite) | 2, Transmutation | **Ação Bônus imediatamente após acertar uma criatura** com arma corpo a corpo ou Ataque Desarmado | Pessoal | V | até 1 min | **Sim** | 162 |
| Restauração Menor (Lesser Restoration) | 2, Abjuration | **Ação Bônus** | Toque | V, S | Instantânea | Não | 144 |
| Chama Sagrada (Sacred Flame) | Truque, Evocation (lista de Clérigo) | Ação | 60 ft | V, S | Instantânea | Não | 159 |
| Orientação (Guidance) | Truque, Divination (Clérigo, Druida) | Ação | Toque | V, S | até 1 min | **Sim** | 138 |

Sacred Flame e Guidance não estão na lista do Paladino; chegam por Iniciado em Magia (Magic Initiate, p. 87) ou Blessed Warrior (p. 54).

### 9.2 Efeitos e escalonamento

| Magia | Efeito | Slot superior / nível |
|---|---|---|
| Bless | Até **3** criaturas. Cada alvo soma **1d4** a **jogadas de ataque e resistências**. | +1 alvo por nível de slot acima de 1 |
| Command | 1 criatura que veja. Resistência de **Sab**; falha: cumpre a ordem **no próximo turno dela**. Opções: **Approach** (vem pela rota mais curta e direta; encerra o turno se chegar a 5 ft); **Drop** (larga o que segura e encerra o turno); **Flee** (gasta o turno afastando-se pelo meio mais rápido); **Grovel** (fica Caída e encerra o turno); **Halt** (não se move nem usa ação ou Ação Bônus). | +1 criatura por nível acima de 1 |
| Cure Wounds | Recupera **2d8 + mod. de conjuração**. | +**2d8** por nível acima de 1 |
| Divine Favor | Seus ataques **com armas** causam +**1d4 radiante** ao acertar. | — (não há) |
| Divine Smite | Alvo sofre +**2d8 radiante** do ataque; +**1d8** se Ínfero ou Morto-vivo. | +**1d8** por nível acima de 1 |
| Heroism | Criatura **voluntária** tocada: imune a Amedrontado e ganha **PV temporários = mod. de conjuração no início de cada turno dela**. | +1 alvo por nível acima de 1 |
| Searing Smite | Ao acertar: +**1d6 de fogo** no ataque. No **início de cada turno do alvo**, ele sofre **1d6 de fogo** e **depois** faz resistência de **Con**; sucesso encerra, falha mantém. | **Todo** o dano +1d6 por nível acima de 1 |
| Shield of Faith | Uma criatura à escolha: **+2 CA**. | — |
| Protection from Evil and Good | 1 criatura voluntária protegida contra Aberrações, Celestiais, Elementais, Feéricos, Ínferos e Mortos-vivos: eles têm **desvantagem** em ataques contra ela; ela não pode ser possuída nem ficar Enfeitiçada ou Amedrontada por eles; se já estiver, tem vantagem em novas resistências contra o efeito. | — |
| Aid | Até **3** criaturas: PV máximo **e** atuais **+5** pela duração. | +**5** por nível acima de **2** |
| Shining Smite | Alvo sofre +**2d6 radiante** do ataque. Pela duração: emite luz plena 5 ft; **ataques contra ele têm vantagem**; não se beneficia de Invisível. | +**1d6** por nível acima de 2 |
| Lesser Restoration | Encerra **uma** condição: Cego, Surdo, Paralisado ou Envenenado. | — |
| Sacred Flame | Criatura que veja: resistência de **Des** ou **1d8 radiante** (sucesso: nada). **Meia cobertura e ¾ não ajudam** nesta resistência. | 2d8 no nível de personagem 5; 3d8 no 11; 4d8 no 17 |
| Guidance | Criatura voluntária; escolher **uma perícia**: soma **1d4** a testes de atributo com ela. | — |

**Notas de interação dos castigos (smites):**

- São magias: gastam **Ação Bônus**, exigem V, e (salvo a conjuração gratuita de Divine Smite) gastam slot, sujeitas ao limite de um slot por turno (p. 105).
- Como exigem Ação Bônus, só um castigo por turno e apenas quando houver Ação Bônus disponível, isto é, no próprio turno (p. 10, p. 177). Ver **S-17**.
- O dano extra é dado de dano do ataque: **dobra em crítico** (p. 16).

---

## 10. Espécies, antecedentes e talentos

Espécies **não** dão bônus de atributo; os aumentos vêm do antecedente (p. 83-84). Todas as espécies do SRD são Humanoides (p. 83).

### 10.1 Humano (Human) (p. 86)

Tamanho Médio ou Pequeno (escolhido ao selecionar). Deslocamento **30 ft**.

| Traço | Mecânica |
|---|---|
| Engenhoso (Resourceful) | Ganha Inspiração Heroica ao terminar um DL. |
| Hábil (Skillful) | Proficiência em **1 perícia** à escolha. |
| Versátil (Versatile) | Ganha **1 talento de Origem** à escolha (Skilled recomendado). |

### 10.2 Draconato (Dragonborn) (p. 84)

Médio. Deslocamento **30 ft**.

**Ancestrais Dracônicos (Draconic Ancestors)**

| Dragão | Tipo de dano |
|---|---|
| Negro (Black) | Ácido |
| Azul (Blue) | Elétrico |
| Latão (Brass) | Fogo |
| Bronze (Bronze) | Elétrico |
| Cobre (Copper) | Ácido |
| Ouro (Gold) | Fogo |
| Verde (Green) | Veneno |
| Vermelho (Red) | Fogo |
| Prata (Silver) | Frio |
| Branco (White) | Frio |

| Traço | Mecânica |
|---|---|
| Sopro Dracônico (Breath Weapon) | Na **ação Atacar**, substitui **um dos ataques**. Área escolhida a cada uso: **Cone de 15 ft** ou **Linha de 30 ft × 5 ft**. Cada criatura na área: resistência de **Des**, CD **8 + mod. Con + BP**. Falha: dano do tipo do ancestral; sucesso: metade. Dano **1d10**; **2d10** no nível 5; **3d10** no 11; **4d10** no 17 (nível de personagem). Usos = **BP**, todos recuperados no DL. |
| Resistência a Dano (Damage Resistance) | Resistência ao tipo do ancestral. |
| Visão no Escuro (Darkvision) | 60 ft. |
| Voo Dracônico (Draconic Flight) | Nível de personagem **5**: **Ação Bônus**, asas por 10 minutos (ou até recolher sem ação, ou ficar Incapacitado); Deslocamento de voo = Deslocamento. 1 uso por DL. |

### 10.3 Orc (p. 86)

Médio. Deslocamento **30 ft**.

| Traço | Mecânica |
|---|---|
| Surto de Adrenalina (Adrenaline Rush) | **Disparada como Ação Bônus**; ao fazê-lo ganha **PV temporários = BP**. Usos = **BP**, todos recuperados em Descanso **Curto ou Longo**. |
| Visão no Escuro (Darkvision) | 120 ft. |
| Resistência Implacável (Relentless Endurance) | Ao ser reduzido a 0 PV **sem morrer na hora**, pode ficar com **1 PV**. 1 uso por DL. |

### 10.4 Antecedentes (Backgrounds) (p. 83)

Partes: 3 atributos (+2/+1 ou +1/+1/+1, máx. 20), talento de Origem fixo, 2 perícias, 1 ferramenta, equipamento (pacote A ou 50 PO).

| | Acólito (Acolyte) | Soldado (Soldier) |
|---|---|---|
| Atributos | Int, Sab, Car | For, Des, Con |
| Talento | Magic Initiate (Cleric) | Savage Attacker |
| Perícias | Intuição, Religião | Atletismo, Intimidação |
| Ferramenta | Suprimentos de Calígrafo (Calligrapher’s Supplies) | um Conjunto de Jogos (Gaming Set) |
| Equipamento (A) | Suprimentos de calígrafo, Livro (orações), Símbolo Sagrado, Pergaminho (10 folhas), Manto (Robe), 8 PO | Lança, Arco curto, 20 flechas, Conjunto de jogos, Kit de Curandeiro, Aljava, Roupas de viajante, 14 PO |

O SRD também traz Criminal e Sage (p. 83), fora do MVP.

### 10.5 Talentos (Feats) (p. 87-88)

Regras (p. 87): é preciso cumprir o pré-requisito; um talento só pode ser pego uma vez, salvo "Repetível (Repeatable)". Pré-requisito de classe exige ao menos 1 nível nela.

**Origem (Origin)** (p. 87)

| Talento | Mecânica |
|---|---|
| Alerta (Alert) | Soma BP à iniciativa. Logo após rolar, pode trocar sua iniciativa com a de um aliado voluntário (nenhum dos dois Incapacitado). |
| Iniciado em Magia (Magic Initiate) | 2 truques da lista de Clérigo, Druida ou Mago; atributo de conjuração Int, Sab ou Car (escolhido). 1 magia de 1º círculo da mesma lista, sempre preparada; 1 conjuração sem slot por DL; também pode usar slots. Ao ganhar nível, pode trocar uma das magias escolhidas por outra do mesmo círculo e lista. Repetível com lista diferente. |
| Atacante Selvagem (Savage Attacker) | **1 vez por turno**, ao acertar com **arma**, rola os dados de dano **da arma** duas vezes e usa qualquer um dos resultados. |
| Habilidoso (Skilled) | Proficiência em 3 perícias ou ferramentas, em qualquer combinação. Repetível. |

**Gerais (General)** (p. 87)

| Talento | Pré-requisito | Mecânica |
|---|---|---|
| Aumento de Atributo (Ability Score Improvement) | nível 4+ | +2 em um atributo **ou** +1 em dois; máx. 20. Repetível. |
| Agarrador (Grappler) | nível 4+, For ou Des 13+ | +1 For ou Des (máx. 20). **1 vez por turno**, ao acertar um Ataque Desarmado na ação Atacar do seu turno, aplica Dano **e** Agarrar. Vantagem em ataques contra quem você agarra. Sem custo extra de movimento para arrastar agarrado do seu tamanho ou menor. |

**Estilo de Luta (Fighting Style)** (p. 87-88). Pré-requisito: habilidade Fighting Style.

| Talento | Mecânica |
|---|---|
| Arquearia (Archery) | +2 em ataques com **armas à distância**. |
| Defesa (Defense) | **+1 CA** usando armadura leve, média ou pesada. |
| Luta com Armas Grandes (Great Weapon Fighting) | Ao rolar dano de ataque com arma **corpo a corpo empunhada com duas mãos** (propriedade Two-Handed ou Versatile), 1 e 2 em dado de dano podem valer **3**. |
| Combate com Duas Armas (Two-Weapon Fighting) | No ataque extra da propriedade Light, soma o mod. de atributo ao dano (se ainda não somar). |

**Dádivas Épicas (Epic Boon)** (p. 88). Pré-requisito: nível 19+. Todas dão +1 em atributo, **máximo 30**.

| Talento | Atributo do +1 | Benefício |
|---|---|---|
| Proeza de Combate (Boon of Combat Prowess) | qualquer | **Mira Inigualável (Peerless Aim):** ao errar uma jogada de ataque, pode acertar. 1 vez até o início do seu próximo turno. |
| Viagem Dimensional (Boon of Dimensional Travel) | qualquer | Logo após a ação Atacar ou Magia, teleporta até 30 ft para espaço livre visível. |
| Destino (Boon of Fate) | qualquer | Quando você ou criatura a 60 ft passa ou falha num teste de d20, rola 2d4 e aplica como bônus ou penalidade. 1 uso até rolar iniciativa ou terminar um descanso. |
| Ofensiva Irresistível (Boon of Irresistible Offense) | For ou Des | Seu dano contundente, perfurante e cortante ignora Resistência. Com 20 natural no ataque, dano extra = valor do atributo aumentado por este talento, do tipo do ataque. |
| Recordação de Magia (Boon of Spell Recall), exige Conjuração | Int, Sab ou Car | Ao conjurar com slot de 1º a 4º, rola 1d4; se igual ao nível do slot, o slot não é gasto. |
| Espírito Noturno (Boon of the Night Spirit) | qualquer | Em penumbra ou escuridão: Ação Bônus para ficar Invisível (acaba após ação, Ação Bônus ou Reação); Resistência a todo dano exceto psíquico e radiante. |
| Visão Verdadeira (Boon of Truesight) | qualquer | Visão Verdadeira 60 ft. |

---

## 11. Equipamento

Moedas: 1 PO = 10 PP = 100 PC; 1 PE = ½ PO; 1 PL = 10 PO (p. 89). Abaixo: PO (GP), PP (SP), PC (CP); peso em libras.

### 11.1 Armas (Weapons) (p. 91)

**Simples corpo a corpo (Simple Melee)**

| Arma | Dano | Propriedades | Maestria | Peso | Custo |
|---|---|---|---|---|---|
| Clava (Club) | 1d4 contundente | Light | Slow | 2 | 1 PP |
| Adaga (Dagger) | 1d4 perfurante | Finesse, Light, Thrown (20/60) | Nick | 1 | 2 PO |
| Clava grande (Greatclub) | 1d8 contundente | Two-Handed | Push | 10 | 2 PP |
| Machadinha (Handaxe) | 1d6 cortante | Light, Thrown (20/60) | Vex | 2 | 5 PO |
| Azagaia (Javelin) | 1d6 perfurante | Thrown (30/120) | Slow | 2 | 5 PP |
| Martelo leve (Light Hammer) | 1d4 contundente | Light, Thrown (20/60) | Nick | 2 | 2 PO |
| Maça (Mace) | 1d6 contundente | — | Sap | 4 | 5 PO |
| Bordão (Quarterstaff) | 1d6 contundente | Versatile (1d8) | Topple | 4 | 2 PP |
| Foice curta (Sickle) | 1d4 cortante | Light | Nick | 2 | 1 PO |
| Lança (Spear) | 1d6 perfurante | Thrown (20/60), Versatile (1d8) | Sap | 3 | 1 PO |

**Simples à distância (Simple Ranged)**

| Arma | Dano | Propriedades | Maestria | Peso | Custo |
|---|---|---|---|---|---|
| Dardo (Dart) | 1d4 perfurante | Finesse, Thrown (20/60) | Vex | 1/4 | 5 PC |
| Besta leve (Light Crossbow) | 1d8 perfurante | Ammunition (80/320; virote), Loading, Two-Handed | Slow | 5 | 25 PO |
| Arco curto (Shortbow) | 1d6 perfurante | Ammunition (80/320; flecha), Two-Handed | Vex | 2 | 25 PO |
| Funda (Sling) | 1d4 contundente | Ammunition (30/120; bala) | Slow | — | 1 PP |

**Marciais corpo a corpo (Martial Melee)**

| Arma | Dano | Propriedades | Maestria | Peso | Custo |
|---|---|---|---|---|---|
| Machado de batalha (Battleaxe) | 1d8 cortante | Versatile (1d10) | Topple | 4 | 10 PO |
| Mangual (Flail) | 1d8 contundente | — | Sap | 2 | 10 PO |
| Glaive (Glaive) | 1d10 cortante | Heavy, Reach, Two-Handed | Graze | 6 | 20 PO |
| Machado grande (Greataxe) | 1d12 cortante | Heavy, Two-Handed | Cleave | 7 | 30 PO |
| Espada grande (Greatsword) | 2d6 cortante | Heavy, Two-Handed | Graze | 6 | 50 PO |
| Alabarda (Halberd) | 1d10 cortante | Heavy, Reach, Two-Handed | Cleave | 6 | 20 PO |
| Lança de cavalaria (Lance) | 1d10 perfurante | Heavy, Reach, Two-Handed (salvo montado) | Topple | 6 | 10 PO |
| Espada longa (Longsword) | 1d8 cortante | Versatile (1d10) | Sap | 3 | 15 PO |
| Malho (Maul) | 2d6 contundente | Heavy, Two-Handed | Topple | 10 | 10 PO |
| Maça-estrela (Morningstar) | 1d8 perfurante | — | Sap | 4 | 15 PO |
| Pique (Pike) | 1d10 perfurante | Heavy, Reach, Two-Handed | Push | 18 | 5 PO |
| Rapieira (Rapier) | 1d8 perfurante | Finesse | Vex | 2 | 25 PO |
| Cimitarra (Scimitar) | 1d6 cortante | Finesse, Light | Nick | 3 | 25 PO |
| Espada curta (Shortsword) | 1d6 perfurante | Finesse, Light | Vex | 2 | 10 PO |
| Tridente (Trident) | 1d8 perfurante | Thrown (20/60), Versatile (1d10) | Topple | 4 | 5 PO |
| Martelo de guerra (Warhammer) | 1d8 contundente | Versatile (1d10) | Push | 5 | 15 PO |
| Picareta de guerra (War Pick) | 1d8 perfurante | Versatile (1d10) | Sap | 2 | 5 PO |
| Chicote (Whip) | 1d4 cortante | Finesse, Reach | Slow | 3 | 2 PO |

**Marciais à distância (Martial Ranged)**

| Arma | Dano | Propriedades | Maestria | Peso | Custo |
|---|---|---|---|---|---|
| Zarabatana (Blowgun) | 1 perfurante | Ammunition (25/100; agulha), Loading | Vex | 1 | 10 PO |
| Besta de mão (Hand Crossbow) | 1d6 perfurante | Ammunition (30/120; virote), Light, Loading | Vex | 3 | 75 PO |
| Besta pesada (Heavy Crossbow) | 1d10 perfurante | Ammunition (100/400; virote), Heavy, Loading, Two-Handed | Push | 18 | 50 PO |
| Arco longo (Longbow) | 1d8 perfurante | Ammunition (150/600; flecha), Heavy, Two-Handed | Slow | 2 | 50 PO |
| Mosquete (Musket) | 1d12 perfurante | Ammunition (40/120; bala), Loading, Two-Handed | Slow | 10 | 500 PO |
| Pistola (Pistol) | 1d10 perfurante | Ammunition (30/90; bala), Loading | Vex | 3 | 250 PO |

### 11.2 Propriedades (Properties) (p. 89-90)

- Proficiência: qualquer um pode empunhar, mas só proficiente soma BP no ataque (p. 89).
- Corpo a corpo ataca alvo a até 5 ft; arma à distância ataca mais longe (p. 89).

| Propriedade | Regra |
|---|---|
| Munição (Ammunition) | Só ataca à distância com munição; cada ataque gasta 1; sacar faz parte do ataque (mão livre para carregar arma de uma mão). Após o combate, 1 minuto recupera **metade** (para baixo). |
| Acuidade (Finesse) | For ou Des à escolha, o **mesmo** no ataque e no dano. |
| Pesada (Heavy) | Desvantagem se corpo a corpo com **For < 13**, ou à distância com **Des < 13**. |
| Leve (Light) | Ver 3.13. |
| Recarga (Loading) | Só 1 projétil por ação, Ação Bônus ou Reação, independentemente do número de ataques. |
| Alcance de projétil (Range) | Normal/longo; desvantagem além do normal; nada além do longo. |
| Alcance estendido (Reach) | +5 ft de alcance, inclusive Ataques de Oportunidade. |
| Arremesso (Thrown) | Pode arremessar como ataque à distância e sacar como parte do ataque. Arma corpo a corpo usa o **mesmo mod.** do ataque corpo a corpo. |
| Duas Mãos (Two-Handed) | Exige duas mãos ao atacar. |
| Versátil (Versatile) | Uma ou duas mãos; o dano entre parênteses vale com duas mãos em ataque corpo a corpo. |

**Arma improvisada (Improvised Weapon)** (p. 183): sem BP; 1d4 (tipo decidido pelo mestre); arremesso 20/60. Arma à distância usada corpo a corpo, ou corpo a corpo sem Thrown arremessada, conta como improvisada.

### 11.3 Maestrias (Mastery Properties) (p. 90)

Só usáveis com habilidade que as libere (Weapon Mastery).

| Maestria | Gatilho e efeito |
|---|---|
| Cleave | Acertou com ataque corpo a corpo: pode atacar uma **segunda criatura a até 5 ft da primeira** e dentro do seu alcance. Acerto: dano da arma **sem** mod. de atributo (salvo negativo). 1 vez por turno. |
| Graze | **Errou**: causa dano igual ao **mod. de atributo usado no ataque**, do tipo da arma. Só aumenta aumentando o mod. |
| Nick | O ataque extra da Light pode ser feito **na própria ação Atacar** (não gasta Ação Bônus). 1 vez por turno. |
| Push | Acertou: pode empurrar até **10 ft** em linha reta para longe de você, se Grande ou menor. |
| Sap | Acertou: o alvo tem **desvantagem no próximo ataque** antes do início do seu próximo turno. |
| Slow | Acertou **e causou dano**: pode reduzir o Deslocamento em **10 ft** até o início do seu próximo turno. Vários acertos não passam de 10 ft. |
| Topple | Acertou: pode forçar resistência de **Con**, CD **8 + mod. do ataque + BP**; falha: Caído. |
| Vex | Acertou **e causou dano**: **vantagem no seu próximo ataque** contra essa criatura antes do fim do seu próximo turno. |

### 11.4 Armaduras e escudo (Armor) (p. 92)

| Armadura | CA | For mín. | Furtividade | Peso | Custo |
|---|---|---|---|---|---|
| **Leve** (vestir 1 min / tirar 1 min) | | | | | |
| Acolchoada (Padded Armor) | 11 + Des | — | Desvantagem | 8 | 5 PO |
| Couro (Leather Armor) | 11 + Des | — | — | 10 | 10 PO |
| Couro batido (Studded Leather Armor) | 12 + Des | — | — | 13 | 45 PO |
| **Média** (vestir 5 min / tirar 1 min) | | | | | |
| Gibão de peles (Hide Armor) | 12 + Des (máx. 2) | — | — | 12 | 10 PO |
| Camisão de malha (Chain Shirt) | 13 + Des (máx. 2) | — | — | 20 | 50 PO |
| Brunea (Scale Mail) | 14 + Des (máx. 2) | — | Desvantagem | 45 | 50 PO |
| Peitoral (Breastplate) | 14 + Des (máx. 2) | — | — | 20 | 400 PO |
| Meia armadura (Half Plate Armor) | 15 + Des (máx. 2) | — | Desvantagem | 40 | 750 PO |
| **Pesada** (vestir 10 min / tirar 5 min) | | | | | |
| Cota de anéis (Ring Mail) | 14 | — | Desvantagem | 40 | 30 PO |
| Cota de malha (Chain Mail) | 16 | For 13 | Desvantagem | 55 | 75 PO |
| Talas (Splint Armor) | 17 | For 15 | Desvantagem | 60 | 200 PO |
| Placas (Plate Armor) | 18 | For 15 | Desvantagem | 65 | 1.500 PO |
| **Escudo** (ação Usar para colocar ou tirar) | | | | | |
| Escudo (Shield) | +2 | — | — | 6 | 10 PO |

- **Requisito de Força:** abaixo dele, Deslocamento **−10 ft** (p. 92).
- **Furtividade:** desvantagem em testes de Des (Furtividade).
- **Treino (Armor Training)** (p. 92, p. 177): armadura sem treino = desvantagem em todo teste de d20 de **For ou Des** e **não pode conjurar**. Escudo sem treino não dá o bônus de CA.
- Só uma armadura e um escudo por vez.

### 11.5 Itens comuns relevantes

| Item | Regra | Custo | p. |
|---|---|---|---|
| Poção de Cura (Potion of Healing) | Item mágico. **Ação Bônus**: beber ou administrar a criatura a até 5 ft; recupera 2d4 + 2. | 50 PO | 99 |
| Kit de Curandeiro (Healer’s Kit) | 10 usos; ação Usar: estabiliza criatura Inconsciente com 0 PV sem teste. | 5 PO | 97 |
| Símbolo Sagrado (Holy Symbol) | Foco de Clérigo e Paladino: amuleto (usado/empunhado), emblema (tecido ou escudo), relicário (empunhado). | 5 PO | 97 |
| Água Benta (Holy Water) | Substitui um ataque da ação Atacar; 1 criatura visível a até 20 ft; resistência de Des (CD 8 + Des + BP) ou 2d8 radiante **se Ínfero ou Morto-vivo**. | 25 PO | 97 |
| Pacote de Sacerdote (Priest’s Pack) | Inclui Mochila, Cobertor, **Água Benta**, Lâmpada, 7 dias de rações, Manto, Isqueiro. | 33 PO | 99 |

---

## 12. Itens mágicos

### 12.1 Regras gerais

- **Poções (Potions)** (p. 204): consumíveis. **Beber ou administrar a outra criatura = Ação Bônus.** Efeito imediato. Misturar poções aciona a tabela de miscibilidade (fora do MVP).
- **Ativação** (p. 206): em geral ação de Magia; cada categoria ou item pode definir outra. Consumíveis perdem a magia ao usar.
- **Uso** (p. 103): item de vestir deve estar vestido (anel no dedo, manto nos ombros, armadura vestida, escudo no braço); arma deve estar empunhada. Não se usa mais de uma armadura, um manto, um item de cabeça, um par de calçados, luvas ou braçadeiras.
- **Sintonização (Attunement)** (p. 102-103, p. 177, p. 205):
  - Sem sintonizar item que exige: só benefícios não mágicos.
  - Sintonizar: um **Descanso Curto** dedicado só ao item, em contato físico (não pode ser o mesmo descanso usado para identificá-lo); interrompido, falha.
  - **Máximo 3 itens**; não se sintoniza com duas cópias do mesmo item.
  - Termina se: deixar de cumprir pré-requisito; item a mais de 100 ft por 24 h; morte; outra criatura sintonizar; ou voluntariamente com outro Descanso Curto (salvo amaldiçoado).
- Itens mágicos, exceto poções e pergaminhos, geralmente têm Resistência a todo dano (p. 206).

### 12.2 Poções de cura (Potions of Healing) (p. 236)

| Poção | Cura | Raridade | Valor (consumível = metade) |
|---|---|---|---|
| Poção de Cura (Potion of Healing) | 2d4 + 2 | Comum | 50 PO (p. 99) |
| Maior (greater) | 4d4 + 4 | Incomum | 200 PO |
| Superior (superior) | 8d4 + 8 | Rara | 2.000 PO |
| Suprema (supreme) | 10d4 + 20 | Muito rara | 20.000 PO |

Valores por raridade (p. 205-206): Comum 100; Incomum 400; Rara 4.000; Muito rara 40.000; Lendária 200.000; consumíveis (exceto pergaminho) valem metade. Item que incorpora equipamento soma o custo dele.

### 12.3 Resistência (p. 210, 236, 238)

| Item | Raridade | Sintonização | Efeito | p. |
|---|---|---|---|---|
| Poção de Resistência (Potion of Resistance) | Incomum | — | Resistência a **um** tipo por **1 hora** | 236 |
| Anel de Resistência (Ring of Resistance) | Rara | **Não** | Resistência a um tipo enquanto usado | 238 |
| Armadura de Resistência (Armor of Resistance) (qualquer leve, média ou pesada) | Rara | **Sim** | Resistência a um tipo enquanto vestida | 210 |

Tipos possíveis (1d10), iguais nos três: 1 Ácido, 2 Frio, 3 Fogo, 4 Energia, 5 Elétrico, 6 Necrótico, 7 Veneno, 8 Psíquico, 9 Radiante, 10 Trovejante. **Não há** contundente, perfurante ou cortante. Gemas do anel, na mesma ordem: pérola, turmalina, granada, safira, citrino, azeviche, ametista, jade, topázio, espinélio.

### 12.4 Proteção e bônus

| Item | Raridade | Sintonização | Efeito | p. |
|---|---|---|---|---|
| Anel de Proteção (Ring of Protection) | Rara | **Sim** | +1 CA e +1 resistências | 238 |
| Manto de Proteção (Cloak of Protection) | Incomum | **Sim** | +1 CA e +1 resistências | 216 |
| Arma +1 (Weapon, +1) (qualquer simples ou marcial) | Incomum (+2 rara, +3 muito rara) | Não | +1 em ataque e dano | 253 |
| Armadura +1 (Armor, +1) (qualquer leve, média ou pesada) | **Rara** (+2 muito rara, +3 lendária) | Não | +1 CA enquanto vestida | 210 |
| Escudo +1 (Shield, +1) | Incomum (+2 rara, +3 muito rara) | Não | +1 CA além do bônus normal, enquanto empunhado | 243 |
| Munição +1 (Ammunition, +1) | Incomum (+2 rara, +3 muito rara) | Não | +1 ataque e dano; deixa de ser mágica após acertar | 209 |

Munição disparada por arma mágica conta como mágica (p. 205).

---

## 13. Monstros e encontros

### 13.1 Regras de ficha (p. 254-257, p. 188-189)

- CA já inclui armadura natural, Des e equipamento (p. 254).
- Iniciativa: modificador e pontuação fixa entre parênteses (p. 254).
- PV: usar o número **ou** rolar a expressão (p. 255). Dado de Vida por tamanho: Miúdo d4, Pequeno d6, Médio d8, Grande d10, Enorme d12, Imenso d20; Con × nº de dados (p. 255).
- Perícia: mod. + BP (p. 255).
- Dano: número fixo **ou** expressão, nunca ambos (p. 257, p. 189).
- Ataque: tipo, bônus, alcance, efeito no acerto; um alvo, salvo texto (p. 256).
- "Sucesso: metade" em resistência: metade para baixo, ignorando os demais efeitos (p. 256).
- Monstros são proficientes com o próprio equipamento (p. 255) e têm treino com a armadura da ficha (p. 92).
- Item recuperado usado por outro segue as regras de Equipamento (p. 255).
- Munição: o monstro carrega o necessário (p. 255).
- **Equipar com outros itens** é permitido; item mágico de combate pode alterar o ND; sintonização segue as regras (p. 255-256).
- **Multiataque (Multiattack):** vários ataques como parte da ação Atacar (p. 257).
- **Condução** (p. 255): usar cedo e muito as habilidades fortes limitadas; usar Multiataque quando não usar algo mais forte; usar Ações Bônus, Reações e Ações Lendárias sempre que puder.
- Uso limitado (p. 257): X/Dia (DL); Recarga X–Y (1d6 no início do turno); recarga em descanso.
- Monstro morre a 0 PV (p. 17).

**XP por ND** (p. 256)

| ND | XP | ND | XP | ND | XP |
|---|---|---|---|---|---|
| 0 | 0 ou 10 | 9 | 5.000 | 20 | 25.000 |
| 1/8 | 25 | 10 | 5.900 | 21 | 33.000 |
| 1/4 | 50 | 11 | 7.200 | 22 | 41.000 |
| 1/2 | 100 | 12 | 8.400 | 23 | 50.000 |
| 1 | 200 | 13 | 10.000 | 24 | 62.000 |
| 2 | 450 | 14 | 11.500 | 25 | 75.000 |
| 3 | 700 | 15 | 13.000 | 26 | 90.000 |
| 4 | 1.100 | 16 | 15.000 | 27 | 105.000 |
| 5 | 1.800 | 17 | 18.000 | 28 | 120.000 |
| 6 | 2.300 | 18 | 20.000 | 29 | 135.000 |
| 7 | 2.900 | 19 | 22.000 | 30 | 155.000 |
| 8 | 3.900 | | | | |

BP por ND (p. 256): 0–4 +2; 5–8 +3; 9–12 +4; 13–16 +5; 17–20 +6; 21–24 +7; 25–28 +8; 29–30 +9.

### 13.2 Valentão (Tough) (p. 332)

Humanoide Médio ou Pequeno, Neutro.

| CA | PV | Deslocamento | Iniciativa | Percepção Passiva | ND | XP | BP |
|---|---|---|---|---|---|---|---|
| 12 | 32 (5d8 + 10) | 30 ft | +1 (11) | 10 | 1/2 | 100 | +2 |

| | For | Des | Con | Int | Sab | Car |
|---|---|---|---|---|---|---|
| Valor | 15 | 12 | 14 | 10 | 10 | 11 |
| Mod | +2 | +1 | +2 | +0 | +0 | +0 |
| Resistência | +2 | +1 | +2 | +0 | +0 | +0 |

- **Equipamento (Gear):** Heavy Crossbow, Leather Armor, Mace. **Idiomas:** Comum.
- **Traço, Táticas de Matilha (Pack Tactics):** vantagem no ataque contra uma criatura se ao menos um aliado estiver a até 5 ft dela e não Incapacitado.
- **Ações:**
  - Maça (Mace): corpo a corpo +4, alcance 5 ft. Acerto: 5 (1d6 + 2) contundente.
  - Besta Pesada (Heavy Crossbow): distância +3, 100/400 ft. Acerto: 6 (1d10 + 1) perfurante.

### 13.3 Guerreiro Veterano (Warrior Veteran) (p. 337)

Humanoide Médio ou Pequeno, Neutro.

| CA | PV | Deslocamento | Iniciativa | Percepção Passiva | ND | XP | BP |
|---|---|---|---|---|---|---|---|
| 17 | 65 (10d8 + 20) | 30 ft | +3 (13) | 12 | 3 | 700 | +2 |

| | For | Des | Con | Int | Sab | Car |
|---|---|---|---|---|---|---|
| Valor | 16 | 13 | 14 | 10 | 11 | 10 |
| Mod | +3 | +1 | +2 | +0 | +0 | +0 |
| Resistência | +3 | +1 | +2 | +0 | +0 | +0 |

- **Perícias:** Atletismo +5, Percepção +2. **Equipamento:** Greatsword, Heavy Crossbow, Splint Armor. **Idiomas:** Comum e mais um.
- A ficha **não** lista traços (não tem Pack Tactics; o texto de Pack Tactics no topo da p. 337 pertence à ficha anterior).
- **Ações:**
  - Multiataque (Multiattack): **dois** ataques de Espada Grande ou Besta Pesada.
  - Espada Grande (Greatsword): +5, alcance 5 ft. Acerto: 10 (2d6 + 3) cortante.
  - Besta Pesada (Heavy Crossbow): +3, 100/400 ft. Acerto: 12 (2d10 + 1) perfurante.
- **Reação, Aparar (Parry):** gatilho: ser atingido por ataque **corpo a corpo** enquanto empunha uma arma. Resposta: **+2 CA** contra aquele ataque, podendo fazê-lo errar.

Obs.: a besta desta ficha causa 2d10, diferente da arma da tabela (1d10): a ficha prevalece (p. 255).

### 13.4 Orçamento de XP de encontro (XP Budget per Character) (p. 202)

| Nível | Baixa (Low) | Moderada | Alta (High) |
|---|---|---|---|
| 1 | 50 | 75 | 100 |
| 2 | 100 | 150 | 200 |
| 3 | 150 | 225 | 400 |
| 4 | 250 | 375 | 500 |
| 5 | 500 | 750 | 1.100 |
| 6 | 600 | 1.000 | 1.400 |
| 7 | 750 | 1.300 | 1.700 |
| 8 | 1.000 | 1.700 | 2.100 |
| 9 | 1.300 | 2.000 | 2.600 |
| 10 | 1.600 | 2.300 | 3.100 |
| 11 | 1.900 | 2.900 | 4.100 |
| 12 | 2.200 | 3.700 | 4.700 |
| 13 | 2.600 | 4.200 | 5.400 |
| 14 | 2.900 | 4.900 | 6.200 |
| 15 | 3.300 | 5.400 | 7.800 |
| 16 | 3.800 | 6.100 | 9.800 |
| 17 | 4.500 | 7.200 | 11.700 |
| 18 | 5.000 | 8.700 | 14.200 |
| 19 | 5.500 | 10.700 | 17.200 |
| 20 | 6.400 | 13.200 | 22.000 |

Orçamento = valor da tabela × número de personagens; somar o XP das criaturas sem ultrapassar (p. 202). Atenção: criatura de ND acima do nível do grupo pode derrubar um personagem com uma ação (p. 203).

---

## 14. Outras classes (somente referência, sem botão na interface)

`ASI` = Aumento de Atributo (Ability Score Improvement); `Sub` = característica de subclasse (Subclass feature); `Dádiva` = Epic Boon. BP segue a tabela da seção 6.1. Colunas numéricas dessas classes (Fúrias, slots, etc.) não são transcritas.

### 14.1 Traços básicos

| Classe | Atributo principal | Dado de Vida | Resistências | Perícias | Armas / ferramentas | Armaduras | p. |
|---|---|---|---|---|---|---|---|
| Bárbaro (Barbarian) | For | d12 | For, Con | 2: Adestrar Animais, Atletismo, Intimidação, Natureza, Percepção, Sobrevivência | simples e marciais | leves, médias, escudos | 28 |
| Bardo (Bard) | Car | d8 | Des, Car | 3 quaisquer | simples; 3 instrumentos musicais | leves | 31 |
| Clérigo (Cleric) | Sab | d8 | Sab, Car | 2: História, Intuição, Medicina, Persuasão, Religião | simples | leves, médias, escudos | 36 |
| Druida (Druid) | Sab | d8 | Int, Sab | 2: Adestrar Animais, Arcanismo, Intuição, Medicina, Natureza, Percepção, Religião, Sobrevivência | simples; kit de herbalismo | leves, escudos | 41 |
| Monge (Monk) | Des e Sab | d8 | For, Des | 2: Acrobacia, Atletismo, História, Intuição, Religião, Furtividade | simples e marciais Leves; 1 ferramenta de artesão ou instrumento | nenhuma | 49 |
| Patrulheiro (Ranger) | Des e Sab | d10 | For, Des | 3: Adestrar Animais, Atletismo, Intuição, Investigação, Natureza, Percepção, Furtividade, Sobrevivência | simples e marciais | leves, médias, escudos | 57 |
| Ladino (Rogue) | Des | d8 | Des, Int | 4: Acrobacia, Atletismo, Enganação, Intuição, Intimidação, Investigação, Percepção, Persuasão, Prestidigitação, Furtividade | simples e marciais com Finesse ou Light; ferramentas de ladrão | leves | 61 |
| Feiticeiro (Sorcerer) | Car | d6 | Con, Car | 2: Arcanismo, Enganação, Intuição, Intimidação, Persuasão, Religião | simples | nenhuma | 64 |
| Bruxo (Warlock) | Car | d8 | Sab, Car | 2: Arcanismo, Enganação, História, Intimidação, Investigação, Natureza, Religião | simples | leves | 70 |
| Mago (Wizard) | Int | d6 | Int, Sab | 2: Arcanismo, História, Intuição, Investigação, Medicina, Natureza, Religião | simples | nenhuma | 77 |

### 14.2 Habilidades por nível

**Bárbaro (Barbarian)** (p. 28-30). Subclasse: Trilha do Furioso (Path of the Berserker) (p. 30).

| Nv | Habilidades |
|---|---|
| 1 | Fúria (Rage), Defesa sem Armadura (Unarmored Defense), Maestria em Armas (Weapon Mastery) |
| 2 | Sentido de Perigo (Danger Sense), Ataque Temerário (Reckless Attack) |
| 3 | Subclasse, Conhecimento Primal (Primal Knowledge); Sub: Frenesi (Frenzy) |
| 4 | ASI |
| 5 | Ataque Extra (Extra Attack), Movimento Rápido (Fast Movement) |
| 6 | Sub: Fúria Irracional (Mindless Rage) |
| 7 | Instinto Selvagem (Feral Instinct), Bote Instintivo (Instinctive Pounce) |
| 8 | ASI |
| 9 | Golpe Brutal (Brutal Strike) |
| 10 | Sub: Retaliação (Retaliation) |
| 11 | Fúria Implacável (Relentless Rage) |
| 12 | ASI |
| 13 | Golpe Brutal Aprimorado (Improved Brutal Strike) |
| 14 | Sub: Presença Intimidadora (Intimidating Presence) |
| 15 | Fúria Persistente (Persistent Rage) |
| 16 | ASI |
| 17 | Improved Brutal Strike |
| 18 | Força Indomável (Indomitable Might) |
| 19 | Dádiva |
| 20 | Campeão Primal (Primal Champion) |

**Bardo (Bard)** (p. 31-35). Subclasse: Colégio do Conhecimento (College of Lore) (p. 35).

| Nv | Habilidades |
|---|---|
| 1 | Inspiração de Bardo (Bardic Inspiration), Conjuração (Spellcasting) |
| 2 | Especialização (Expertise), Pau para Toda Obra (Jack of All Trades) |
| 3 | Subclasse; Sub: Proficiências Adicionais (Bonus Proficiencies), Palavras Cortantes (Cutting Words) |
| 4 | ASI |
| 5 | Fonte de Inspiração (Font of Inspiration) |
| 6 | Sub: Descobertas Mágicas (Magical Discoveries) |
| 7 | Contracantar (Countercharm) |
| 8 | ASI |
| 9 | Expertise |
| 10 | Segredos Mágicos (Magical Secrets) |
| 11 | — |
| 12 | ASI |
| 13 | — |
| 14 | Sub: Perícia Inigualável (Peerless Skill) |
| 15 | — |
| 16 | ASI |
| 17 | — |
| 18 | Inspiração Superior (Superior Inspiration) |
| 19 | Dádiva |
| 20 | Palavras da Criação (Words of Creation) |

**Clérigo (Cleric)** (p. 36-40). Subclasse: Domínio da Vida (Life Domain) (p. 40).

| Nv | Habilidades |
|---|---|
| 1 | Spellcasting, Ordem Divina (Divine Order) |
| 2 | Canalizar Divindade (Channel Divinity) |
| 3 | Subclasse; Sub: Discípulo da Vida (Disciple of Life), Magias do Domínio (Life Domain Spells), Preservar a Vida (Preserve Life) |
| 4 | ASI |
| 5 | Calcinar Mortos-vivos (Sear Undead) |
| 6 | Sub: Curandeiro Abençoado (Blessed Healer) |
| 7 | Golpes Abençoados (Blessed Strikes) |
| 8 | ASI |
| 9 | — |
| 10 | Intervenção Divina (Divine Intervention) |
| 11 | — |
| 12 | ASI |
| 13 | — |
| 14 | Golpes Abençoados Aprimorados (Improved Blessed Strikes) |
| 15 | — |
| 16 | ASI |
| 17 | Sub: Cura Suprema (Supreme Healing) |
| 18 | — |
| 19 | Dádiva |
| 20 | Intervenção Divina Maior (Greater Divine Intervention) |

**Druida (Druid)** (p. 41-46). Subclasse: Círculo da Terra (Circle of the Land) (p. 46).

| Nv | Habilidades |
|---|---|
| 1 | Spellcasting, Druídico (Druidic), Ordem Primal (Primal Order) |
| 2 | Forma Selvagem (Wild Shape), Companheiro Selvagem (Wild Companion) |
| 3 | Subclasse; Sub: Magias do Círculo (Circle of the Land Spells), Auxílio da Terra (Land’s Aid) |
| 4 | ASI |
| 5 | Ressurgimento Selvagem (Wild Resurgence) |
| 6 | Sub: Recuperação Natural (Natural Recovery) |
| 7 | Fúria Elemental (Elemental Fury) |
| 8 | ASI |
| 9 | — |
| 10 | Sub: Proteção da Natureza (Nature’s Ward) |
| 11 | — |
| 12 | ASI |
| 13 | — |
| 14 | Sub: Santuário da Natureza (Nature’s Sanctuary) |
| 15 | Fúria Elemental Aprimorada (Improved Elemental Fury) |
| 16 | ASI |
| 17 | — |
| 18 | Magias Bestiais (Beast Spells) |
| 19 | Dádiva |
| 20 | Arquidruida (Archdruid) |

**Monge (Monk)** (p. 49-52). Subclasse: Combatente da Mão Aberta (Warrior of the Open Hand) (p. 52).

| Nv | Habilidades |
|---|---|
| 1 | Artes Marciais (Martial Arts), Defesa sem Armadura (Unarmored Defense) |
| 2 | Foco do Monge (Monk’s Focus), Movimento sem Armadura (Unarmored Movement), Metabolismo Prodigioso (Uncanny Metabolism) |
| 3 | Defletir Ataques (Deflect Attacks), Subclasse; Sub: Técnica da Mão Aberta (Open Hand Technique) |
| 4 | ASI, Queda Lenta (Slow Fall) |
| 5 | Extra Attack, Ataque Atordoante (Stunning Strike) |
| 6 | Golpes Potencializados (Empowered Strikes); Sub: Integridade do Corpo (Wholeness of Body) |
| 7 | Evasão (Evasion) |
| 8 | ASI |
| 9 | Movimento Acrobático (Acrobatic Movement) |
| 10 | Foco Elevado (Heightened Focus), Autorrestauração (Self-Restoration) |
| 11 | Sub: Passo Veloz (Fleet Step) |
| 12 | ASI |
| 13 | Defletir Energia (Deflect Energy) |
| 14 | Sobrevivente Disciplinado (Disciplined Survivor) |
| 15 | Foco Perfeito (Perfect Focus) |
| 16 | ASI |
| 17 | Sub: Palma Vibrante (Quivering Palm) |
| 18 | Defesa Superior (Superior Defense) |
| 19 | Dádiva |
| 20 | Corpo e Mente (Body and Mind) |

**Patrulheiro (Ranger)** (p. 57-61). Subclasse: Caçador (Hunter) (p. 61).

| Nv | Habilidades |
|---|---|
| 1 | Spellcasting, Inimigo Favorito (Favored Enemy), Weapon Mastery |
| 2 | Explorador Hábil (Deft Explorer), Fighting Style |
| 3 | Subclasse; Sub: Saber do Caçador (Hunter’s Lore), Presa do Caçador (Hunter’s Prey) |
| 4 | ASI |
| 5 | Extra Attack |
| 6 | Errante (Roving) |
| 7 | Sub: Táticas Defensivas (Defensive Tactics) |
| 8 | ASI |
| 9 | Expertise |
| 10 | Incansável (Tireless) |
| 11 | Sub: Presa Superior (Superior Hunter’s Prey) |
| 12 | ASI |
| 13 | Caçador Implacável (Relentless Hunter) |
| 14 | Véu da Natureza (Nature’s Veil) |
| 15 | Sub: Defesa Superior do Caçador (Superior Hunter’s Defense) |
| 16 | ASI |
| 17 | Caçador Preciso (Precise Hunter) |
| 18 | Sentidos Selvagens (Feral Senses) |
| 19 | Dádiva |
| 20 | Matador de Inimigos (Foe Slayer) |

**Ladino (Rogue)** (p. 61-64). Subclasse: Ladrão (Thief) (p. 64).

| Nv | Habilidades |
|---|---|
| 1 | Expertise, Ataque Furtivo (Sneak Attack), Gíria dos Ladrões (Thieves’ Cant), Weapon Mastery |
| 2 | Ação Astuta (Cunning Action) |
| 3 | Subclasse, Mira Firme (Steady Aim); Sub: Mãos Rápidas (Fast Hands), Trabalho no Segundo Andar (Second-Story Work) |
| 4 | ASI |
| 5 | Golpe Astuto (Cunning Strike), Esquiva Sobrenatural (Uncanny Dodge) |
| 6 | Expertise |
| 7 | Evasion, Talento Confiável (Reliable Talent) |
| 8 | ASI |
| 9 | Sub: Furtividade Suprema (Supreme Sneak) |
| 10 | ASI |
| 11 | Golpe Astuto Aprimorado (Improved Cunning Strike) |
| 12 | ASI |
| 13 | Sub: Usar Dispositivo Mágico (Use Magic Device) |
| 14 | Golpes Ardilosos (Devious Strikes) |
| 15 | Mente Escorregadia (Slippery Mind) |
| 16 | ASI |
| 17 | Sub: Reflexos de Ladrão (Thief’s Reflexes) |
| 18 | Elusivo (Elusive) |
| 19 | Dádiva |
| 20 | Golpe de Sorte (Stroke of Luck) |

**Feiticeiro (Sorcerer)** (p. 64-70). Subclasse: Feitiçaria Dracônica (Draconic Sorcery) (p. 69).

| Nv | Habilidades |
|---|---|
| 1 | Spellcasting, Feitiçaria Inata (Innate Sorcery) |
| 2 | Fonte de Magia (Font of Magic), Metamagia (Metamagic) |
| 3 | Subclasse; Sub: Resiliência Dracônica (Draconic Resilience), Magias Dracônicas (Draconic Spells) |
| 4 | ASI |
| 5 | Restauração Feiticeira (Sorcerous Restoration) |
| 6 | Sub: Afinidade Elemental (Elemental Affinity) |
| 7 | Feitiçaria Encarnada (Sorcery Incarnate) |
| 8 | ASI |
| 9 | — |
| 10 | Metamagic |
| 11 | — |
| 12 | ASI |
| 13 | — |
| 14 | Sub: Asas de Dragão (Dragon Wings) |
| 15 | — |
| 16 | ASI |
| 17 | Metamagic |
| 18 | Sub: Companheiro Dracônico (Dragon Companion) |
| 19 | Dádiva |
| 20 | Apoteose Arcana (Arcane Apotheosis) |

**Bruxo (Warlock)** (p. 70-76). Subclasse: Patrono Ínfero (Fiend Patron) (p. 76).

| Nv | Habilidades |
|---|---|
| 1 | Invocações Místicas (Eldritch Invocations), Magia de Pacto (Pact Magic) |
| 2 | Astúcia Mágica (Magical Cunning) |
| 3 | Subclasse; Sub: Bênção do Sombrio (Dark One’s Blessing), Magias Ínferas (Fiend Spells) |
| 4 | ASI |
| 5 | — |
| 6 | Sub: Sorte do Sombrio (Dark One’s Own Luck) |
| 7 | — |
| 8 | ASI |
| 9 | Contatar Patrono (Contact Patron) |
| 10 | Sub: Resiliência Ínfera (Fiendish Resilience) |
| 11 | Arcanum Místico, 6º (Mystic Arcanum) |
| 12 | ASI |
| 13 | Mystic Arcanum, 7º |
| 14 | Sub: Lançar no Inferno (Hurl Through Hell) |
| 15 | Mystic Arcanum, 8º |
| 16 | ASI |
| 17 | Mystic Arcanum, 9º |
| 18 | — |
| 19 | Dádiva |
| 20 | Mestre Místico (Eldritch Master) |

**Mago (Wizard)** (p. 77-82). Subclasse: Evocador (Evoker) (p. 82).

| Nv | Habilidades |
|---|---|
| 1 | Spellcasting, Adepto Ritualista (Ritual Adept), Recuperação Arcana (Arcane Recovery) |
| 2 | Erudito (Scholar) |
| 3 | Subclasse; Sub: Sábio da Evocação (Evocation Savant), Truque Potente (Potent Cantrip) |
| 4 | ASI |
| 5 | Memorizar Magia (Memorize Spell) |
| 6 | Sub: Esculpir Magias (Sculpt Spells) |
| 7 | — |
| 8 | ASI |
| 9 | — |
| 10 | Sub: Evocação Potencializada (Empowered Evocation) |
| 11 | — |
| 12 | ASI |
| 13 | — |
| 14 | Sub: Sobrecarga (Overchannel) |
| 15 | — |
| 16 | ASI |
| 17 | — |
| 18 | Domínio de Magia (Spell Mastery) |
| 19 | Dádiva |
| 20 | Magias Assinatura (Signature Spells) |
