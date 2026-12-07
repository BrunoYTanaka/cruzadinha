# Contract: pedido de dicas à DeepSeek (só na coleta)

Substitui `specs/065-cruzada-densa/contracts/clue-request.md`.

## Pedido

`POST /chat/completions`, como na 065, com estas diferenças:

```json
{ "model": "deepseek-flash", "thinking": { "type": "disabled" }, "max_tokens": 16000 }
```

### system

O texto mantém as regras da 065 e os temas proibidos, e acrescenta:

- tom de Brasil do dia a dia, leve e com humor, sem fato que precise de conferência, estereótipo ou piada batida;
- `direta` nunca é definição de dicionário: mostra a palavra numa cena do cotidiano, com exemplos de ruim e boa no texto;
- palavra de tema sério (crime, doença, injustiça) sempre `direta`, sem graça;
- lacuna `___` permitida, se o resto da frase levar à resposta;
- estilos `direta`, `humor` e `duplo`;
- exemplos próprios:

| Resposta | Estilo | Dica                                        |
| -------- | ------ | ------------------------------------------- |
| gato     | humor  | Dono da casa em que você paga o aluguel     |
| lua      | humor  | Culpada pelo corte de cabelo que deu errado |
| tragam   | direta | "\_\_\_ gelo!", súplica no churrasco        |
| rede     | duplo  | Pega peixe, gol e preguiçoso                |

### user

Dificuldade, número de opções por palavra (2 no primeiro pedido, 3 no conserto), metas de estilo e a lista numerada. Primeiro pedido: o código lista os números que levam `humor` (3 em cada 10, espalhados), o modelo escolhe exatamente um outro para `duplo` e o resto é `direta`. Conserto: só `direta`, com o aviso de que a dica anterior foi recusada quando a palavra é a mesma.

## Resposta

```json
{ "clues": [{ "n": 1, "options": [{ "style": "humor", "clue": "…" }] }] }
```

Número desconhecido ou repetido e chaves extras são ignorados. Vale a primeira opção que passar em todas as regras:

| Motivo no log      | Regra                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------- |
| `sem dica`         | número ausente, sem opções ou texto que não é string                                        |
| `tamanho`          | menos de 3 ou mais de 120 caracteres                                                        |
| `marcação`         | contém `<`, `>`, `http:`, `https:` ou `www.`                                                |
| `resposta na dica` | 3 letras: palavra idêntica; 4 ou mais: palavra que começa pela resposta; sem contar acentos |
| `termo bloqueado`  | lista de bloqueio da 064                                                                    |
| `duplo a mais`     | a cruzada já tem uma dica `duplo`                                                           |

## Erros

| Resposta                           | Efeito                             |
| ---------------------------------- | ---------------------------------- |
| `402`                              | encerra, `sem créditos`            |
| `401` e os outros `4xx`            | encerra, `refused`                 |
| `429`, `5xx`, rede, tempo esgotado | 2 seguidas encerram, `source-down` |
| conteúdo inválido ou cortado       | gasta a chamada e o laço segue     |
| sem chamada na primeira reserva    | pulo quieto, `limite do dia`       |
| chamadas acabam com pendências     | `unexpected-format`                |

## Log

Uma linha por chamada, só com contagens:

```text
[Casa] chamada 1: 41 de 44 dicas (recusas: resposta na dica 5, tamanho 1)
[Casa] chamada 2: 43 de 44 dicas (recusas: resposta na dica 3)
[Casa] chamada 3: 44 de 44 dicas → gravada
```

Uma troca aparece como `→ troca (6 palavras)` no fim da linha da chamada que a causou.
