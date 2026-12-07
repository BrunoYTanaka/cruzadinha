# Tasks: Casa todo dia, com dicas de cara própria

**Input**: Design documents from `/specs/068-casa-todo-dia/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/clue-request.md, quickstart.md

**Tests**: incluídos; o plano pede testes antes do código em cada história. Todos usam o modelo simulado (FR-016).

**Format**: `[ID] [P?] [Story?] Descrição com caminho`. `[P]` = arquivo diferente, sem depender de tarefa aberta. `G/` = `apps/api/src/sources/generated/`.

## Phase 1: Setup

- [x] T001 Rodar `npx vitest run src/sources/generated` em `apps/api` e confirmar que a suíte passa antes de qualquer mudança em `apps/api/src/sources/generated/`

---

## Phase 2: Foundational (bloqueia todas as histórias)

**Purpose**: formato novo da resposta e pedido compatível com o modelo atual da DeepSeek.

- [x] T002 Escrever em `G/schema.test.ts` os testes de `cleanClues` no formato `{ n, options: [{ style, clue }] }`: usa a primeira opção válida; ignora número desconhecido ou repetido e chaves extras; `style` "`direta`, `humor` ou `duplo`; outro valor conta como `direta`"; `clue` "3 a 120 caracteres depois de limpar espaços"; devolve a contagem por motivo (`sem dica`, `tamanho`, `marcação`, `resposta na dica`, `termo bloqueado`)
- [x] T003 Implementar em `G/schema.ts` o `clueOutputSchema` novo e o `cleanClues`, que devolve as dicas aprovadas por número (com estilo), os números pendentes e as contagens por motivo, sem texto de dica nem resposta
- [x] T004 [P] Escrever em `G/client.test.ts` os testes: o corpo leva `thinking: { type: 'disabled' }` e `max_tokens: 16000`; `400`, `401`, `404` e `422` viram `refused`; `429`, `5xx`, rede e tempo esgotado continuam `down`; `402` continua `no-credits`
- [x] T005 Implementar essas mudanças em `G/client.ts` (depende de T003 e T004)
- [x] T006 [P] Passar `sampleClues` e os dados inventados de `G/fixtures.ts` para o formato novo (2 opções `direta` por número)
- [x] T007 Mudar `G/prompt.ts` e `G/prompt.test.ts` para pedir o formato `options` e receber o número de opções por palavra; o tom fica para a US2
- [x] T008 Atualizar `G/check.ts` para o formato novo: 2 opções, conserto com 3, estilo impresso ao lado da dica, motivos da recusa e tempo de cada resposta; pôr em `G/fixtures/` uma fixture provisória no formato novo, marcada como inventada, e ajustar `G/contract.test.ts` (a resposta real entra na T031, antes do merge)

**Checkpoint**: um pedido simulado vai e volta no formato novo. `G/generated.ts` ainda usa o `cleanClues` antigo, então o `typecheck` só volta a passar na T016.

---

## Phase 3: User Story 1 - Ter a cruzada da Casa todo dia (Priority: P1) 🎯 MVP

**Goal**: dicas ruins não deixam o dia vazio.

**Independent Test**: com o modelo simulado recusando algumas palavras em chamadas seguidas, a coleta salva a cruzada em até 6 chamadas.

### Tests for User Story 1

- [x] T009 [P] [US1] Escrever em `G/schema.test.ts` os testes da regra de resposta na dica: PAR aceita "para" e recusa "par"; a comparação ignora acentos; CANTA continua recusando "cantar"
- [x] T010 [P] [US1] Escrever em `G/fill.test.ts` os testes da troca limitada: troca uma palavra recusada por vez; para quando o total passaria de 14 palavras mudadas; devolve quais recusadas ficaram sem troca; mantém os cruzamentos coerentes
- [x] T011 [US1] Reescrever em `G/generated.test.ts` os testes de tentativas e reparo: 1ª recusa pede só as mesmas palavras, com 3 opções; 2ª recusa troca a palavra; cada conserto pede todas as pendentes (novas e ainda sem dica) e só elas; queda e conteúdo inválido não contam como recusa; dicas aprovadas não são pedidas de novo; conteúdo inválido gasta a chamada e continua na mesma grade; 6 chamadas sem fechar dão `unexpected-format`; duas quedas seguidas dão `source-down` com 2 chamadas; queda, resposta e queda não encerram; `400` encerra com 1 chamada; instantes diferentes do `Clock` geram grades diferentes
- [x] T012 [P] [US1] Atualizar `apps/api/src/test/generated-collect.int.test.ts`: o modelo simulado responde no formato `options`; duas coletas que falham somam no máximo 6 chamadas e a segunda mostra `limite do dia`; coletas simultâneas passam de `<= 3` para `<= 6`. Atualizar também em `apps/api/src/test/admin-generated.int.test.ts` os valores de `callsLeft`

### Implementation for User Story 1

- [x] T013 [US1] Mudar em `G/schema.ts` a regra de resposta na dica: palavra idêntica para respostas de 3 letras, início da palavra para 4 ou mais
- [x] T014 [US1] Criar em `G/fill.ts` a troca de uma palavra por vez sobre `refillRegion`, com teto de 14 palavras mudadas por rodada
- [x] T015 [US1] Mudar `GENERATION_DAILY_CALLS` para 6 em `packages/shared/src/sources/generated-settings.ts` e ajustar os testes do painel em `apps/web/src/features/admin/` e `apps/web/src/pages/admin/` que citam o limite
- [x] T016 [US1] Trocar em `G/generated.ts` o laço de tentativas pelo laço de consertos de `data-model.md`: até 3 preenchimentos sem gastar chamada, depois uma grade só; dicas aprovadas e recusas por posição, apagadas se a palavra muda; 2 opções no primeiro pedido e 3 no conserto; encerra com 2 quedas seguidas; semente com o instante do `Clock` (depende de T003, T005, T007, T013, T014, T015)
- [x] T017 [US1] Acrescentar em `G/words/measure.ts` uma coluna com as grades que passaram para uma faixa mais rara que a da dificuldade, rodar `npm run words:measure -w @cruzadinha/api` com a lista atual e anotar o resultado em `specs/068-casa-todo-dia/research.md` (R5)
- [x] T018 [US1] Acrescentar a `G/words/excluded.txt` uma seção de palavras gramaticais (artigos, preposições, contrações, conjunções e pronomes, cerca de 158), rodar `npm run words:build -w @cruzadinha/api`, conferir que `G/words/word-list.data.ts` só perdeu essas palavras, medir de novo e anotar em R5; com menos de 29 de 30 ou mais de 30 s em alguma linha, ou mais grades alargadas no Fácil que na T017, devolver parte das palavras e repetir
- [x] T019 [P] [US1] Subir `timeout-minutes` do job `collect` para 30 em `.github/workflows/collect.yml` e corrigir o comentário (6 x 180 s)

**Checkpoint**: a Casa sai todo dia mesmo com dicas recusadas; pode ser publicada sozinha depois da T031.

---

## Phase 4: User Story 2 - Resolver dicas divertidas sem travar (Priority: P2)

**Goal**: tom de Brasil do dia a dia, com humor e no máximo uma dica de duplo sentido.

**Independent Test**: com o modelo simulado marcando várias opções `duplo`, a cruzada salva tem no máximo uma; com nenhuma, é salva do mesmo jeito.

### Tests for User Story 2

- [x] T020 [P] [US2] Escrever em `G/prompt.test.ts` os testes: 40 palavras pedem 12 de humor e uma única `duplo`; o conserto não pede `duplo`; o texto permite `___`, traz os quatro exemplos do contrato e proíbe fato a conferir, estereótipo e piada batida
- [x] T021 [P] [US2] Escrever em `G/schema.test.ts` os testes: com uma `duplo` já usada, a segunda é pulada e vale a próxima opção; sem outra opção válida, a palavra fica pendente com o motivo `duplo a mais`; dica com `___` é aceita
- [x] T022 [US2] Escrever em `G/generated.test.ts` os testes: a `duplo` aprovada na chamada 1 conta nos consertos; se a palavra dela é trocada, deixa de contar; cruzada sem `duplo` é salva; o puzzle salvo não tem `style`

### Implementation for User Story 2

- [x] T023 [US2] Escrever em `G/prompt.ts` o tom, as metas de estilo, a lacuna, os exemplos próprios e as proibições de `contracts/clue-request.md`, mantendo os temas proibidos da 064; em `DIFFICULTY_TEXT`, trocar "conhecimentos comuns" (Médio) e "conhecimentos mais específicos" (Difícil) por vocabulário geral e vocabulário menos comum, e "dicas indiretas" por "dicas menos óbvias"
- [x] T024 [US2] Aplicar em `G/schema.ts`, `G/generated.ts` e `G/check.ts` o máximo de uma dica `duplo` por cruzada

**Checkpoint**: estilo novo no ar, com o teto garantido pela marcação.

---

## Phase 5: User Story 3 - Saber por que uma dica foi recusada (Priority: P3)

**Goal**: log com a contagem de cada motivo.

**Independent Test**: simular uma recusa por regra e ler a linha do log.

- [x] T025 [US3] Escrever em `G/generated.test.ts` os testes do log: `chamada 1: 41 de 44 dicas (recusas: resposta na dica 5, tamanho 1)`, `→ troca (N palavras)` e `→ gravada`; queda e conteúdo inválido mostram o detalhe; nenhuma linha contém resposta nem dica
- [x] T026 [US3] Implementar em `G/generated.ts` uma linha de log por chamada, no formato de `contracts/clue-request.md`

---

## Phase 6: Polish & Cross-Cutting Concerns

- [x] T027 [P] Mudar o modelo padrão para `deepseek-flash` em `apps/api/src/config.ts`, `apps/api/src/config.test.ts`, `G/check.ts` e `.env.example`
- [x] T028 [P] Atualizar em `docs/deploy.md` o limite de 6, o modelo padrão, a troca da variable logo depois do merge, e os erros que abrem issue
- [x] T029 [P] Atualizar em `CLAUDE.md` o parágrafo da fonte `casa`: 6 chamadas, conserto na mesma grade, opções com estilo e no máximo uma `duplo`
- [x] T030 Rodar `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` e `npm run test:int` na raiz (`package.json`)
- [x] T031 **Obrigatória antes do merge (constituição IV); precisa do dono, pedidos pagos**: com `DEEPSEEK_API_KEY` no `.env`, rodar `npm run source:check:generated -w @cruzadinha/api -- --count=45 --save` e depois com `--count=85`, sem `--save` (tamanho do 15 x 15: precisa caber sem corte e com folga nos 180 s; acima de 150 s, rever R3), revisar o tom, reduzir a resposta salva para `G/fixtures/deepseek-response.json` e `G/fixtures/deepseek-request-answers.json` no lugar da provisória e ajustar `G/contract.test.ts`
- [ ] T032 **Depois do merge, com o dono**: seguir "Depois do merge" em `specs/068-casa-todo-dia/quickstart.md` (trocar `DEEPSEEK_MODEL`, coleta manual, revisar 7 cruzadas, acompanhar 30 dias, fechar a issue #195)

---

## Dependencies & Execution Order

- **Phase 2** depende de T001 e bloqueia todas as histórias.
- **US1** depende só da Phase 2.
- **US2**: T020, T021 e T023 dependem só da Phase 2; T022 e T024 dependem de T016.
- **US3** depende de T016.
- **Polish**: T030 depende de tudo antes dele; T031 depende de T016 (e de T024, se a US2 for no mesmo PR) e bloqueia o merge; T032 vem depois do merge.
- Em cada história, os testes vêm antes e devem falhar primeiro.
- T002, T009 e T021 mexem no mesmo arquivo, em fases diferentes.

### Parallel Opportunities

- Phase 2: T004 e T006 com T002.
- US1: T009, T010 e T012 juntos; T019 a qualquer momento.
- US2: T020 e T021 juntos.
- Polish: T027, T028 e T029 juntos.

## Parallel Example: User Story 1

```text
T009 regra da resposta na dica em G/schema.test.ts
T010 troca limitada em G/fill.test.ts
T012 limite de 6 nos testes de integração
```

## Implementation Strategy

1. **MVP**: Phases 1 a 3, mais a T031 antes do merge. Resolve os dias sem cruzada.
2. US2 dá o tom novo; US3 mostra a causa das recusas.
3. Um PR só: a Phase 2 já muda o formato que as três histórias usam. Commits separados por história.
