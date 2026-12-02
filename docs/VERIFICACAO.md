# Verificação dos 19 critérios de aceitação

Versão 0.1. Verificado pelo agente principal no navegador embutido do app Claude (base Chromium), sobre `dist/index.html` servido em `localhost`, mais a suíte automática (`npm test`: **264 testes, todos passando**).

| # | Critério | Como foi verificado | Resultado |
|---|---|---|---|
| 1 | Ficha completa dos personagens | Tela Ficha dos quatro personagens (Paladino, Guerreiro, Orc, Orc Veterano): PV, CA com origem, iniciativa, velocidade, proficiência, ataques, recursos, talentos, magias, inventário | Passou |
| 2 | Atributos e modificadores | Ficha do Paladino: For 15 (+2), Des 10 (+0), Con 13 (+1), Int 8 (−1), Sab 13 (+1), Car 16 (+3); resistências proficientes Sab +3 e Car +5 | Passou |
| 3 | Habilidades e danos | Tela Habilidades: cards com todos os campos pedidos; danos e botões de rolagem só onde há dado | Passou |
| 4 | Habilidades bloqueadas por nível | Guerreiro nível 1: 7 disponíveis e 19 bloqueadas, com texto "Requer nível N de Guerreiro" | Passou |
| 5 | Simular evolução de nível | Tela Progressão: Guerreiro 1 → 2 → 3 pela interface (PV 12 → 20 → 28; escolha obrigatória de subclasse). Níveis 1 a 20 das duas classes cobertos por testes automáticos e por uma subida completa feita pelo agente de interface | Passou |
| 6 | Desbloquear habilidades após evoluir | Após o nível 3: 12 disponíveis e 14 bloqueadas; Surto de Ação, Crítico Aprimorado e Atleta Notável liberados; crítico da ficha passa de 20 para 19 | Passou |
| 7 | Visualizar inventário | Tela Inventário com peso, carga, raridade, efeitos, sintonização | Passou |
| 8 | Equipar e desequipar | Paladino: sem escudo CA 18 → 16; reequipado 18; sem armadura 12; armadura de volta 18 | Passou |
| 9 | Rolagens de dados | Rolador (d4 a d20, quantidade, modificador, vantagem/desvantagem, histórico) e testes da ficha | Passou |
| 10 | Dano de habilidade automático | Espada longa: 1d8 + 2 = 7; crítico 2d8 + 2 = 11, com os dados individuais | Passou |
| 11 | Combate com os três | Combate iniciado com Paladino, Guerreiro e Orc | Passou |
| 12 | Ordem dos turnos | Iniciativa (Orc 21, Guerreiro 4, Paladino 1), rodadas, "Encerrar turno", turnos do Orc jogados pela IA | Passou |
| 13 | Movimentar no tabuleiro | Guerreiro moveu para (2, 5) clicando na célula alcançável; custo e posição atualizados | Passou |
| 14 | Impedir movimento fora do alcance | Clique em célula distante e em parede: recusado com "Destino fora do alcance de movimento ou inválido." | Passou |
| 15 | Ataques conforme alcance | Espada com alvo a 10 pés: ação desabilitada com o motivo "Fora do alcance (10 pés; alcance 5 pés)"; atrás de parede: "Alvo atrás de cobertura total"; adjacente: ataque executado | Passou |
| 16 | Dano e resistências | Sopro de fogo contra o Orc sob a poção: 5 de fogo viram 2 ("Resistência: 5→2 fogo"); sem poção, sucesso na resistência: 7 → 3 | Passou |
| 17 | HP atualizado automaticamente | PV do Orc 32 → 22 após acerto (2 absorvidos por PV temporários); Paladino 11 → 2; mortes e inconsciência | Passou |
| 18 | Histórico do combate | Painel de histórico e de rolagens, com cada dado | Passou |
| 19 | Salvar localmente | Recarregar a página com uma decisão pendente no meio do combate: mesmo turno, PV, histórico e decisão. Exportar, importar e restaurar existem; importação inválida recusada (testes automáticos) | Passou |

## Também exercitado
- Derrota com morte por três falhas e Resistência Implacável do Orc; botão "Preparar para nova luta"; início de novo combate.
- Inspiração Heroica (pausa, reroll), Atacante Selvagem, fogo amigo do Sopro, prévia da área.
- Telas em 375 px: sem rolagem horizontal da página em nenhuma rota; sem erros no console.
- Simulação automática: mais de mil combates completos (níveis 1 a 20) sem intenção recusada nem violação de invariantes.

## Não verificado
- Download do arquivo de exportação e uso do seletor de arquivo na importação (só testes automáticos).
- Outros navegadores, leitores de tela e telas de toque reais.
- Revisão visual de cada tela em cada tamanho; avaliação de balanceamento além do encontro inicial.
