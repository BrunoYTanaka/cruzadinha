import { describe, expect, it } from 'vitest'
import { chatCompletion } from './fixtures'
import { chatCompletionSchema, cleanClues, clueOutputSchema, describeRefusals } from './schema'

const answers = [
  { n: 1, plain: 'AGUA' },
  { n: 2, plain: 'SOL' },
]
const direct = (n: number, ...clues: unknown[]) => ({
  n,
  options: clues.map((clue) => ({ style: 'direta', clue })),
})
const sun = direct(2, 'Estrela do nosso sistema')
const good = [sun, direct(1, '  Líquido   da vida ')]

describe('chatCompletionSchema', () => {
  it('lê conteúdo e motivo de fim e ignora o resto', () => {
    const parsed = chatCompletionSchema.parse(chatCompletion('{}'))
    expect(parsed.choices[0]).toEqual({ message: { content: '{}' }, finish_reason: 'stop' })
  })
})

describe('clueOutputSchema', () => {
  it('ignora chaves extras e exige a lista', () => {
    expect(clueOutputSchema.safeParse({ clues: good, extra: 1 }).success).toBe(true)
    expect(clueOutputSchema.safeParse({ words: [] }).success).toBe(false)
  })
})

describe('cleanClues', () => {
  const texts = (result: ReturnType<typeof cleanClues>) =>
    Object.fromEntries([...result.clues].map(([n, c]) => [n, c.clue]))

  it('aprova uma dica por resposta, normalizada', () => {
    const result = cleanClues(good, answers)
    expect(texts(result)).toEqual({ 1: 'Líquido da vida', 2: 'Estrela do nosso sistema' })
    expect(result.pending).toEqual([])
    expect(result.refusals.size).toBe(0)
  })

  it('usa a primeira opção válida', () => {
    const result = cleanClues(
      [sun, direct(1, 'Água boa', 'Mata a sede', 'Cai da torneira')],
      answers,
    )
    expect(texts(result)[1]).toBe('Mata a sede')
    expect(describeRefusals(result.refusals)).toBe('resposta na dica 1')
  })

  it('ignora item desconhecido, repetido ou malformado sem perder as dicas boas', () => {
    const items = [
      ...good,
      direct(3, 'Outra dica'),
      direct(1, 'Repetida'),
      'lixo',
      null,
      { n: '1' },
    ]
    const result = cleanClues(items, answers)
    expect(texts(result)).toEqual({ 1: 'Líquido da vida', 2: 'Estrela do nosso sistema' })
  })

  it.each([
    ['número ausente', []],
    ['sem opções', [{ n: 1, options: [] }]],
    ['opções de outro tipo', [{ n: 1, options: 'x' }]],
    ['dica de outro tipo', [direct(1, 3)]],
  ])('%s: pendente por falta de dica', (_, items) => {
    const result = cleanClues([sun, ...items], answers)
    expect(result.pending).toEqual([1])
    expect(describeRefusals(result.refusals)).toBe('sem dica 1')
  })

  it.each([
    ['curta demais', 'ab', 'tamanho'],
    ['longa demais', 'a'.repeat(121), 'tamanho'],
    ['com marcação', '<b>Líquido</b>', 'marcação'],
    ['com link', 'Veja https://exemplo.com', 'marcação'],
    ['com a resposta', 'Agua fresca', 'resposta na dica'],
    ['com palavra que começa pela resposta', 'Águas do rio', 'resposta na dica'],
    ['com termo bloqueado', 'Coisa de merda', 'termo bloqueado'],
  ])('recusa dica %s e conta o motivo', (_, clue, reason) => {
    const result = cleanClues([direct(1, clue), sun], answers)
    expect(result.pending).toEqual([1])
    expect(describeRefusals(result.refusals)).toBe(`${reason} 1`)
  })

  // Issue #187 e 068 (FR-006): resposta de 3 letras aparece dentro de muita palavra comum.
  it.each([
    ['PAR', 'Dupla para dançar', true],
    ['PAR', 'Um par de sapatos', false],
    ['CHA', 'Um chá da tarde', false],
    ['SOL', 'Astro que nos consola', true],
    ['CANTA', 'Vai cantar no chuveiro', false],
    ['TRAGAM', "'___ gelo!', súplica no churrasco", true],
  ])('%s com "%s": aceita = %s', (plain, clue, accepted) => {
    expect(cleanClues([direct(1, clue)], [{ n: 1, plain }]).clues.has(1)).toBe(accepted)
  })

  describe('duplo sentido (068, FR-009)', () => {
    const double = (n: number, next?: string) => ({
      n,
      options: [
        { style: 'duplo', clue: `Brincadeira ${n}` },
        ...(next ? [{ style: 'humor', clue: next }] : []),
      ],
    })

    it('só a primeira entra; a outra resposta usa a próxima opção', () => {
      const result = cleanClues([double(1), double(2, 'Seca a roupa')], answers)
      expect([...result.clues.values()].map((c) => c.style)).toEqual(['duplo', 'humor'])
    })

    it('sem outra opção, a resposta fica pendente', () => {
      const result = cleanClues([double(1), sun], answers, { doubleUsed: true })
      expect(result.pending).toEqual([1])
      expect(describeRefusals(result.refusals)).toBe('duplo a mais 1')
    })

    it('estilo desconhecido ou ausente conta como direta', () => {
      const items = [
        { n: 1, options: [{ clue: 'Mata a sede' }] },
        { n: 2, options: [{ style: 'x', clue: 'Seca a roupa' }] },
      ]
      const result = cleanClues(items, answers, { doubleUsed: true })
      expect([...result.clues.values()].map((c) => c.style)).toEqual(['direta', 'direta'])
    })
  })
})
