# Research: Casa todo dia, com dicas de cara própria

Medições de 2026-12-07 com a lista real, em 30 datas por tamanho e dificuldade.

## R1. Consertar a mesma grade

- **Decision**: preencher uma grade por execução e repetir até acabar as pendências ou as chamadas: reservar, pedir as pendentes, guardar as boas. As dicas ficam num mapa por posição da palavra; trocar a palavra apaga a dica dela.
- **Rationale**: nos 8 dias perdidos, uma grade com mais de 40 dicas boas foi jogada fora por 1 a 5 recusas.
- **Alternatives considered**: guardar a grade incompleta no banco entre execuções (schema novo para um caso raro); só subir o limite (continua descartando o que está bom).

## R2. Repetir antes de trocar, e trocar pouco

- **Decision**: na primeira recusa, pedir outra dica para a mesma palavra. Na segunda, trocar uma palavra recusada por vez, com `refillRegion`, enquanto o total trocado na rodada for de até 14. A que não couber é pedida de novo.
- **Rationale**: trocar uma palavra só fecha com até 14 mudanças em 23 a 29 de 30 grades; trocar três juntas, em 2 a 13 de 30. Em produção, trocas de até 14 deram certo em 6 de 8 e as maiores em 1 de 10.
- **Alternatives considered**: trocar todas juntas, como na 065 (troca metade da grade); nunca trocar (verbo difícil gastaria todas as chamadas).

## R3. Duas opções no pedido, três no conserto

Teste real de 2026-12-07 com `deepseek-flash`: 45 palavras em 8,5 a 10,1 s e 85 em 19,6 s, sem corte, todas com dica na primeira chamada.

- **Decision**: 2 opções por palavra no primeiro pedido e 3 nos consertos; `max_tokens` 16000; timeout de 180 s mantido.
- **Rationale**: estimativa de cerca de 37 tokens por opção: 85 palavras com 2 opções dão uns 6300 tokens; com 3, uns 9400, perto demais dos 180 s. O conserto tem poucas palavras e pode pedir mais. A API aceita até 393216 em `max_tokens`.
- **Alternatives considered**: 3 opções sempre (lento no 15 x 15); dividir o pedido em dois (gasta o dobro de chamadas).

## R4. Um duplo sentido por cruzada

- **Decision**: cada opção traz `style` (`direta`, `humor` ou `duplo`). O código usa a primeira opção válida, pulando `duplo` se a cruzada já tem uma. Estilo ausente ou desconhecido conta como `direta`. O conserto só pede `direta`. O código diz quais números levam `humor`.
- **Rationale**: é o único controle possível sem outra chamada. O modelo pode errar a marcação; a revisão do dono cobre isso (SC-003). No teste real de 2026-12-07, deixado livre, o modelo marcou 130 de 130 dicas como `humor`, até em "escravas"; com os números definidos pelo código, a proporção ficou perto da pedida.
- **Alternatives considered**: uma segunda chamada como revisora (custo e mais uma falha possível); o código sortear a palavra do duplo sentido (nem toda palavra rende).

## R5. Palavras gramaticais

- **Decision**: tirar cerca de 140 artigos, preposições, contrações, conjunções e pronomes por `excluded.txt`, manter 19 (ELE, MEU, SEM, ATÉ, ALGO e parecidas) e subir o prazo de preenchimento de 20 para 28 s. Saem também 10 palavras achadas no teste real: nomes próprios (como MÔNICA e TERESA) e as formas de "escravo".
- **Rationale**: todas as combinações continuam fechando 30 de 30. Sem as 19, o Fácil grande precisava de mais palavras raras. Medido em condições iguais, só no Fácil, em grades de 30 que passaram para uma faixa mais rara:

| Lista                       | 13 x 13 | 15 x 15 | Pior tempo |
| --------------------------- | ------- | ------- | ---------- |
| antiga, prazo de 20 s       | 0       | 12 a 15 | 15,7 s     |
| sem todas, prazo de 20 s    | 6       | 23      | 20,0 s     |
| mantendo 19, prazo de 28 s  | 0       | 17      | 22,0 s     |

- **Limite aceito**: o Fácil 15 x 15 fica um pouco pior que antes (17 contra 12 a 15). Médio e Difícil quase não mudam, e a produção usa 11 x 11.
- **Alternatives considered**: tirar também verbos auxiliares como SER e TEM (são palavras de verdade e a lacuna as resolve).

## R6. Nome do modelo e raciocínio

- **Decision**: enviar `thinking: { "type": "disabled" }` e mudar o padrão para `deepseek-flash`. A variable do GitHub muda logo depois do merge, antes da próxima coleta.
- **Rationale**: a DeepSeek anunciou o fim do nome `deepseek-chat` para 2026-07-24. Ele ainda respondia em 2026-12-06, mas pode parar sem aviso. Em `deepseek-flash` o raciocínio vem ligado se o pedido não o desliga.
- **Alternatives considered**: ligar o raciocínio para dicas melhores (mais lento e caro; avaliar depois com a Casa estável).

## R7. Erros do provedor

- **Decision**: `400`, `404` e `422` encerram a execução, como o `401`. Duas falhas seguidas do tipo `down` também encerram. Conteúdo inválido mantém as pendências e segue o laço.
- **Rationale**: um nome de modelo aposentado responderia o mesmo erro 6 vezes e gastaria o dia inteiro. Uma queda curta deixa 4 chamadas para a coleta seguinte.
- **Alternatives considered**: espera entre tentativas (a segunda coleta do dia já faz esse papel).

## R8. Fixture real do contrato

- **Decision**: gravar uma resposta real no formato novo com `source:check:generated --save`, reduzi-la e trocar a fixture.
- **Rationale**: o princípio IV pede resposta real. Não há chave da DeepSeek no `.env` local, então o dono precisa rodar o comando ou cadastrar a chave. É um pedido pago e obrigatório antes do merge.
- **Alternatives considered**: fixture só inventada (não detecta mudança do fornecedor).

## R9. Semente da grade

- **Decision**: incluir o instante do `Clock` na semente.
- **Rationale**: hoje a semente é só a data e a tentativa, então a coleta depois de uma falha ou de um descarte começa com a mesma grade e as mesmas palavras difíceis. Com o `Clock` injetado, os testes seguem determinísticos.
- **Alternatives considered**: usar a contagem de chamadas do dia (o adaptador não a conhece).
