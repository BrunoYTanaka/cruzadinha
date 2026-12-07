import { z } from 'zod'
import { isBlocked } from './blocklist'
import { plainWords } from './normalize'

// Features 064 e 065: a resposta do modelo é dado externo; entra como `unknown` e só sai daqui validada.

// `POST /chat/completions`: só o que é usado; o resto da resposta é ignorado (tolerante).
export const chatCompletionSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({ content: z.string().nullable() }),
        finish_reason: z.string().nullable(),
      }),
    )
    .min(1),
})

// O JSON que o pedido manda o modelo devolver (068, contracts/clue-request.md). Cada item é validado
// em `cleanClues`, para um item ruim não derrubar os bons.
export const clueOutputSchema = z.object({ clues: z.array(z.unknown()).max(200) })
const itemSchema = z.object({ n: z.number(), options: z.array(z.unknown()) })
const optionSchema = z.object({
  clue: z.string(),
  style: z.enum(['direta', 'humor', 'duplo']).catch('direta'),
})

const MIN_CLUE = 3
const MAX_CLUE = 120

export type Clue = z.infer<typeof optionSchema>
export type Refusal =
  'sem dica' | 'tamanho' | 'marcação' | 'resposta na dica' | 'termo bloqueado' | 'duplo a mais'

export type CleanClues = {
  /** Dica aprovada de cada número. */
  clues: Map<number, Clue>
  /** Números sem dica aprovada, na ordem das respostas. */
  pending: number[]
  /** Quantas opções cada regra recusou; nunca leva o texto da dica nem da resposta. */
  refusals: Map<Refusal, number>
}

function refusalOf(clue: string, answer: string): Refusal | null {
  if (clue.length < MIN_CLUE || clue.length > MAX_CLUE) return 'tamanho'
  if (/[<>]|https?:|www\./i.test(clue)) return 'marcação'
  // Palavra que começa pela resposta pega "cantar" para CANTA; com 3 letras recusaria "para" por
  // PAR, então só a palavra idêntica conta.
  const holdsAnswer = plainWords(clue).some((word) =>
    answer.length <= 3 ? word === answer : word.startsWith(answer),
  )
  if (holdsAnswer) return 'resposta na dica'
  return isBlocked(clue) ? 'termo bloqueado' : null
}

/**
 * Primeira opção válida de cada resposta pedida, com no máximo uma de duplo sentido por cruzada
 * (`doubleUsed`: a cruzada já tem a dela). Item desconhecido ou repetido é ignorado.
 */
export function cleanClues(
  items: readonly unknown[],
  answers: readonly { n: number; plain: string }[],
  { doubleUsed = false } = {},
): CleanClues {
  const options = new Map<number, unknown[]>()
  for (const raw of items) {
    const item = itemSchema.safeParse(raw)
    if (item.success && !options.has(item.data.n)) options.set(item.data.n, item.data.options)
  }
  const clues = new Map<number, Clue>()
  const refusals = new Map<Refusal, number>()
  const refuse = (reason: Refusal) => refusals.set(reason, (refusals.get(reason) ?? 0) + 1)
  for (const answer of answers) {
    const found = options.get(answer.n) ?? []
    if (found.length === 0) refuse('sem dica')
    for (const raw of found) {
      const option = optionSchema.safeParse(raw)
      if (!option.success) {
        refuse('sem dica')
        continue
      }
      const { style } = option.data
      const clue = option.data.clue.trim().replace(/\s+/g, ' ')
      const reason =
        refusalOf(clue, answer.plain) ?? (style === 'duplo' && doubleUsed ? 'duplo a mais' : null)
      if (reason) {
        refuse(reason)
        continue
      }
      clues.set(answer.n, { clue, style })
      doubleUsed ||= style === 'duplo'
      break
    }
  }
  return { clues, pending: answers.filter((a) => !clues.has(a.n)).map((a) => a.n), refusals }
}

/** `resposta na dica 5, tamanho 1`, para o log. */
export const describeRefusals = (refusals: CleanClues['refusals']): string =>
  [...refusals].map(([reason, count]) => `${reason} ${count}`).join(', ')
