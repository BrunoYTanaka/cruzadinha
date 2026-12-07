# Data Model: Casa todo dia, com dicas de cara própria

Nenhuma tabela, coluna ou migração muda. Tudo abaixo vive em memória durante a coleta.

## Opção de dica

| Campo   | Regra                                                                                      |
| ------- | ------------------------------------------------------------------------------------------ |
| `clue`  | 3 a 120 caracteres depois de limpar espaços; ver o [contrato](./contracts/clue-request.md) |
| `style` | `direta`, `humor` ou `duplo`; outro valor conta como `direta`; nunca é salvo               |

## Estado da geração

| Campo           | Regra                                                                  |
| --------------- | ---------------------------------------------------------------------- |
| grade           | uma por execução; muda só por troca local                              |
| dicas aprovadas | por posição da palavra, com o estilo; apagada se a palavra muda        |
| recusas         | por posição; zera se a palavra muda; com 2, a palavra pode ser trocada; só conta quando o modelo respondeu e nenhuma opção serviu (queda e conteúdo inválido não contam) |
| quedas seguidas | zera quando o provedor responde; com 2, encerra                        |

```text
pendente ── opção válida ──> aprovada
pendente ── 1ª recusa ─────> pendente (pede outra dica)
pendente ── 2ª recusa ─────> trocada, se couber em 14 palavras; senão, pendente
trocada ───────────────────> palavras novas pendentes, recusas zeradas
sem pendentes ─────────────> cruzada salva
```

## Chamadas do dia

`GENERATION_DAILY_CALLS` passa de 3 para 6. Chave, janela e tabela `rate_limit_attempts` não mudam. `callsLeft` não tem máximo no schema de resposta, então um site anterior aceita 6.
