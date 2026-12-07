import {
  GENERATION_DAILY_CALLS,
  type Difficulty,
  type GeneratedSettings,
  type GeneratedSourceId,
} from '@cruzadinha/shared'
import { systemClock, type Clock } from '../../platform/lib/clock'
import { todayInSaoPaulo } from '../../platform/lib/dates'
import type { EditionListing, FetchPuzzleResult, PuzzleSource } from '../types'
import { isBlockedAnswer } from './blocklist'
import { requestClues, type Provider } from './client'
import { buildIndex, generateGrid, swapWords, type FilledGrid } from './fill'
import { seededRandom, seedFrom, toPuzzle } from './layout'
import { plain } from './normalize'
import { buildCluePrompt } from './prompt'
import { cleanClues, describeRefusals, type Clue } from './schema'
import { loadWordList, type Band, type WordEntry } from './words/word-list'

// Features 064, 065 e 068: fonte cuja cruzada a coleta gera. O código preenche uma grade densa com a
// lista de palavras e o modelo de linguagem só escreve as dicas (research R9). Serve a qualquer
// fonte gerada; só muda o provedor. Nunca gera fora da coleta: sem busca por data.

export type GeneratedSourceOptions = {
  id: GeneratedSourceId
  provider: Provider
  /** Interruptor `GENERATION_ENABLED` (desligado fora de produção; a API passa sempre `false`). */
  enabled: boolean
  fetch?: typeof globalThis.fetch
  clock?: Clock
  /** Configuração do painel, lida uma vez por geração (FR-020). */
  readSettings: () => Promise<GeneratedSettings>
  /** Reserva uma chamada do dia antes de sair (limite por fonte e dia, entre execuções). */
  reserveCall: (date: string) => Promise<boolean>
  /** Respostas da mesma fonte nos últimos 30 dias; só as de 5 letras ou mais ficam de fora da grade. */
  recentAnswers: (today: string) => Promise<string[]>
  /** Uma linha de diagnóstico por chamada (contagens e motivos, nunca palavras nem dicas). */
  log?: (line: string) => void
  /** Lista de palavras; os testes passam uma inventada. */
  loadWords?: () => Promise<WordEntry[]>
}

const skip = (detail: string): FetchPuzzleResult => ({ ok: false, reason: 'unavailable', detail })

const MAX_BAND: Record<Difficulty, Band> = { easy: 1, medium: 2, hard: 3 }
const MIN_RECENT_LENGTH = 5
const MAX_SLOT = 7

/** Preenchimentos tentados antes de desistir; não gastam chamada. */
const FILL_ATTEMPTS = 3
/** Quedas seguidas que encerram a execução e deixam o resto das chamadas para a próxima do dia. */
const MAX_DOWNS = 2
/** Recusas da mesma palavra antes de trocá-la. */
const REFUSALS_TO_SWAP = 2

const invalid = (detail: string): FetchPuzzleResult => ({
  ok: false,
  reason: 'unexpected-format',
  detail,
})

export function createGeneratedSource(options: GeneratedSourceOptions): PuzzleSource {
  const fetch = options.fetch ?? globalThis.fetch
  const clock = options.clock ?? systemClock

  async function generate(today: string): Promise<FetchPuzzleResult> {
    if (!options.enabled) return skip('geração desligada')
    const { apiKey } = options.provider
    if (!apiKey) return skip('sem chave')

    const { gridSize: size, difficulty } = await options.readSettings()
    const recent = new Set(
      (await options.recentAnswers(today)).map(plain).filter((a) => a.length >= MIN_RECENT_LENGTH),
    )
    const words = (await (options.loadWords ?? loadWordList)()).filter(
      (w) => !recent.has(w.plain) && !isBlockedAnswer(w.plain),
    )
    // Com o instante, uma coleta depois de falha ou descarte no mesmo dia começa com outra grade.
    const random = seededRandom(seedFrom(`${today}:${clock().getTime()}`))
    let grid: FilledGrid | null = null
    for (let attempt = 0; attempt < FILL_ATTEMPTS && !grid; attempt++) {
      grid = generateGrid({
        size,
        words,
        maxBand: MAX_BAND[difficulty],
        random,
        clock,
        maxSlot: MAX_SLOT,
      })
    }
    if (!grid) return invalid('grade não preenchida')

    // Uma grade só, consertada até não faltar dica ou acabarem as chamadas (068, data-model.md).
    // Dicas e recusas são pelo número da palavra e somem quando a palavra é trocada.
    const clues = new Map<number, Clue>()
    const refusals = new Map<number, number>()
    const banned = new Set<string>()
    let downs = 0
    let failure = invalid('dicas incompletas')

    for (let call = 1; call <= GENERATION_DAILY_CALLS; call++) {
      if (!(await options.reserveCall(today))) return call === 1 ? skip('limite do dia') : failure
      const log = (text: string) => options.log?.(`chamada ${call}: ${text}`)
      const asked = grid.words
        .map((word, i) => ({ n: i + 1, form: word.form, plain: word.plain }))
        .filter((a) => !clues.has(a.n))
      const result = await requestClues({
        provider: { ...options.provider, apiKey },
        messages: buildCluePrompt({
          answers: asked,
          difficulty,
          repair: clues.size > 0 || refusals.size > 0,
          refused: asked.filter((a) => refusals.has(a.n)).map((a) => a.n),
        }),
        fetch,
      })
      if (!result.ok) {
        log(result.detail)
        if (result.kind === 'no-credits') return skip('sem créditos')
        if (result.kind === 'refused')
          return { ok: false, reason: 'refused', detail: result.detail }
        if (result.kind === 'down') {
          failure = { ok: false, reason: 'source-down', detail: result.detail }
          if (++downs === MAX_DOWNS) return failure
        } else {
          downs = 0
          failure = invalid(result.detail)
        }
        continue
      }
      downs = 0

      const cleaned = cleanClues(result.items, asked, {
        doubleUsed: [...clues.values()].some((c) => c.style === 'duplo'),
      })
      for (const [n, clue] of cleaned.clues) clues.set(n, clue)
      const refused = describeRefusals(cleaned.refusals)
      const summary = `${clues.size} de ${grid.words.length} dicas${refused && ` (recusas: ${refused})`}`

      if (cleaned.pending.length === 0) {
        const texts = grid.words.map((_, i) => clues.get(i + 1)!.clue)
        const built = toPuzzle(grid, texts, { source: options.id, date: today, difficulty })
        log(`${summary} → ${built ? 'gravada' : 'grade inválida'}`)
        return built ? { ok: true, ...built, dates: [] } : invalid('grade inválida')
      }

      failure = invalid('dicas incompletas')
      for (const n of cleaned.pending) refusals.set(n, (refusals.get(n) ?? 0) + 1)
      const stuck = cleaned.pending.filter((n) => refusals.get(n)! >= REFUSALS_TO_SWAP)
      if (stuck.length === 0 || call === GENERATION_DAILY_CALLS) {
        log(summary)
        continue
      }
      for (const n of stuck) banned.add(grid.words[n - 1]!.plain)
      const maxBand = Math.max(...grid.words.map((w) => w.band))
      const index = buildIndex(
        words.filter((w) => w.band <= maxBand),
        MAX_SLOT,
      )
      const failed = stuck.map((n) => n - 1)
      const swap = swapWords(grid, failed, index, { random, banned })
      grid = { ...grid, words: swap.words }
      for (const i of swap.changed) {
        clues.delete(i + 1)
        refusals.delete(i + 1)
      }
      log(`${summary} → troca (${swap.changed.length} palavras)`)
    }
    return failure
  }

  return {
    id: options.id,
    onDemand: false,
    // Só o dia corrente; dias passados nunca são gerados (FR-004).
    async *listRecent(): AsyncIterable<EditionListing> {
      const today = todayInSaoPaulo(clock)
      yield { ok: true, date: today, author: null, loadPuzzle: () => generate(today) }
    },
    async fetchPuzzle() {
      return { ok: false, reason: 'unavailable' }
    },
  }
}
