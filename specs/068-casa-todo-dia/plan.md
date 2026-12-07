# Implementation Plan: Casa todo dia, com dicas de cara própria

**Branch**: `feat/068-casa-todo-dia` | **Date**: 2026-12-07 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/068-casa-todo-dia/spec.md`

## Summary

A geração passa a ter uma grade só por execução e um laço de consertos sobre ela: pede as dicas pendentes, guarda as boas, repete as recusadas e troca a palavra recusada duas vezes, se a troca for pequena. O limite do dia sobe para 6. O pedido ganha tom próprio, 2 opções por palavra (3 no conserto) e o estilo de cada opção, para o código deixar passar no máximo uma de duplo sentido. Nenhuma tabela, rota ou tela nova.

## Technical Context

**Language/Version**: TypeScript 6 strict, Node.js 24

**Primary Dependencies**: Zod e `fetch` nativo, já em uso; nenhuma dependência nova. API da DeepSeek conferida no Context7 em 2026-12-07

**Storage**: PostgreSQL sem mudança de schema; `rate_limit_attempts` continua contando as chamadas

**Testing**: Vitest com modelo simulado; integração com Testcontainers; `words:measure` e `source:check:generated` sob demanda

**Target Platform**: coleta no GitHub Actions

**Project Type**: monorepo web (API, site e `shared`)

**Performance Goals**: grade em até 30 s; resposta do modelo em até 180 s por chamada

**Constraints**: até 6 chamadas por fonte e dia; log sem dicas nem respostas; site anterior funciona com a API nova

**Scale/Scope**: 1 cruzada por dia, de 30 respostas (9 x 9) a 85 (15 x 15)

## Constitution Check

| Princípio                   | Situação                                                                                         |
| --------------------------- | ------------------------------------------------------------------------------------------------ |
| I. TypeScript estrito       | OK: a resposta do modelo entra como `unknown` e passa por Zod                                    |
| II. Qualidade automatizada  | OK: testes antes do código em cada história                                                      |
| III. Camadas                | OK: rotas, serviços e repositórios não mudam                                                     |
| IV. Adaptadores             | OK com pendência: o formato muda, então a fixture real precisa ser gravada de novo (research R8) |
| V. Lógica de jogo           | Não se aplica                                                                                    |
| VI. Segurança               | OK: log só com contagens; chave só no secret                                                     |
| VII. Testes sem internet    | OK: modelo simulado                                                                              |
| VIII. Conteúdo de terceiros | OK: exemplos próprios no pedido                                                                  |
| IX. Migrações               | OK: sem mudança de schema                                                                        |

Reavaliado depois do desenho: sem violações.

## Project Structure

### Documentation (this feature)

```text
specs/068-casa-todo-dia/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── clue-request.md
└── tasks.md             # criado por /speckit-tasks
```

### Source Code (repository root)

```text
packages/shared/src/sources/generated-settings.ts   # GENERATION_DAILY_CALLS = 6
apps/api/src/
├── config.ts                                       # modelo padrão deepseek-flash
├── sources/generated/
│   ├── generated.ts                                # laço de consertos na mesma grade
│   ├── fill.ts                                     # troca limitada a 14 palavras
│   ├── schema.ts                                   # opções, estilo e motivo da recusa
│   ├── prompt.ts                                   # tom, exemplos e metas de estilo
│   ├── client.ts                                   # max_tokens, thinking, erros 4xx
│   ├── check.ts                                    # acompanha o formato novo
│   ├── fixtures.ts, fixtures/                      # formato novo
│   └── words/excluded.txt, word-list.data.ts       # sem palavras gramaticais
└── test/generated-collect.int.test.ts, admin-generated.int.test.ts
.github/workflows/collect.yml                       # timeout-minutes: 30
docs/deploy.md, .env.example, CLAUDE.md             # limite, modelo e regras
```

**Structure Decision**: tudo fica no adaptador `sources/generated/`. O `/admin` lê o limite da constante de `shared`, então só os textos dos testes podem mudar.

## Ordem de publicação

1. Antes do merge, testar o modelo real `deepseek-flash` (T031).
2. Mesclar e, antes da próxima coleta, trocar a variable `DEEPSEEK_MODEL` para `deepseek-flash`. Assim a produção usa o modelo testado; `deepseek-chat` com `thinking` nunca foi testado.
3. Não trocar a variable antes do merge: o código atual não desliga o raciocínio, que nesse modelo vem ligado e gastaria os tokens da resposta (research R6).

## Complexity Tracking

Sem violações.
