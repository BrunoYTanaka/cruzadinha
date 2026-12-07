import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { requestClues } from './client'
import { chatCompletionSchema, cleanClues } from './schema'

// Constituição IV (068, research R8): resposta real do DeepSeek ao pedido de dicas, salva com
// `source:check:generated --save` e reduzida (20 respostas, sem `id`, `usage` e `system_fingerprint`). As
// respostas pedidas estão em `deepseek-request-answers.json`. Se o formato do provedor mudar,
// este teste é o primeiro a quebrar.
const read = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')
const body = read('deepseek-response.json')
const answers = JSON.parse(read('deepseek-request-answers.json')) as {
  n: number
  form: string
  plain: string
}[]
const provider = { baseUrl: 'https://api.deepseek.com', model: 'deepseek-flash', apiKey: 'teste' }
const fetch = (async () =>
  new Response(body, { status: 200 })) as unknown as typeof globalThis.fetch

describe('contrato DeepSeek (resposta real de dicas)', () => {
  it('o envelope real passa por chatCompletionSchema', () => {
    const parsed = chatCompletionSchema.parse(JSON.parse(body))
    expect(parsed.choices[0]?.finish_reason).toBe('stop')
  })

  it('requestClues lê um item por resposta pedida', async () => {
    const result = await requestClues({
      provider,
      messages: [{ role: 'user', content: 'pedido' }],
      fetch,
    })
    if (!result.ok) throw new Error(`resposta recusada: ${result.kind}`)
    expect(result.items).toHaveLength(answers.length)
  })

  it('cleanClues aprova uma dica por resposta, com 2 opções e estilos conhecidos', async () => {
    const result = await requestClues({
      provider,
      messages: [{ role: 'user', content: 'pedido' }],
      fetch,
    })
    if (!result.ok) throw new Error('resposta recusada')
    for (const item of result.items) {
      const style = expect.stringMatching(/^(direta|humor|duplo)$/)
      const option = { style, clue: expect.any(String) }
      expect(item).toEqual({ n: expect.any(Number), options: [option, option] })
    }
    const { clues, pending } = cleanClues(result.items, answers)
    expect(pending).toEqual([])
    expect([...clues.values()].filter((c) => c.style === 'duplo').length).toBeLessThanOrEqual(1)
  })
})
