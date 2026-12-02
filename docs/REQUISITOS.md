# Requisitos do MVP (resumo fiel do pedido original)

## Entrega
- Um único arquivo HTML funcional (CSS e JavaScript embutidos), JSON como dados iniciais, `localStorage` para persistência.
- Sem backend, autenticação ou API externa. Funciona abrindo o arquivo no navegador.
- Arquitetura interna preparada para separar módulos e migrar para Supabase + Lovable.
- Dados orientados: nenhum valor de dano, atributo ou requisito de nível fixo na interface.
- Não inventar regra documentada no PDF. Simplificações documentadas e separadas das regras oficiais.
- Nenhum botão decorativo. Interface pronta não significa MVP pronto.

## Entidades iniciais (podem ser expandidas)
| Entidade | Campos pedidos |
|---|---|
| characters | id, name, race_id, class_id, level, experience, current_hp, max_hp, armor_class, initiative, movement_speed, proficiency_bonus |
| races | id, name, description, racial_traits, attribute_bonuses |
| classes | id, name, description, hit_die, primary_attributes, saving_throws, progression_table |
| attributes | character_id, strength, dexterity, constitution, intelligence, wisdom, charisma |
| skills | id, name, description, class_id, required_level, damage, damage_dice, damage_type, range, action_type, effects |
| character_skills | character_id, skill_id, unlocked, equipped |
| spells | id, name, description, required_level, class_id, spell_level, damage, damage_type, range, effects |
| items | id, name, description, item_type, rarity, weight, value, effects |
| character_inventory | id, character_id, item_id, quantity, equipped |
| combat_encounters | id, name, status, current_turn, current_round |
| combat_participants | id, encounter_id, character_id, initiative, position_x, position_y, current_hp, status |
| combat_logs | id, encounter_id, character_id, action_type, action_description, dice_result, damage, timestamp |

## Funcionalidades
**A. Ficha:** nome e imagem, raça e classe, nível e XP, HP atual/máximo, CA, iniciativa, velocidade, atributos, modificadores, bônus de proficiência, habilidades, magias, equipamentos, inventário. Navegação entre componentes.

**B. Habilidades:** catálogo por classe. Cada uma: nome, descrição, classe, nível necessário, tipo de ação, custo/recurso, dados de dano, tipo de dano, alcance, efeitos adicionais, requisitos de uso. Respeitar classe e nível.

**C. Progressão:** consultar a tabela de progressão da classe. Ao subir: nível, atributos (conforme as regras), novas habilidades, novos recursos, danos escalados. Habilidades futuras existem no catálogo e ficam bloqueadas. Uma única definição por habilidade.

**D. Dados:** d4, d6, d8, d10, d12, d20; quantidade; modificador; resultado individual de cada dado; total; histórico. Habilidade de 2d6 permite rolar 2d6 e calcula o dano. Testes de atributo, resistência e ataque; críticos e falhas críticas conforme a edição.

**E. Inventário:** ver, equipar, desequipar, adicionar, remover; quantidade, raridade, peso, efeitos e bônus. Equipamentos influenciam atributos e estatísticas conforme as regras.

**F. Combate:** Paladino (jogador), Guerreiro (jogador), Orc Guerreiro (NPC controlado pelo sistema). Mostrar os três, barras de HP, CA, iniciativa, status, turno, rodada, ações disponíveis, histórico. Implementar iniciativa, ordem de turnos, ataques, defesa, dano, resistências, testes de atributo, efeitos de habilidades, HP, morte e incapacitação.

**G. Tabuleiro:** grid de quadrados; ver os três; selecionar personagem; ver alcance de movimento; escolher destino; mover; ver quem está ao alcance de ataque; posições válidas e inválidas; selecionar inimigo para atacar. Calcular distância e impedir movimento inválido. Ataques respeitam alcance, linha de visão e demais restrições. 1 quadrado = 5 pés.

## Interface
Aparência de plataforma moderna de RPG de fantasia medieval: fichas organizadas, painéis de atributos, cards de habilidades, inventário visual, tabuleiro tático, barras de vida, indicadores de status, histórico. Navegação separada: Dashboard, Personagens, Ficha, Habilidades, Magias, Inventário, Combate, Progressão.

## Critérios de aceitação
1. Visualizar a ficha completa dos três personagens.
2. Visualizar atributos e modificadores.
3. Visualizar habilidades e respectivos danos.
4. Identificar habilidades bloqueadas por nível.
5. Simular evolução de nível.
6. Desbloquear habilidades após a evolução.
7. Visualizar inventário.
8. Equipar e desequipar itens.
9. Realizar rolagens de dados.
10. Calcular automaticamente o dano de habilidades.
11. Iniciar um combate com os três personagens.
12. Controlar a ordem dos turnos.
13. Movimentar personagens pelo tabuleiro.
14. Impedir movimentações fora do alcance.
15. Realizar ataques dentro das regras de alcance.
16. Calcular dano e aplicar resistências.
17. Atualizar automaticamente o HP.
18. Visualizar o histórico de combate.
19. Salvar o estado do MVP localmente.

## Entrega final (etapa 6)
HTML funcional; documentação das regras implementadas, das simplificações e das limitações conhecidas; recomendações para a próxima versão com Supabase + Lovable.
