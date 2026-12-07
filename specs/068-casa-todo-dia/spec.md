# Feature Specification: Casa todo dia, com dicas de cara própria

**Feature Branch**: `feat/068-casa-todo-dia`

**Created**: 2026-12-07

**Status**: Draft

**Input**: User description: "Casa (fonte gerada): cruzada todo dia e dicas com cara própria. Corrigir as falhas de geração (mais opções de dica por palavra, conserto da mesma grade, limite de 6 chamadas por dia, regra mais justa para respostas de 3 letras, menos palavras gramaticais, motivo da recusa no log) e dar às dicas o tom Brasil do dia a dia com humor, com apenas 1 dica de duplo sentido por cruzada."

## Clarifications

### Session 2026-12-07

- Q: Qual o tom das dicas da Casa? → A: Brasil do dia a dia, com humor; a maioria das dicas continua direta e leve.
- Q: Quantas dicas de duplo sentido por cruzada? → A: Apenas 1; mais que isso pode frustrar o jogador.

## Contexto

De 19/11 a 06/12/2026, 8 de 18 dias ficaram sem cruzada da Casa. Em todos, a grade foi preenchida e o modelo respondeu, mas algumas dicas foram recusadas e as 3 chamadas do dia acabaram antes do conserto. A primeira tentativa teve dica recusada nos 18 dias. O reparo da 065 troca a palavra e as vizinhas, e cada palavra nova pode gerar outra dica recusada: com até 14 palavras trocadas deu certo em 6 de 8 vezes; com 16 ou mais, em 1 de 10. Quando o reparo falha, a grade inteira é descartada, com mais de 40 dicas boas.

Além disso, o dono acha a cruzada sem graça: as dicas parecem definições de dicionário.

Esta feature muda as regras FR-008 e SC-003 da 064 e FR-010, FR-011 e SC-006 da 065. O resto das duas continua valendo.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Ter a cruzada da Casa todo dia (Priority: P1)

Quem joga a Casa abre o dia e encontra a cruzada. Uma ou outra dica ruim do modelo não deixa o dia vazio: o sistema aproveita o que já está bom e conserta só o que falta.

**Why this priority**: sem cruzada publicada, nenhuma melhora de estilo chega ao jogador.

**Independent Test**: com o modelo simulado devolvendo dicas ruins para algumas palavras em chamadas seguidas, a coleta termina com a cruzada salva dentro do limite do dia.

**Acceptance Scenarios**:

1. **Given** uma palavra com várias opções de dica, **When** a primeira é inválida e a segunda é válida, **Then** a segunda é usada, sem outra chamada.
2. **Given** 3 palavras sem nenhuma opção válida, **When** a coleta continua, **Then** ela pede de novo só essas 3 e mantém a grade e as outras dicas.
3. **Given** uma palavra recusada também no segundo pedido, **When** há troca possível de até 14 palavras, **Then** o sistema troca a região e pede dica só das palavras novas e das que ainda estão sem dica.
4. **Given** uma troca que deixa palavras sem dica válida, **When** ainda há chamada do dia, **Then** o conserto segue na mesma grade, com as dicas aprovadas guardadas.
5. **Given** as 6 chamadas do dia usadas sem fechar a cruzada, **When** a execução termina, **Then** a falha é relatada como falha da fonte, e a execução seguinte do dia é pulada com "limite do dia".

---

### User Story 2 - Resolver dicas divertidas sem travar (Priority: P2)

Quem joga encontra dicas leves, com cara de Brasil do dia a dia. Algumas fazem sorrir, uma só brinca com duplo sentido, e as diretas dão as letras que ajudam nas outras.

**Why this priority**: é o que dá identidade à Casa, mas depende de ela existir todo dia.

**Independent Test**: gerar 7 cruzadas e o dono ler as dicas, contando as de duplo sentido e as que considera sem graça ou erradas.

**Acceptance Scenarios**:

1. **Given** uma cruzada de 40 respostas, **When** as dicas são pedidas, **Then** o pedido é de 1 de duplo sentido, cerca de 12 de humor e o resto diretas e leves.
2. **Given** a resposta TRAGAM, **When** a dica é uma lacuna como "'___ gelo!', súplica no churrasco", **Then** ela é aceita.
3. **Given** mais de uma dica marcada como de duplo sentido, **When** a cruzada é montada, **Then** no máximo uma entra.
4. **Given** nenhuma dica de duplo sentido válida, **When** as outras estão prontas, **Then** a cruzada é salva sem ela.

---

### User Story 3 - Saber por que uma dica foi recusada (Priority: P3)

O dono lê o log da coleta e vê quantas dicas cada regra recusou, sem ver respostas nem dicas.

**Why this priority**: hoje o log só diz "dica inválida", e a próxima correção depende de saber a causa.

**Independent Test**: simular uma dica recusada por regra e conferir a contagem de cada motivo no log.

**Acceptance Scenarios**:

1. **Given** duas dicas com a resposta no texto e uma longa demais, **When** a chamada é registrada, **Then** o log traz a contagem de cada motivo, sem texto de dica nem resposta.

### Edge Cases

- Resposta de 3 letras dentro de outra palavra da dica (PAR em "para", USA em "usado"): aceita. A palavra idêntica, com ou sem acento, continua recusada.
- Item a mais, repetido ou com número desconhecido na resposta do modelo: ignorado, sem derrubar as dicas boas.
- A região só fecha trocando mais de 14 palavras, ou não fecha: o sistema pede de novo as mesmas palavras.
- Provedor fora do ar em duas chamadas seguidas: a execução para e deixa o resto das chamadas para a próxima do dia.
- "Sem créditos", chave recusada ou pedido recusado pelo provedor (como um modelo aposentado): encerra na hora, sem gastar as outras chamadas.
- Nova coleta no mesmo dia, depois de falha ou descarte: começa com outra grade.
- Grade de 15 x 15 com várias opções por palavra: a resposta MUST caber inteira, sem ser cortada.
- Tirar palavras gramaticais impede a grade de fechar em algum tamanho: volta-se parte delas até cumprir SC-004.
- Site publicado antes desta mudança, com limite 3, recebendo "6 chamadas restantes": o painel continua abrindo.
- Descarte no `/admin`: a próxima coleta usa só as chamadas que sobraram das 6.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: O sistema MUST pedir ao modelo de 2 a 3 opções de dica por resposta e MUST usar a primeira válida que respeite FR-009.
- **FR-002**: O sistema MUST guardar toda dica aprovada enquanto a resposta dela estiver na grade, e MUST NOT descartar a grade por dica faltando ou inválida enquanto houver chamada na execução.
- **FR-003**: O conserto MUST pedir primeiro outra dica para as mesmas respostas. A resposta recusada de novo MUST ser trocada, com as vizinhas necessárias, se as trocas da rodada (entre uma chamada e a seguinte) somarem no máximo 14 palavras; senão, o pedido é repetido.
- **FR-004**: O limite MUST ser de 6 chamadas ao modelo por fonte gerada e por dia, somando pedidos, consertos e todas as execuções, inclusive após um descarte.
- **FR-005**: Duas chamadas seguidas sem resposta do provedor (fora do ar, tempo esgotado ou falha de rede) MUST encerrar a execução como falha da fonte.
- **FR-006**: Para respostas de 3 letras, a dica MUST ser recusada só se tiver a palavra idêntica, sem contar acentos. Para as de 4 ou mais, continua recusada a dica com palavra que começa pela resposta. O pedido MUST continuar proibindo qualquer forma da resposta.
- **FR-007**: Artigos, preposições, contrações, conjunções e pronomes (UMA, COM, DAS) MUST sair da lista de respostas, menos as poucas necessárias para as grades grandes do Fácil fecharem sem recorrer a palavras bem mais raras (research R5), e SC-004 MUST continuar cumprido.
- **FR-008**: O pedido MUST descrever o tom: Brasil do dia a dia, leve e com humor, na dificuldade configurada. MUST pedir cerca de 30% de dicas de humor, 1 de duplo sentido e o resto diretas.
- **FR-009**: Uma cruzada MUST ter no máximo 1 dica marcada como de duplo sentido. A falta dela MUST NOT impedir a publicação.
- **FR-010**: A dica MAY usar lacuna (`___`) no lugar da resposta, desde que o resto da frase leve a ela.
- **FR-011**: O pedido MUST evitar fatos que dependem de conferência (datas, recordes, obras, pessoas), estereótipos e piadas batidas, como as de sogra, e MUST manter os temas proibidos da 064.
- **FR-012**: Os exemplos do pedido MUST ser próprios e MUST NOT ser copiados de outras fontes de cruzadas.
- **FR-013**: O log MUST registrar, por chamada ao modelo, quantas opções cada regra recusou, e MUST NOT ter texto de dica nem resposta.
- **FR-014**: O `/admin` MUST mostrar as chamadas restantes com o novo limite, e um site anterior MUST continuar funcionando com a API nova.
- **FR-015**: O jogador MUST NOT ver o estilo da dica nem menção a IA, modelo ou provedor. Cruzadas já salvas MUST NOT mudar.
- **FR-016**: Os testes automáticos MUST usar o modelo simulado.

### Key Entities

- **Opção de dica**: texto proposto para uma resposta, com o estilo (direta, humor ou duplo sentido). Só a escolhida é salva, sem o estilo.
- **Chamadas do dia**: a mesma contagem da 064, agora com limite de 6.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Em 30 dias seguidos após a publicação, pelo menos 29 têm cruzada da Casa (antes, 10 de 18), sem contar dias sem créditos ou com o provedor fora do ar.
- **SC-002**: Nesses 30 dias, pelo menos 80% das cruzadas saem com até 3 chamadas, e nenhum dia passa de 6.
- **SC-003**: Em 7 cruzadas revisadas pelo dono, nenhuma tem mais de 1 dica de duplo sentido, e ele aprova pelo menos 80% das dicas.
- **SC-004**: Em 30 datas simuladas por tamanho (9, 11, 13, 15) e dificuldade, a grade fecha em pelo menos 29, em até 30 segundos cada, sem chamada ao modelo.
- **SC-005**: Toda recusa de dica no log tem um motivo identificado.

## Assumptions

- O estilo é o que o modelo declara. O sistema garante o máximo de 1 pela marcação; se a marcação está certa, só a revisão do dono confirma (SC-003).
- "Apenas 1" é meta e teto: uma cruzada sem dica de duplo sentido é melhor que um dia sem cruzada.
- Repetir o pedido antes de trocar muda a decisão de 19/11 (065). Na época não havia lacuna nem várias opções, que dão saída a verbos conjugados.
- O custo por dia pode subir, por respostas maiores e até 6 chamadas; o dono aceitou o limite de 6 em 07/12.
- O tempo máximo da coleta agendada precisa comportar 6 chamadas lentas; o valor fica para o plano.

### Fora do escopo

- Banco de palavras especiais revisado, nomes próprios e respostas longas.
- Novos tipos de cruzada (temática, mini, difícil).
- Avaliação de dicas no `/admin`.
