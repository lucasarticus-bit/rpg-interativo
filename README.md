# RPG Interativo — compatível com 5E

MVP local de RPG tático com ficha, progressão, inventário, rolagem de dados e combate em grid, baseado no System Reference Document 5.2.1. Entregue como **um único arquivo HTML** (`dist/index.html`), sem servidor nem internet. Os dados rolam numa mesa 3D com física, e o menu Mídia guarda imagens e vídeos no navegador. O estado fica no `localStorage` do navegador.

## Usar
```
npm run build      # gera dist/index.html
node serve.js      # opcional: serve o arquivo em http://localhost:4173
npm test           # 264 testes (regras, dados, personagem, combate, telas)
```
Node (testado na v24) só é necessário para build e testes. Não há dependências.

## Estrutura
```
docs/        REQUISITOS, PLANO_TECNICO, CONTRATOS, REGRAS, SIMPLIFICACOES,
             MODELO_DE_DADOS, VERIFICACAO, MIGRACAO, LICENCAS_TERCEIROS
src/data/    35 tabelas JSON (catálogos e personagens iniciais, com página do SRD)
src/core/    dados, rng e regras puras
src/character/  ficha derivada, progressão, inventário, magias
src/combat/  motor de combate, grid, IA, persistência do combate
src/store/   repositório e adaptadores de armazenamento
src/ui/      interface (DOM puro, CSS)
tests/       node --test
build.js     une tudo em dist/index.html
```
Camadas: `ui → character/combat → core → data`. Regras nunca tocam o DOM; a interface não calcula regra.

## Documentação
- Regras implementadas e fontes: `docs/REGRAS.md`; simplificações e decisões: `docs/SIMPLIFICACOES.md`.
- Modelo de dados: `docs/MODELO_DE_DADOS.md`; contratos entre módulos: `docs/CONTRATOS.md`.
- Verificação dos 19 critérios: `docs/VERIFICACAO.md`.
- Próxima versão (Supabase + Lovable) e limitações: `docs/MIGRACAO.md`.
- Licenças de terceiros (SRD, mesa de dados e dado 3D, MIT): `docs/LICENCAS_TERCEIROS.md`.

## Licença e atribuição
This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.

O app exibe essa atribuição. Textos em português são tradução própria. Este projeto não é afiliado à Wizards of the Coast.
