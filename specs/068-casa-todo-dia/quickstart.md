# Quickstart: validar a Casa todo dia

Comandos na raiz do repositório, com Node.js 24 e Docker.

## Sem gastar crédito

1. `cd apps/api && npx vitest run src/sources/generated`: cobre opções, consertos, trocas, limite, erros e log.
2. `npm run test:int`: duas coletas que falham somam no máximo 6 chamadas, e a seguinte mostra `limite do dia`.
3. `npm run words:measure -w @cruzadinha/api`: pelo menos 29 de 30 em todas as linhas (SC-004), até 30 s por grade.

## Com o modelo real, antes do merge (gasta crédito)

Com `DEEPSEEK_API_KEY` no `.env` local:

```bash
npm run source:check:generated -w @cruzadinha/api -- --count=45 --save
npm run source:check:generated -w @cruzadinha/api -- --count=85
```

Esperado: todas as respostas com dica, no máximo uma `duplo`, tom conforme o [contrato](./contracts/clue-request.md). O segundo pedido confere se o tamanho do 15 x 15 cabe sem corte e com folga nos 180 s. O arquivo salvo no primeiro, reduzido, vira a fixture do teste de contrato.

## Depois do merge

1. Logo depois do merge, antes da próxima coleta: `gh variable set DEEPSEEK_MODEL --body deepseek-flash`.
2. `gh workflow run collect.yml` num dia ainda sem Casa; conferir no log as linhas `chamada N` e `gravada`.
3. No dia seguinte, conferir o log de novo.
4. Ler 7 cruzadas no `/admin` (SC-003) e acompanhar 30 dias (SC-001 e SC-002).
5. Com a Casa estável, fechar a issue #195: enquanto ela está aberta, falhas novas não abrem outra.
