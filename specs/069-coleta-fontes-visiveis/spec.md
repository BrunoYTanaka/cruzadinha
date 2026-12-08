# Feature Specification: Coleta só das fontes visíveis e falhas com motivo

**Feature Branch**: `feat/069-coleta-fontes-visiveis`

**Created**: 2026-12-08

**Status**: Draft

**Input**: User description: "Faz a coleta ignorar as fontes escondidas e melhora os logs para facilitar os erros."

## Contexto

A Cruzadas Clube parou de coletar em 2026-12-06 (issue #196). A Cloudflare da fonte passou a exigir um desafio antibot dos runners do GitHub, mas o log dizia só `unavailable`: foi preciso um teste à parte para achar a causa. Esconder a fonte no painel também não parava a coleta, que seguiria falhando todo dia.

Esta feature troca a FR-014 da 060 e a FR-027 da 064, que mandavam coletar e gerar também as fontes escondidas.

## User Scenarios & Testing

### User Story 1 - Esconder uma fonte para a coleta dela (Priority: P1)

O admin esconde uma fonte em `/admin`. A próxima coleta não faz nenhum pedido a ela, diz isso no log e não falha por causa dela.

**Acceptance Scenarios**:

1. **Given** uma fonte escondida, **When** a coleta roda, **Then** nenhum pedido vai à fonte, o log mostra `[<Fonte>] Escondida no painel: coleta pulada.` e as outras fontes são coletadas.
2. **Given** a Casa escondida (inclusive sem linha de configuração), **When** a coleta roda, **Then** o modelo não é chamado e nenhuma chamada do dia é gasta.
3. **Given** uma fonte que volta a ser visível, **When** a coleta roda, **Then** ela busca hoje e os dias que faltam na janela (`COLLECT_HISTORY_DAYS`); a Casa gera só o dia de hoje.

### User Story 2 - Entender a falha pelo log (Priority: P1)

Uma fonte falha. A linha do log, copiada para a issue `fonte-quebrada`, diz o que aconteceu.

**Acceptance Scenarios**:

1. **Given** uma falha com detalhe, **When** a coleta termina, **Then** a linha é `[<Fonte>] Falhou em <data>: <motivo> (<detalhe>)`.
2. **Given** um desafio da Cloudflare na lista da Cruzadas Clube, **Then** o detalhe é `lista: HTTP 403, desafio da Cloudflare`.
3. **Given** um pedido que não termina, **Then** o detalhe separa `tempo esgotado` de `falha de rede`, com o código do erro quando existe (`falha de rede, ECONNRESET`).

## Requirements

- **FR-001**: `puzzles collect` MUST pular toda fonte escondida, com a mesma regra de visibilidade do site, sem pedido à fonte nem chamada ao modelo.
- **FR-002**: Uma fonte pulada MUST aparecer no stdout e MUST NOT mudar o código de saída nem abrir issue.
- **FR-003**: Esconder MUST NOT apagar cruzadas já salvas.
- **FR-004**: A linha `Falhou em` MUST trazer o detalhe da falha quando o adaptador o informa.
- **FR-005**: O detalhe MUST NOT conter corpo da resposta, dica, solução, token nem chave: o log e a issue são públicos.
- **FR-006**: Na Cruzadas Clube, o detalhe de um pedido que falhou MUST dizer qual foi: `lista`, `página` ou `script`.
- **FR-007**: A aba de uma fonte gerada em `/admin` MUST avisar que, escondida, ela não é gerada.

## Consequências aceitas

- A Casa não pode mais ser revista antes de aparecer ao público: é preciso ligá-la para a coleta gerar a primeira cruzada.
- Os dias em que a Casa ficar escondida nunca terão cruzada.
- Uma fonte escondida por mais tempo que a janela fica com um buraco no histórico. As fontes com busca por data o preenchem quando alguém abre o dia; a Cruzadas Clube, não.
