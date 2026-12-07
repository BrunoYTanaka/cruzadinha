// Verificação sob demanda de uma fonte gerada contra o modelo real (features 064 e 065). Faz um
// pedido real e gasta crédito: fora da suíte de testes, da CI e do bundle do servidor. Ignora
// GENERATION_ENABLED (é um pedido explícito) e não grava nada no banco. Não depende do
// preenchimento: sorteia respostas da lista de palavras e pede só as dicas.
import { difficultySchema, type Difficulty } from '@cruzadinha/shared'
import { mkdir, writeFile } from 'node:fs/promises'
import { loadDotEnvIfPresent } from '../../env-file'
import { systemClock } from '../../platform/lib/clock'
import { todayInSaoPaulo } from '../../platform/lib/dates'
import { requestClues } from './client'
import { seededRandom, seedFrom } from './layout'
import { buildCluePrompt } from './prompt'
import { cleanClues, describeRefusals } from './schema'
import { loadWordList, wordsFor } from './words/word-list'

const SAMPLES_DIR = new URL('../../../.source-samples/', import.meta.url)
const USAGE =
  'uso: npm run source:check:generated -w @cruzadinha/api -- [--count=20] [--difficulty=easy|medium|hard] [--save]'
const MAX_BAND = { easy: 1, medium: 2, hard: 3 } as const

async function main(): Promise<number> {
  loadDotEnvIfPresent()
  const args = process.argv.slice(2)
  const save = args.includes('--save')
  const countArg = args.find((arg) => arg.startsWith('--count='))
  const difficultyArg = args.find((arg) => arg.startsWith('--difficulty='))
  const count = countArg === undefined ? 20 : Number(countArg.slice('--count='.length))
  const difficulty = difficultySchema.safeParse(
    difficultyArg === undefined ? 'medium' : difficultyArg.slice('--difficulty='.length),
  )
  if (!Number.isInteger(count) || count < 1 || count > 100 || !difficulty.success) {
    console.error(USAGE)
    return 2
  }

  // Só a chave e o modelo: o script não usa o banco, então não exige DATABASE_URL.
  const apiKey = process.env.DEEPSEEK_API_KEY?.trim()
  const model = process.env.DEEPSEEK_MODEL?.trim() || 'deepseek-flash'
  if (!apiKey) {
    console.error('DEEPSEEK_API_KEY não definida.')
    return 2
  }

  let raw = ''
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const response = await globalThis.fetch(input, init)
    if (save) raw = await response.clone().text()
    return response
  }
  const date = todayInSaoPaulo(systemClock)
  const level: Difficulty = difficulty.data
  const random = seededRandom(seedFrom(date))
  const pool = wordsFor(await loadWordList(), { maxBand: MAX_BAND[level] })
  const picked = Array.from({ length: count }, () => pool[Math.floor(random() * pool.length)]!)
  const answers = picked.map((word, i) => ({ n: i + 1, form: word.form, plain: word.plain }))
  const provider = { baseUrl: 'https://api.deepseek.com', model, apiKey }

  // Um pedido, com o tempo da resposta: o limite do cliente é de 180 s (068, research R3).
  async function ask(asked: typeof answers, repair: boolean, file: string) {
    raw = ''
    const started = Date.now()
    const refused = repair ? asked.map((a) => a.n) : []
    const result = await requestClues({
      provider,
      messages: buildCluePrompt({ answers: asked, difficulty: level, repair, refused }),
      fetch,
    })
    const seconds = ((Date.now() - started) / 1000).toFixed(1)
    if (save && raw !== '') {
      await mkdir(SAMPLES_DIR, { recursive: true })
      await writeFile(new URL(file, SAMPLES_DIR), raw)
      console.log(`resposta salva em ${new URL(file, SAMPLES_DIR).pathname}`)
    }
    console.log(
      `${asked.length} respostas em ${seconds}s${result.ok ? '' : `: ${result.kind} (${result.detail})`}`,
    )
    return result
  }

  const first = await ask(answers, false, `generated-${date}-${level}.json`)
  if (!first.ok) return 1
  if (save) {
    await writeFile(
      new URL(`generated-${date}-${level}-answers.json`, SAMPLES_DIR),
      JSON.stringify(answers, null, 2),
    )
  }
  const { clues, pending, refusals } = cleanClues(first.items, answers)
  console.log(
    `${clues.size} de ${count} dicas (recusas: ${describeRefusals(refusals) || 'nenhuma'})`,
  )
  if (pending.length > 0) {
    // Mesmo conserto da coleta: pede de novo só as que ficaram sem dica.
    const subset = answers.filter((a) => pending.includes(a.n))
    const again = await ask(subset, true, `generated-${date}-${level}-repair.json`)
    if (!again.ok) return 1
    const doubleUsed = [...clues.values()].some((c) => c.style === 'duplo')
    const fixed = cleanClues(again.items, subset, { doubleUsed })
    for (const [n, clue] of fixed.clues) clues.set(n, clue)
    console.log(
      `conserto: ${fixed.clues.size} de ${subset.length} (recusas: ${describeRefusals(fixed.refusals) || 'nenhuma'})`,
    )
  }
  for (const a of answers) {
    const clue = clues.get(a.n)
    console.log(`${a.n}. ${a.form}: ${clue ? `${clue.clue} [${clue.style}]` : '(sem dica)'}`)
  }
  return clues.size === count ? 0 : 1
}

process.exitCode = await main()
