import type { GeneratedSettings } from '@cruzadinha/shared'
import { describe, expect, it } from 'vitest'
import type { EditionListing, FetchPuzzleResult } from '../types'
import { chatCompletion } from './fixtures'
import { createGeneratedSource, type GeneratedSourceOptions } from './generated'
import { loadWordList, type WordEntry } from './words/word-list'

const TODAY = '2026-11-17'
const clock = () => new Date('2026-11-17T15:00:00Z')

// Respostas pedidas no prompt: linhas `n. forma` depois de "Palavras:".
const answersIn = (prompt: string) =>
  prompt
    .split('\n')
    .map((line) => /^(\d+)\. (.+)$/.exec(line))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => ({ n: Number(m[1]), form: m[2]! }))

type Reply = { status: number; body: unknown } | ((prompt: string) => unknown)
type Answer = { n: number; form: string }
// Resposta do modelo com as opções que `optionsOf` der a cada palavra pedida.
const reply =
  (optionsOf: (answer: Answer, at: number) => { style?: string; clue: string }[]): Reply =>
  (prompt) =>
    chatCompletion(
      JSON.stringify({
        clues: answersIn(prompt).map((a, at) => ({ n: a.n, options: optionsOf(a, at) })),
      }),
    )
const fine = ({ n }: Answer) => [{ style: 'direta', clue: `Dica de exemplo ${n}` }]
const ok = reply(fine)
// A dica da primeira palavra pedida repete a resposta.
const echoFirst = reply((a, at) => (at === 0 ? [{ clue: `Isso é ${a.form}` }] : fine(a)))
const echoAll = reply((a) => [{ clue: `Isso é ${a.form}` }])
const garbage: Reply = () => chatCompletion('não sou json')
const down: Reply = { status: 503, body: {} }

let words: WordEntry[]

function setup(replies: Reply[], overrides: Partial<GeneratedSourceOptions> = {}) {
  const prompts: string[] = []
  let reserved = 0
  let settingsReads = 0
  const settings: GeneratedSettings = { gridSize: 11, difficulty: 'medium' }
  const fetch = (async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as { messages: { content: string }[] }
    const prompt = body.messages[1]!.content
    prompts.push(prompt)
    const reply = replies.shift() ?? echoAll
    if (typeof reply === 'function')
      return new Response(JSON.stringify(reply(prompt)), { status: 200 })
    return new Response(JSON.stringify(reply.body), { status: reply.status })
  }) as unknown as typeof globalThis.fetch
  const source = createGeneratedSource({
    id: 'casa',
    provider: { baseUrl: 'https://modelo.exemplo', model: 'm', apiKey: 'chave' },
    enabled: true,
    fetch,
    clock,
    readSettings: async () => {
      settingsReads++
      return settings
    },
    reserveCall: async () => ++reserved <= 6,
    recentAnswers: async () => [],
    loadWords: async () => (words ??= await loadWordList()),
    ...overrides,
  })
  return {
    source,
    prompts,
    settings,
    calls: () => prompts.length,
    reserved: () => reserved,
    settingsReads: () => settingsReads,
  }
}

async function run(source: ReturnType<typeof setup>['source']): Promise<FetchPuzzleResult> {
  const listings: EditionListing[] = []
  for await (const listing of source.listRecent!({ oldestDate: '2000-01-01' })) {
    listings.push(listing)
  }
  expect(listings).toHaveLength(1)
  const [listing] = listings
  if (!listing?.ok) throw new Error('listagem deveria ser de hoje')
  expect(listing.date).toBe(TODAY)
  return listing.loadPuzzle()
}

describe('createGeneratedSource (features 064, 065 e 068)', () => {
  it('não busca por data: só a coleta gera', async () => {
    const { source, calls } = setup([ok])
    expect(source.onDemand).toBe(false)
    expect(await source.fetchPuzzle('daily', TODAY)).toEqual({ ok: false, reason: 'unavailable' })
    expect(calls()).toBe(0)
  })

  it('dica recusada e depois aceita: 2 chamadas, grade densa no tamanho e dificuldade lidos', async () => {
    const env = setup([echoFirst, ok])
    env.settings.gridSize = 13
    env.settings.difficulty = 'hard'
    const result = await run(env.source)
    expect(env.calls()).toBe(2)
    if (!result.ok) throw new Error(`deveria gerar: ${result.reason}`)
    expect(result.puzzle.grid.width).toBe(13)
    expect(result.puzzle.attribution.title).toBe('Dificuldade: Difícil')
    expect(env.prompts[0]).toContain('Dificuldade: Difícil')
    expect(env.settingsReads()).toBe(1)
    // Densa: toda casa aberta fica em uma palavra horizontal e uma vertical (≥ 40 palavras).
    expect(result.puzzle.words.length).toBeGreaterThan(40)
    const blocks = result.puzzle.grid.cells.flat().filter((c) => c.kind === 'block').length
    expect(blocks / (13 * 13)).toBeLessThanOrEqual(0.25)
  })

  it('6 chamadas sem fechar: falha de formato', async () => {
    const env = setup(Array<Reply>(6).fill(echoFirst))
    expect(await run(env.source)).toEqual({
      ok: false,
      reason: 'unexpected-format',
      detail: 'dicas incompletas',
    })
    expect(env.calls()).toBe(6)
    expect(env.settingsReads()).toBe(1)
  })

  it('duas quedas seguidas encerram e deixam o resto das chamadas', async () => {
    const env = setup([down, down, ok])
    expect(await run(env.source)).toMatchObject({ ok: false, reason: 'source-down' })
    expect(env.calls()).toBe(2)
  })

  it('quedas alternadas com resposta não encerram', async () => {
    const env = setup([down, echoFirst, down, ok])
    expect(await run(env.source)).toMatchObject({ ok: true })
    expect(env.calls()).toBe(4)
  })

  it('outro instante do mesmo dia começa com outra grade', async () => {
    const first = setup([ok])
    const later = setup([ok], { clock: () => new Date('2026-11-17T16:00:00Z') })
    const again = setup([ok])
    for (const env of [first, later, again]) await run(env.source)
    expect(later.prompts[0]).not.toBe(first.prompts[0])
    expect(again.prompts[0]).toBe(first.prompts[0])
  })

  it('grade que não fecha não reserva chamada nem chama o modelo', async () => {
    let now = clock().getTime()
    const env = setup([ok], {
      // Lista pequena demais para uma grade 11 x 11; o relógio anda para o prazo vencer.
      loadWords: async () => (words ??= await loadWordList()).slice(0, 30),
      clock: () => new Date((now += 60_000)),
    })
    expect(await run(env.source)).toEqual({
      ok: false,
      reason: 'unexpected-format',
      detail: 'grade não preenchida',
    })
    expect(env.calls()).toBe(0)
    expect(env.reserved()).toBe(0)
  })

  it('limite do dia já esgotado: nenhuma chamada e pulo quieto', async () => {
    const env = setup([ok], { reserveCall: async () => false })
    expect(await run(env.source)).toEqual({
      ok: false,
      reason: 'unavailable',
      detail: 'limite do dia',
    })
    expect(env.calls()).toBe(0)
  })

  it('limite que acaba no meio: devolve a falha da última chamada', async () => {
    let left = 1
    const env = setup([echoFirst, ok], { reserveCall: async () => left-- > 0 })
    expect(await run(env.source)).toMatchObject({ ok: false, detail: 'dicas incompletas' })
    expect(env.calls()).toBe(1)
  })
})

describe('conserto da mesma grade (068)', () => {
  it('na 1ª recusa pede outra dica só para a mesma palavra', async () => {
    const env = setup([echoFirst, ok])
    const result = await run(env.source)
    const [refused] = answersIn(env.prompts[0]!)
    expect(answersIn(env.prompts[1]!)).toEqual([refused])
    expect(env.prompts[1]).toContain('Opções por palavra: 3')
    expect(env.prompts[1]).toContain('foram recusadas')
    expect(env.calls()).toBe(2)
    expect(env.reserved()).toBe(2)
    expect(result.ok).toBe(true)
  })

  it('na 2ª recusa troca a palavra e pede só as novas, guardando as outras dicas', async () => {
    const env = setup([echoFirst, echoAll, ok])
    const result = await run(env.source)
    const first = answersIn(env.prompts[0]!)
    const swapped = answersIn(env.prompts[2]!)
    expect(swapped.length).toBeGreaterThan(0)
    expect(swapped.length).toBeLessThanOrEqual(14)
    expect(swapped.map((a) => a.form)).not.toContain(first[0]!.form)
    expect(env.prompts[2]).not.toContain('foram recusadas')
    if (!result.ok) throw new Error('deveria gerar')
    expect(result.puzzle.words).toHaveLength(first.length)
  })

  it('conteúdo inválido gasta a chamada, sem contar como recusa, e repete o pedido', async () => {
    const env = setup([garbage, garbage, ok])
    expect(await run(env.source)).toMatchObject({ ok: true })
    expect(env.calls()).toBe(3)
    expect(env.prompts[2]).toBe(env.prompts[0])
  })
})

describe('duplo sentido (068)', () => {
  const double = (a: Answer) => ({ style: 'duplo', clue: `Brincadeira ${a.n}` })
  const played = (result: FetchPuzzleResult) => {
    if (!result.ok) throw new Error('deveria gerar')
    expect(JSON.stringify(result.puzzle)).not.toMatch(/"style"|duplo/)
    return result.puzzle.words.filter((w) => w.clue.startsWith('Brincadeira')).length
  }

  it('entra no máximo uma, mesmo com todas marcadas', async () => {
    expect(played(await run(setup([reply((a) => [double(a), ...fine(a)])]).source))).toBe(1)
  })

  it('a da 1ª chamada conta no conserto', async () => {
    const start = reply((a, at) =>
      at === 0 ? [double(a)] : at === 1 ? [{ clue: `Isso é ${a.form}` }] : fine(a),
    )
    const env = setup([start, reply((a) => [double(a), ...fine(a)])])
    expect(played(await run(env.source))).toBe(1)
    expect(env.calls()).toBe(2)
  })

  it('sem nenhuma, a cruzada sai do mesmo jeito', async () => {
    expect(played(await run(setup([ok]).source))).toBe(0)
  })
})

describe('log das chamadas (068)', () => {
  it('mostra contagens, motivos e trocas, sem palavras nem dicas', async () => {
    const lines: string[] = []
    const env = setup([down, echoFirst, echoAll, ok], { log: (line) => lines.push(line) })
    await run(env.source)
    expect(lines).toEqual([
      'chamada 1: HTTP 503',
      expect.stringMatching(/^chamada 2: \d+ de \d+ dicas \(recusas: resposta na dica 1\)$/),
      expect.stringMatching(
        /^chamada 3: \d+ de \d+ dicas \(recusas: resposta na dica 1\) → troca \(\d+ palavras\)$/,
      ),
      expect.stringMatching(/^chamada 4: (\d+) de \1 dicas → gravada$/),
    ])
    expect(lines.join()).not.toMatch(/Isso é|Dica de exemplo/)
  })
})

describe('respostas da lista (US2)', () => {
  it('em Fácil toda resposta é da faixa 1', async () => {
    const env = setup([ok])
    env.settings.difficulty = 'easy'
    const result = await run(env.source)
    if (!result.ok) throw new Error('deveria gerar')
    const band1 = new Map((await loadWordList()).map((w) => [w.plain, w.band]))
    for (const { form } of answersIn(env.prompts[0]!)) {
      const entry = (await loadWordList()).find((w) => w.form === form)
      expect(band1.get(entry!.plain)).toBe(1)
    }
  })

  it('tira só as respostas recentes de 5 letras ou mais', async () => {
    const list = await loadWordList()
    const six = list.filter((w) => w.plain.length === 6).slice(0, 15)
    const three = list.filter((w) => w.plain.length === 3).slice(0, 15)
    const env = setup([ok], {
      recentAnswers: async () => [...six, ...three].map((w) => w.plain),
    })
    const result = await run(env.source)
    if (!result.ok) throw new Error('deveria gerar')
    const forms = new Set(answersIn(env.prompts[0]!).map((a) => a.form))
    for (const w of six) expect(forms.has(w.form)).toBe(false)
    expect(three.some((w) => forms.has(w.form))).toBe(true)
  })

  it('nunca usa resposta bloqueada, mesmo que esteja na lista', async () => {
    const list = await loadWordList()
    const bloqueada: WordEntry = { plain: 'PORRA', form: 'porra', band: 1 }
    const env = setup([ok], { loadWords: async () => [bloqueada, ...list] })
    const result = await run(env.source)
    if (!result.ok) throw new Error('deveria gerar')
    expect(answersIn(env.prompts[0]!).map((a) => a.form)).not.toContain('porra')
  })
})

describe('createGeneratedSource para sem barulho', () => {
  it('402 na primeira chamada: 1 chamada e "sem créditos"', async () => {
    const env = setup([{ status: 402, body: {} }, ok])
    expect(await run(env.source)).toEqual({
      ok: false,
      reason: 'unavailable',
      detail: 'sem créditos',
    })
    expect(env.calls()).toBe(1)
  })

  it('sem chave: nenhuma chamada e "sem chave"', async () => {
    const env = setup([ok], {
      provider: { baseUrl: 'https://modelo.exemplo', model: 'm', apiKey: undefined },
    })
    expect(await run(env.source)).toEqual({ ok: false, reason: 'unavailable', detail: 'sem chave' })
    expect(env.calls()).toBe(0)
  })

  it('geração desligada: nenhuma chamada e "geração desligada"', async () => {
    const env = setup([ok], { enabled: false })
    expect(await run(env.source)).toEqual({
      ok: false,
      reason: 'unavailable',
      detail: 'geração desligada',
    })
    expect(env.calls()).toBe(0)
  })

  it.each([400, 401, 404])('%i: falha "refused" sem nova tentativa', async (status) => {
    const env = setup([{ status, body: {} }, ok])
    expect(await run(env.source)).toMatchObject({ ok: false, reason: 'refused' })
    expect(env.calls()).toBe(1)
  })
})
