# Recomendações para a próxima versão (Supabase + Lovable)

## 1. Ponto de partida
- Lógica de regras sem DOM em `src/core`, `src/character` e `src/combat`: funções puras, estado de combate 100% serializável em JSON, gerador de dados injetável com semente.
- Dados em `src/data/*.json` (35 tabelas), cada regra com a página do SRD.
- Persistência atrás de `RPG.store.createRepository(adapter)`. Hoje o adaptador é o `localStorage`.
- Interface em `src/ui`, em DOM puro. **Não é reaproveitável no Lovable** (React), mas serve de especificação de telas e de comportamento.

## 2. Banco no Supabase
`docs/MODELO_DE_DADOS.md` já traz entidades, relacionamentos e o mapeamento sugerido para Postgres. Resumo da estratégia:

| Grupo | Tabelas | Observação |
|---|---|---|
| Catálogo (somente leitura) | classes, class_levels, races, backgrounds, skills, spells, feats, items, weapons, armors, conditions, npc_templates, maps, map_cells, … | Criadas por migração gerada dos JSON; leitura pública; `effects`, `scaling`, `area`, `save` como `jsonb` |
| Instância (por jogador) | characters, attributes, character_*, character_inventory | Coluna `owner_id uuid` em `characters`; as demais herdam o dono pelo `character_id` |
| Combate | combat_encounters, combat_participants, combat_logs, participant_conditions, active_effects, dice_rolls | `combat_encounters.state jsonb` guarda o estado completo e versionado |

Recomendações:
- **RLS em todas as tabelas de instância:** o jogador só vê e altera o que é dele; catálogo só leitura.
- IDs em `text` (como hoje) para preservar as referências dos JSON; `uuid` apenas para donos e encontros.
- Retratos no Supabase Storage (hoje ficam como imagem pequena dentro da linha do personagem).
- Mídia (menu "Mídia", S-54): hoje os arquivos ficam no IndexedDB do navegador, fora da exportação. No Supabase, mover para o Storage (bucket privado por usuário, com políticas RLS) e guardar só os metadados (nome, tipo, tamanho, caminho) numa tabela `media`; `RPG.store.media.create(adapter)` já aceita um adaptador com `put/getAll/get/delete/clear`.
- Versionar o esquema (`schema_version` já existe em `store.migrations`).

## 3. Passos sugeridos
1. Criar o projeto Supabase e gerar as migrações SQL a partir de `src/data` e de `MODELO_DE_DADOS.md`.
2. Escrever `supabaseAdapter` com a mesma interface do `localStorageAdapter`. O repositório hoje lê e grava o `db` inteiro; no Supabase, passar a gravar por linha, com controle de concorrência (coluna `updated_at` ou `version`).
3. Empacotar as regras como pacote TypeScript: trocar o formato de arquivo (IIFE em `RPG.*`) por módulos ES, adicionar tipos a partir do contrato (`docs/CONTRATOS.md`). Os testes (`tests/`) migram junto.
4. Refazer a interface no Lovable usando os módulos de regras como biblioteca. As rotas, telas e `data-testid` atuais servem de roteiro.
5. Ligar autenticação e o fluxo "meus personagens".

## 4. Combate com mais de uma pessoa
- O motor é determinístico: `dispatch(estado, intenção)` devolve estado novo e eventos. Isso favorece um **servidor autoritativo**.
- Para multijogador, rodar `dispatch` em uma Edge Function (Deno) ou outro serviço, **no servidor**. O gerador de dados no navegador seria trapaceável.
- Distribuir o estado por Supabase Realtime (tabela do encontro ou canal) e mostrar os `events` para animar a interface.
- Decisões pendentes (reações, Inspiração Heroica, Destruição Divina) já são parte do estado; no multijogador, cada decisão vai ao jogador dono do participante, com tempo limite.

## 5. Cuidados
- **Licença:** manter a atribuição CC-BY-4.0 exata (`meta.attribution`) em qualquer publicação. "D&D" é marca da Wizards e o SRD não a licencia; o nome do produto deve seguir "compatível com 5E". Textos em português são tradução própria.
- **Tamanho do estado de combate:** cerca de 150 KB. No banco, guardar só o estado atual e o histórico em `combat_logs`.
- **Sem dados pessoais** nos JSON de seed; manter assim.

## 6. Limitações conhecidas (versão 0.1)
**Escopo:** só Guerreiro/Champion e Paladino/Oath of Devotion jogáveis (1 a 20); sem criador de personagens, multiclasse, montarias, combate subaquático, criaturas maiores que Média, economia.

**Regras parciais ou só consulta:** Divine Sense, Faithful Steed, Draconic Flight, Darkvision com efeito, troca de iniciativa do Alert, benefício do Grappler, kit de curandeiro, arremesso de Água Benta, dádivas épicas além de Boon of Combat Prowess (as demais só somam o atributo), troca de arma de maestria após Descanso Longo, Protection from Evil and Good e Command (opção Drop) parciais. Lista completa: `docs/SIMPLIFICACOES.md` (S-1 a S-50).

**Interface:**
- "Rolar cura" (Cura Ferimentos, Retomar o Fôlego) fora do combate só rola o dado; não aplica PV nem gasta recurso. Em combate, tudo é aplicado.
- A mensagem de movimento recusado é a mesma para "longe demais" e "parede".
- A IA não pode ser pausada; células do tabuleiro no celular são pequenas (27 px).
- Os dados são lançados numa mesa 3D com física (dice-box-threejs, MIT; ver LICENCAS_TERCEIROS), que pesa cerca de 550 KB no HTML e só roda no primeiro lançamento. Sem animações de dano ou movimento. No combate, a pessoa lança os dados do próprio acerto e dano (S-52); os ataques do sistema (oponentes) acontecem direto, sem lançamento. Na versão com Supabase, o servidor continua decidindo os valores e o cliente só os apresenta.
- Exportar/importar testado só por testes automáticos.
