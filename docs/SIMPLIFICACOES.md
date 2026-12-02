# Simplificações e decisões do MVP

Complemento de `REGRAS.md`. Cada item traz o que o SRD 5.2.1 diz (com página), o que o MVP faz e por quê.

**Origem de cada item**

- **[Plano]**: já previsto em `PLANO_TECNICO.md`.
- **[Proposta]**: decisão sugerida pela análise de regras, porque o plano não trata do assunto ou o SRD é omisso. **Todas as propostas foram aprovadas pelo agente principal em 2026-11-30** e valem para a implementação.

## A. Grid, visão e áreas

**S-1. Linha de visão e cobertura em grid** [Plano; detalhes: Proposta]
- SRD: há três graus de cobertura; vale o maior; efeito precisa vir do lado oposto (p. 15, p. 179). Outra criatura dá meia cobertura. Não há algoritmo de grid.
- MVP: um segmento do centro do quadrado do atacante ao centro do quadrado do alvo. Se cruzar o interior de uma parede: cobertura total. Se passar exatamente por um canto, só bloqueia quando os dois quadrados que formam o canto são parede. Objeto de meia ou ¾ cobertura, ou criatura, em quadrado intermediário cruzado: aplica o grau correspondente (o maior). Quadrados de origem e destino não contam. Objetos de cobertura não são atravessáveis nem bloqueiam a visão.
- Por quê: determinístico, testável e visível para o jogador.

**S-2. Áreas de efeito em quadrados** [Proposta]
- SRD: cone tem largura igual à distância da origem (p. 179); linha tem comprimento e largura (p. 184); origem excluída; locais atrás de cobertura total ficam fora (p. 177). Não define conversão para grid.
- MVP: o Sopro só aponta em 8 direções. Moldes em deslocamento (dx, dy) a partir do conjurador, para o leste e o sudeste; as outras direções são rotações de 90°.
  - Cone 15 ft, leste: (1,0), (2,−1), (2,0), (2,1), (3,−1), (3,0), (3,1). São 7 quadrados.
  - Cone 15 ft, sudeste: (1,1), (2,1), (1,2), (2,2), (3,1), (1,3). São 6 quadrados.
  - Linha 30×5 ft, leste: (1,0) a (6,0). Sudeste: (1,1) a (6,6). São 6 quadrados em ambos.
  - Um quadrado sai da área se a linha do centro do conjurador ao centro dele cruzar parede (regra de S-1). Meia cobertura e ¾ somam à resistência de Des (p. 15).
  - Todas as criaturas na área são afetadas, inclusive aliados (p. 84). O dano é rolado uma vez (p. 16).
- Por quê: moldes fixos evitam geometria ambígua; a linha diagonal segue a contagem de distância do grid (p. 13).

**S-3. Empate de iniciativa** [Plano]
- SRD: o mestre decide entre monstros e entre monstro e personagem; **os jogadores decidem entre personagens**. Monstros idênticos fazem uma única rolagem (p. 13).
- MVP: maior mod. de Des; depois personagem antes de NPC. [Proposta] Empate restante entre dois personagens: a tela pergunta a ordem. NPCs idênticos compartilham a rolagem.
- Por quê: não há mestre humano; a pergunta preserva a escolha dos jogadores.

**S-4. Visibilidade total** [Plano]
- SRD: luz, áreas obscurecidas, sentidos especiais, atacantes não vistos e Esconder-se (p. 11, p. 14, p. 183).
- MVP: todos se veem, salvo cobertura total. Sem luz, escuridão, furtividade ou Visão no Escuro com efeito. Invisível existe como condição, sem fonte no MVP.
- Por quê: reduz o escopo; "alvo que você possa ver" passa a significar "sem cobertura total".

**S-5. Surpresa não usada** [Plano]
- SRD: surpreso tem desvantagem na iniciativa (p. 13, p. 189). MVP: ignorada.

**S-6. Distância e quinas** [Proposta]
- SRD: diagonal custa 1 quadrado; não cruza quina de parede ou elemento que preencha o quadrado; alcance é contado pelo caminho mais curto (p. 13).
- MVP: distância = `max(|dx|, |dy|) × 5 ft`, sem desviar de obstáculos (a visão é tratada em S-1). Movimento diagonal é proibido se **qualquer** um dos dois quadrados ortogonais vizinhos ao passo for parede ou objeto que preencha o quadrado.
- Por quê: leitura estrita da regra de quina, simples de explicar.

**S-7. Movimento armazenado em pés** [Plano; detalhe: Proposta]
- SRD: no grid usa-se o Deslocamento em passos de 5 ft (p. 13); arredondar para baixo (p. 5); levantar custa metade (p. 186).
- MVP: quadrados = `floor(deslocamento / 5)`; o saldo é guardado em pés, com entrada de 5 ft (10 ft em terreno difícil).
- Por quê: metades e reduções de Deslocamento não perdem precisão.

**S-8. Empurrões** [Proposta]
- SRD: Push empurra até 10 ft em linha reta para longe (p. 90); Empurrar, 5 ft (p. 190). Não trata obstáculos.
- MVP: direção entre as 8 do grid, pelo sinal de (alvo − atacante); para antes de parede, objeto ou criatura, sem dano. Não provoca Ataque de Oportunidade (p. 15).

## B. Combate

**S-9. Ações disponíveis** [Plano; detalhes: Proposta]
- SRD: 12 ações (p. 9-10); Ajudar tem três usos: teste, ataque e primeiros socorros (p. 182-183, p. 18).
- MVP: Atacar, Magia, Disparada, Desengajar, Esquivar, Ajudar (**somente estabilizar**), Usar item, Ataque Desarmado (parte da ação Atacar). Referência: Preparar, Influenciar, Procurar, Estudar, **Esconder-se** (o plano não a cita; entra como referência por causa de S-4). "Levantar" aparece como botão de **movimento**, não gasta ação (p. 186).
- Rótulos: poção é **Ação Bônus** (p. 204); Usar (Utilize) é para objetos não mágicos (p. 191).

**S-10. Mãos e troca de armas** [Proposta]
- SRD: equipar ou guardar 1 arma por ataque da ação Atacar (p. 177); 1 interação livre por turno (p. 13); escudo exige ação Usar e armadura leva minutos (p. 92); arremesso saca a arma como parte do ataque (p. 90); Versátil precisa de duas mãos para o dado maior (p. 90).
- MVP: a cada ataque o jogador escolhe qualquer arma do inventário e a troca é automática, sem contar interações. Escudo: ação Usar. Armadura: bloqueada em combate. Dado Versátil só sem escudo. Agarrar exige mão livre conforme o equipamento (p. 190).
- Por quê: contabilizar saques traria pouco ganho tático e muita interface.

**S-11. Munição e armas arremessadas** [Proposta]
- SRD: munição gasta recupera metade após 1 minuto (p. 89); nada diz sobre recuperar armas arremessadas; monstros carregam a munição necessária (p. 255).
- MVP: azagaias saem do estoque ao serem arremessadas e voltam todas após o combate. Flechas e virotes de personagens seguem a regra da metade. NPC: munição ilimitada; o Orc (ficha composta) tem 4 azagaias.

**S-12. Componentes de magia** [Proposta]
- SRD: V exige fala; S exige uma mão; M exige mão livre ou foco empunhado; material com custo não é substituível, e o consumido é gasto (p. 105-106, p. 97).
- MVP: não verifica mãos nem fala. Exige no inventário o material com custo: Símbolo Sagrado 5+ PO (Bless) e frasco de Água Benta 25+ PO, **consumido** (Protection from Evil and Good). Demais materiais: supridos pelo foco.
- Por quê: o Paladino com espada e escudo ficaria impedido de conjurar várias magias sem microgerenciar equipamento.

**S-13. Durações** [Proposta]
- SRD: rodada ≈ 6 s (p. 13); durações em minutos ou horas (p. 106).
- MVP: 1 minuto = 10 rodadas; o efeito expira no início do turno do criador, 10 rodadas depois. 10 minutos = 100 rodadas. Efeitos de 1 hora ou mais duram todo o combate e acabam no Descanso Longo ou conforme a duração (ex.: Aid, 8 h). Prazos "início/fim do seu próximo turno" são seguidos literalmente.

**S-14. IA do Orc** [Plano; complemento: Proposta]
- SRD: o mestre controla monstros; usar Ações Bônus e Reações sempre que puder (p. 255).
- MVP: alvo mais próximo, desempate pelo menor PV; usa Adrenaline Rush, azagaia ou machado conforme a distância; faz Ataque de Oportunidade; aceita Relentless Endurance. [Proposta] Ignora personagens com 0 PV; bebe a Poção de Resistência (fogo) como Ação Bônus no primeiro turno depois de sofrer dano de fogo (opção de forçar na tela de teste, critérios 16-17).

**S-15. Fim do combate** [Proposta]
- SRD: termina quando um lado é derrotado (p. 14); testes contra a morte ocorrem no início do turno (p. 17).
- MVP: se o inimigo cair e houver personagem morrendo, os turnos continuam até cada um ficar estável, ser curado ou morrer.

**S-16. Crítico ampliado** [Proposta de interpretação]
- SRD: só o 20 natural "acerta independentemente da CA" (p. 7, p. 179); Champion "pode obter crítico" com 19-20 ou 18-20 (p. 49).
- MVP: 18 ou 19 natural é crítico **apenas se o total acertar**. Só o 20 acerta automaticamente.

**S-17. Castigos (smites)** [Proposta]
- SRD: Ação Bônus imediatamente após acertar com arma corpo a corpo ou Ataque Desarmado (p. 125, p. 160, p. 162); uma Ação Bônus por turno, só no seu turno (p. 10, p. 177); um slot por turno (p. 105).
- MVP: decisão pendente após o acerto e antes da rolagem de dano; dano extra dobra no crítico. Não é oferecido fora do próprio turno (logo, nunca em Ataque de Oportunidade feito no turno alheio). Oferecido também em azagaia arremessada, porque o texto exige "arma corpo a corpo" e a azagaia é uma (p. 91). A conjuração gratuita de Paladin's Smite (p. 54) é no 1º círculo, sem upcast, e não conta como slot gasto.

**S-18. Escolhas automáticas** [Proposta]
- SRD: Savage Attacker 1 vez por turno, usa qualquer das rolagens (p. 87); Great Weapon Fighting "pode" tratar 1-2 como 3 (p. 88); ao receber PV temporários, o alvo escolhe (p. 18).
- MVP: Savage Attacker aplica-se ao **primeiro** acerto com arma de cada turno e usa o maior resultado; GWF sempre aplica; PV temporários: mantém o maior.

**S-19. Inspiração Heroica** [Proposta]
- SRD: rerrola qualquer dado logo após rolá-lo (p. 8, p. 183).
- MVP: oferecida apenas para o d20 de testes de d20 (inclusive teste contra a morte). Com vantagem ou desvantagem, o jogador escolhe um dado (p. 8). Repasse a aliado quando ganha em duplicidade: não implementado (a nova se perde, p. 183).

**S-20. Ordem do dano** [Proposta de interpretação]
- SRD: ajustes, depois Resistência, depois Vulnerabilidade (p. 17); metade no sucesso arredonda para baixo (p. 16).
- MVP: a metade da resistência bem-sucedida é um ajuste e vem antes da Resistência, arredondando em cada passo. Ex.: Sopro rola 7; sucesso → 3; com Resistência a fogo → 1. Cada tipo de dano é calculado separadamente e depois somado.

**S-21. Concentração** [Proposta]
- SRD: ao sofrer dano, resistência de Con, CD maior entre 10 e metade do dano, máx. 30 (p. 179).
- MVP: uma resistência por ocorrência de dano (um ataque com vários tipos conta uma vez, com o total final após resistências, incluindo o absorvido por PV temporários).

**S-22. Dano com 0 PV e PV temporários** [Proposta]
- SRD: qualquer dano com 0 PV gera falha; dano ≥ PV máximo mata (p. 18); PV temporários são perdidos primeiro e não despertam (p. 18).
- MVP: dano absorvido por PV temporários ainda conta como "sofrer dano" para testes contra a morte; a morte instantânea usa o dano total.

**S-23. Bônus em teste contra a morte** [Proposta de interpretação]
- SRD: é uma resistência sem atributo; 10+ é sucesso (p. 17).
- MVP: aplica bônus gerais a resistências (Bless, Aura of Protection de outro, anel e manto); a aura do próprio Paladino está inativa porque Inconsciente inclui Incapacitado (p. 55, p. 191). 1 e 20 (e 18-20 de Defy Death) olham o d20 natural.

**S-24. Nocaute** [Proposta]
- SRD: p. 17 diz que a condição termina ao fim do Descanso Curto iniciado; p. 184 cita apenas cura ou primeiros socorros.
- MVP: segue a p. 17 (texto mais completo): termina por cura, primeiros socorros ou fim do Descanso Curto. Oferecido em ataques corpo a corpo que reduziriam a 0 PV.

**S-25. Estável** [Proposta]
- SRD: sem cura, recupera 1 PV após 1d4 horas (p. 18).
- MVP: fora do combate, botão "Aguardar recuperação" rola 1d4 horas e dá 1 PV.

**S-26. Resistir ou não** [Proposta]
- SRD: pode-se falhar de propósito numa resistência (p. 7); alguns efeitos exigem criatura voluntária (p. 140, p. 157).
- MVP: sem opção de falhar; membros do grupo são sempre voluntários.

## C. Personagens, progressão e habilidades

**S-27. Classes e criação** [Plano]
- SRD: 12 classes (p. 28-82) e multiclasse (p. 24-26). MVP: só Guerreiro/Champion e Paladino/Devotion, três fichas fixas, sem criador, sem multiclasse; 10 classes só no documento de regras.

**S-28. PV por nível** [Plano]
- SRD: rolar ou usar valor fixo, 6 + Con para Guerreiro e Paladino (p. 23). MVP: sempre fixo.

**S-29. Subir de nível** [Proposta]
- SRD: o nível é alcançado pelo XP (p. 23-24).
- MVP: permite subir manualmente na tela de Progressão, ajustando o XP ao mínimo do nível (como em p. 24), para testar níveis 1-20. Sem redução de nível em jogo.

**S-30. Escolhas dos personagens de teste** [Proposta; o plano não as fixa]
- SRD: Humano ganha 1 perícia (Skillful) e 1 talento de Origem (Versatile, Skilled recomendado) e Inspiração Heroica após Descanso Longo (p. 86); Magic Initiate pede atributo de conjuração (p. 87); classes pedem 2 perícias (p. 47, p. 53) e maestrias (p. 48, p. 54).
- MVP:

| Escolha | Paladino (Humano Acólito) | Guerreiro (Draconato Soldado) |
|---|---|---|
| Perícias de classe | Atletismo, Persuasão | Percepção, Sobrevivência |
| Antecedente | Intuição, Religião | Atletismo, Intimidação |
| Skillful | Percepção | — |
| Versatile | Skilled: Medicina, Intimidação, Sobrevivência | — |
| Magic Initiate | Carisma; Sacred Flame, Guidance; Bless (1 uso sem slot por DL) | — |
| Maestrias | Espada longa, Azagaia | Espada grande, Mangual, Azagaia |
| Estilo de Luta | (nível 2) | Defense |
| Ancestral | — | Vermelho (fogo) |
| Equipamento | pacote A de classe e de antecedente | pacote A de classe e de antecedente |
| Tamanho | Médio | Médio |

**S-31. Valores derivados esperados no nível 1** (conferência, a partir das regras e das escolhas acima)

| Valor | Paladino | Guerreiro |
|---|---|---|
| PV / CA / Iniciativa | 11 / 18 / +0 | 12 / 17 / +2 |
| Resistências For, Des, Con, Int, Sab, Car | +2, +0, +1, −1, +3, +5 | +5, +2, +4, −1, +0, +1 |
| Percepção Passiva | 13 | 12 |
| CD de magia / ataque de magia | 13 / +5 | — |
| CD do Sopro | — | 12 |
| Espada longa / grande | +4, 1d8+2 (1d10+2 sem escudo) | +5, 2d6+3, Graze 3 |
| Azagaia | +4, 1d6+2 | +5, 1d6+3 |
| Second Wind | — | 1d10+1, 2 usos |
| Imposição de Mãos / slots de 1º | 5 / 2 | — |

**S-32. Habilidades fora da meta explícita do plano** [Proposta de `automation`]
- SRD: p. 48-49 e p. 55-57. O plano não classifica estas:

| Habilidade | Sugestão | O que fica de fora |
|---|---|---|
| Additional Fighting Style, Heroic Warrior, Aura of Devotion, Aura of Courage, Aura Expansion | `full` | — |
| Tactical Master | `full` | — |
| Abjure Foes | `partial` | restrição "só uma entre mover, agir ou Ação Bônus" aplicada à IA; sem efeito narrativo |
| Restoring Touch | `full` para as seis condições | — |
| Smite of Protection | `full` | — |
| Holy Nimbus | `partial` | luz solar |
| Draconic Flight (nível 5, p. 84) | `reference` | não há altura no grid |
| Darkvision | `reference` | ver S-4 |
| Faithful Steed, Divine Sense | `reference` [Plano] | — |

**S-33. Dádivas Épicas** [Plano; detalhe: Proposta]
- SRD: cada dádiva dá +1 de atributo (máx. 30) e um benefício (p. 88).
- MVP: só Boon of Combat Prowess é automatizada (Peerless Aim como decisão pendente). [Proposta] Nas demais, o +1 de atributo é aplicado e o benefício fica como referência (`partial`). Boon of Truesight, recomendada ao Paladino, cai nesse caso.

**S-34. Aura em grid** [Proposta]
- SRD: Emanação parte da criatura em todas as direções e se move com ela (p. 181); Aura of Protection 10 ft, 30 ft no nível 18 (p. 55).
- MVP: quadrados com distância ≤ 2 (ou ≤ 6), mais o do Paladino; cobertura total bloqueia (p. 177).

**S-35. Sacred Weapon e arremesso** [Proposta]
- SRD: imbui arma corpo a corpo empunhada; termina se deixar de portá-la (p. 56).
- MVP: o bônus vale no ataque de arremesso que lança a arma; em seguida o efeito termina.

## D. Magias e itens

**S-36. Magias automatizadas** [Plano]
- SRD: lista do Paladino com 38 magias (p. 55-56).
- MVP: automatiza Bless, Command (parcial), Cure Wounds, Divine Favor, Divine Smite, Heroism, Searing Smite, Shield of Faith, Protection from Evil and Good (parcial), Aid, Shining Smite, Lesser Restoration, Sacred Flame, Guidance. Demais: referência, sem botão. [Proposta] Magias de juramento não automatizadas (Zone of Truth, Beacon of Hope, Dispel Magic, Freedom of Movement, Guardian of Faith, Commune, Flame Strike) aparecem como preparadas e `reference`.

**S-37. Command parcial** [Plano; recorte: Proposta]
- SRD: Approach, Drop, Flee, Grovel, Halt (p. 116).
- MVP: Grovel e Halt completos; Approach e Flee por caminho automático (o movimento é da própria criatura, então pode provocar Ataque de Oportunidade, p. 185); Drop apenas encerra o turno e registra no log, sem desarmar.

**S-38. Protection from Evil and Good parcial** [Plano; recorte: Proposta]
- SRD: p. 157.
- MVP: desvantagem nos ataques dos seis tipos e imunidade a Enfeitiçado/Amedrontado deles; posse e resistências repetidas não são modeladas. O Orc é Humanoide: sem efeito no encontro inicial.

**S-39. Aid ao terminar** [Proposta]
- SRD: PV máximo e atuais +5 pela duração (p. 107); não diz como remover.
- MVP: o máximo volta ao normal e os PV atuais são limitados ao novo máximo, sem subtrair mais.

**S-40. Heroism e Guidance** [Proposta]
- SRD: p. 140 e p. 138.
- MVP: PV temporários de Heroism persistem até serem gastos ou até o Descanso Longo (p. 18). Guidance pede a perícia no ato; em combate vale para Medicina (estabilizar), Atletismo e Acrobacia (escapar de agarrão). Iniciativa não é perícia e não recebe o bônus.

**S-41. Preparação de magias** [Proposta]
- SRD: Paladino troca 1 magia por Descanso Longo (p. 54); Magic Initiate permite trocar magia ao subir de nível (p. 87); Blessed Warrior permite trocar truque ao subir de nível (p. 54).
- MVP: troca de 1 magia na tela após Descanso Longo e das novas vagas ao subir de nível; trocas de truques e de Magic Initiate não implementadas.

**S-42. Itens e sintonização** [Proposta]
- SRD: sintonizar leva um Descanso Curto dedicado; máximo 3 (p. 102); término por distância etc. (p. 102-103); misturar poções (p. 204).
- MVP: botão fora de combate que representa o Descanso Curto dedicado (sem recuperar recursos); limite de 3 e sem duplicatas; sem término por distância; sem miscibilidade; identificação e raridade/preço só informativos.

**S-43. Descansos** [Proposta]
- SRD: interrupções, espera de 16 h e atividade permitida (p. 185, p. 187).
- MVP: botões fora de combate, sem interrupção nem relógio; exige ≥ 1 PV.

**S-44. Fora do escopo** [Plano; lista ampliada: Proposta]
- SRD: montarias (p. 15-16), combate subaquático (p. 16), criaturas maiores que Médias (p. 14), moedas, comércio, peso e carga (p. 89, p. 178), fabricação (p. 103), perigos, saltos, escalada, natação, exploração e interação social (p. 10-12, p. 178-189).
- MVP: não implementados. Armas improvisadas (p. 183) e Exaustão sem fonte ficam só nos dados.

## E. NPCs

**S-45. Ficha do Orc composta** [Plano; números conferidos]
- SRD: não há ficha de Orc em Monstros; Orc é espécie (p. 86). Base Tough (p. 332). É permitido equipar monstros com itens do Equipamento; item mágico de combate pode alterar o ND (p. 255).
- MVP: Tough (CA 12, 32 PV, For 15, Des 12, Con 14, BP +2) + traços Orc: Adrenaline Rush (2 usos, 2 PV temporários), Relentless Endurance, Darkvision 120 ft; mantém Pack Tactics. Troca Maça e Besta Pesada por Machado Grande (+4, 1d12+2; média 8 contra 5 da maça) e azagaias (+4, 1d6+2; média 5 contra 6 da besta). Poção de Resistência (fogo). Sem Weapon Mastery (a ficha não concede). ND 1/2 e 100 XP mantidos.
- Dificuldade: 100 XP para dois personagens de nível 1 = Baixa (p. 202); o perigo real é maior pelo dano corpo a corpo e pelos traços.

**S-46. Relentless Endurance no NPC** [Proposta]
- SRD: monstro morre a 0 PV, salvo decisão do mestre (p. 17); o traço vale quando reduzido a 0 "sem morrer na hora" (p. 86).
- MVP: o traço entra antes da morte de monstro. "Morrer na hora" usa o critério de dano massivo (excedente ≥ PV máximo, 32). Depois de usado, o Orc morre ao chegar a 0.

**S-47. Orc Veterano opcional** [Plano; números: Proposta]
- SRD: Warrior Veteran, ND 3, 700 XP (p. 337).
- MVP: ficha base (Greatsword +5, 2d6+3; Besta Pesada +3, 2d10+1; Multiattack; Parry) + traços Orc (2 usos, 2 PV temporários). Sem Pack Tactics. Para dois personagens: nível 3 fica entre Moderada (450) e Alta (800); nível 4, entre Baixa (500) e Moderada (750) (p. 202).

**S-48. Dados de monstros** [Proposta]
- SRD: usar PV fixo ou rolar; dano fixo ou rolado (p. 255, p. 257).
- MVP: PV fixos da ficha; dano e iniciativa rolados.

**S-50. Preparar para nova luta** [Decisão do agente principal]
- SRD: um personagem morrendo, morto ou um monstro abatido não volta sozinho (p. 17-18).
- MVP: botão de simulação, fora do combate, que devolve PV, condição e recursos ao máximo sem alterar nível, escolhas ou inventário; monstros voltam ao estado inicial. Não é regra do SRD e a tela diz isso.
- Por quê: permite repetir o encontro depois de uma derrota ou vitória.

**S-51. Animação dos dados é só visual** [Decisão do agente principal]
- SRD: os dados definem o resultado (p. 5-6).
- MVP: o motor sorteia com a semente e só depois os dados são lançados numa mesa 3D com física, que vira as faces do dado parado para mostrar o valor já decidido (a biblioteca roda a física e depois ajusta o número). O resultado aparece quando eles param; a lista de números continua na tela. A mesa aceita d6, d8, d10, d12 e d20, até 12 dados por rolagem; com d4 (a biblioteca não fixa o valor dele), mais dados, sem WebGL ou com a mesa desligada, usa-se o dado 3D simples. A pessoa liga e desliga a mesa no rolador; sem escolha dela, "reduzir movimento" do sistema a mantém desligada. O d10 mostra 0 na face do 10, como nos dados físicos.
- Por quê: dá retorno visual sem deixar a animação decidir nada.

**S-52. Lançar os dados no combate** [Decisão do agente principal]
- SRD: o jogador rola o d20 de ataque e depois o dano (p. 5-6, 14).
- MVP: quando uma ação de personagem do jogador gera rolagens (ataque, dano, Retomar o Fôlego, reações etc.) e a mesa de dados está ligada, o motor decide a ação, mas a tela só aplica o novo estado depois de a pessoa lançar o d20 de acerto e, se houver, os dados de dano, e clicar em "Continuar" (ou "Pular animação"). Os dados caem na mesa com o valor que o motor já gravou, e o texto do resultado vem do log do motor. Se a pessoa recarregar a página no meio, a ação não foi gravada e, como a semente é a mesma, repetir a ação dá o mesmo resultado. Ataques e rolagens dos oponentes (sistema) não têm lançamento: acontecem direto. Com a mesa desligada, o fluxo é o de antes, sem pedir lançamento.
- Por quê: dá a sensação de lançar os dados sem tirar do motor a decisão do resultado.

**S-53. Modo mestre** [Decisão do agente principal]
- SRD: o Mestre decide as ações dos monstros e dos PNJs (p. 5).
- MVP: na preparação do combate há "Jogar como jogador" (padrão: o sistema joga o oponente) e "Jogar como mestre". No modo mestre, a pessoa controla todos os combatentes, inclusive o NPC: o sistema não joga turno nem decisão nenhuma, e as ações, decisões pendentes e lançamentos de dados (S-52) do NPC aparecem para ela. O modo fica salvo no estado do combate. A poção "Automático" só vale para o sistema; no modo mestre o NPC bebe se a pessoa usar o item. A ordem de iniciativa continua usando S-3 (jogador antes de NPC em empate), que não muda com o modo.
- Por quê: permite controlar os dois lados para testar, mediar ou jogar sozinho.

**S-54. Mídia (imagens e vídeos)** [Decisão do agente principal]
- SRD: não trata de arquivos de mídia; é um recurso do aplicativo, fora das regras.
- MVP: o menu "Mídia" envia imagens (PNG, JPEG, WebP, GIF; até 10 MB) e vídeos (MP4, WebM; até 100 MB), até 100 arquivos, por botão ou arrastando. Mostra galeria com miniaturas, filtro por tipo, visualizador (imagem ou vídeo com controles) e remoção com confirmação. Os arquivos ficam no IndexedDB do navegador e **não** entram no salvamento nem na exportação do jogo; sem IndexedDB valem só até recarregar (a tela avisa). SVG e outros formatos são recusados (SVG pode carregar script).
- Por quê: o localStorage do jogo (cerca de 5 MB) não comporta vídeos; manter a mídia à parte também não pesa no salvamento.

**S-55. Golpe de espada com som** [Decisão do agente principal]
- SRD: o resultado do ataque vem do d20 e do dano; o golpe é só apresentação.
- MVP: ao atacar corpo a corpo com arma (também os ataques do sistema), uma espada em SVG corta o quadrado do alvo, com um "vush" sintetizado (Web Audio, sem arquivos). Quando o resultado do d20 aparece, vem o impacto: faíscas e pancada no acerto, dourado e mais forte no crítico (a tela treme), um risco apagado e som curto no erro. Arco, arremesso, magia e ataque desarmado não têm golpe. Dois botões na barra do combate ligam e desligam a animação e o som; "reduzir movimento" do sistema desliga a animação. O motor só passou a marcar `mode` e `attackKind` no evento do ataque.
- Por quê: dá retorno visual e sonoro ao ataque sem baixar arquivos nem depender de licenças.

## F. Texto

**S-49. Tradução** [Plano]
- MVP: textos em português são tradução própria, com o nome oficial em inglês ao lado. Atribuição CC-BY-4.0 exibida em inglês, exatamente como na p. 1; nenhuma outra atribuição à Wizards.
