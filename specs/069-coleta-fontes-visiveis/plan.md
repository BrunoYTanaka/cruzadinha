# Implementation Plan: Coleta só das fontes visíveis e falhas com motivo

**Branch**: `feat/069-coleta-fontes-visiveis` | **Date**: 2026-12-08 | **Spec**: [spec.md](./spec.md)

## Summary

`createPuzzlesService().collect()` consulta o `sourceVisibility` que já existe (060), e a CLI passa a injetar `createSourcesService`. As fontes puladas saem em `CollectRun.hidden`. `CollectReport.failed` ganha `detail`, que a CLI imprime entre parênteses. `sources/common/http-detail.ts` descreve status HTTP e erro de rede para os adaptadores.

Sem mudança de banco, de rota nem de `collect.yml`: a issue já copia a linha `Falhou em`.

## Constitution Check

| Princípio | Situação |
|-----------|----------|
| III. Camadas no back | A visibilidade é injetada no serviço. OK |
| IV. Adaptadores externos | Código comum em `sources/common/`; nenhum adaptador importa outro. OK |
| VI. Segurança e privacidade | O detalhe só leva status, código de erro e posição na grade. OK |
| VII. Testes sem internet | `fetch` e fontes falsas. OK |
| VIII. Conteúdo de terceiros | Nenhuma tentativa de contornar o desafio da fonte. OK |
| IX. Schema por migração | Sem mudança de schema. OK |
