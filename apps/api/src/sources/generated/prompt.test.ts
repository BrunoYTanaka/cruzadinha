import { describe, expect, it } from 'vitest'
import { buildCluePrompt } from './prompt'

const answers = [
  { n: 1, form: 'água' },
  { n: 2, form: 'sol' },
]

describe('buildCluePrompt', () => {
  it('manda as regras fixas e as palavras numeradas', () => {
    const [system, user] = buildCluePrompt({ answers, difficulty: 'medium' })
    expect(system?.role).toBe('system')
    expect(system?.content).toContain('Responda só com JSON')
    expect(system?.content).toContain('Evite política partidária')
    expect(system?.content).toContain('nem outra forma dela')
    expect(user).toEqual({
      role: 'user',
      content: [
        'Dificuldade: Médio — vocabulário geral, dicas claras.',
        'Opções por palavra: 2, bem diferentes entre si.',
        'Estilos: "humor" na primeira opção só destes números: nenhum. "duplo" na primeira opção de exatamente um outro número, obrigatório: escolha o que render melhor. Todas as outras opções são "direta".',
        'Palavras:',
        '1. água',
        '2. sol',
      ].join('\n'),
    })
  })

  it('muda o texto pela dificuldade e não leva data nem respostas recentes', () => {
    const user = buildCluePrompt({ answers, difficulty: 'hard' })[1]!
    expect(user.content).toContain('Dificuldade: Difícil')
    expect(user.content).not.toMatch(/Data|Não use/)
    expect(buildCluePrompt({ answers, difficulty: 'easy' })[1]!.content).toContain(
      'Fácil — palavras comuns do dia a dia',
    )
  })

  it('40 palavras pedem 12 de humor e uma única de duplo sentido (068, FR-008)', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ n: i + 1, form: 'sol' }))
    const user = buildCluePrompt({ answers: many, difficulty: 'easy' })[1]!
    const humor = /só destes números: ([\d, ]+)\./.exec(user.content)![1]!.split(', ')
    expect(humor).toHaveLength(12)
    expect(humor.slice(0, 3)).toEqual(['4', '7', '10'])
    expect(user.content).toContain('"duplo" na primeira opção de exatamente um outro número')
  })

  it('descreve o tom, a lacuna, os exemplos e as proibições (068)', () => {
    const system = buildCluePrompt({ answers, difficulty: 'easy' })[0]!.content
    for (const text of [
      'Brasil do dia a dia',
      'nunca tem graça',
      'lacuna ___',
      'Dono da casa em que você paga o aluguel',
      'Culpada pelo corte de cabelo que deu errado',
      "'___ gelo!', súplica no churrasco",
      'Pega peixe, gol e preguiçoso',
      'fatos que precisem de conferência',
      'estereótipo nem piada batida',
    ]) {
      expect(system).toContain(text)
    }
  })

  it('no conserto pede 3 opções, sem duplo sentido, e avisa quais foram recusadas', () => {
    const user = buildCluePrompt({ answers, difficulty: 'easy', repair: true, refused: [2] })[1]!
    expect(user.content).toContain('Opções por palavra: 3')
    expect(user.content).not.toContain('duplo')
    expect(user.content).toMatch(/recusadas, .*: 2\./)
    expect(
      buildCluePrompt({ answers, difficulty: 'easy', repair: true })[1]!.content,
    ).not.toContain('recusadas')
  })
})
