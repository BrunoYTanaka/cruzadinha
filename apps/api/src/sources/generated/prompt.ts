import type { Difficulty } from '@cruzadinha/shared'

// Features 065 e 068: o pedido ao modelo (068, contracts/clue-request.md). A grade e as respostas já vêm
// prontas do código; o modelo só escreve uma dica por resposta numerada.

export type ChatMessage = { role: 'system' | 'user'; content: string }

// Exemplos próprios, nunca copiados de outra fonte de cruzadas (068, FR-012).
const SYSTEM = `Você escreve dicas para palavras cruzadas em português do Brasil.
O tom é Brasil do dia a dia: leve e simpático, como conversa de vizinho.
Regras:
- Escreva as dicas de cada palavra da lista, pelo número dela. Não troque, corrija nem pule palavras.
- A palavra pode ser forma flexionada (plural, feminino, verbo conjugado): a dica deve levar a essa forma exata.
- Cada dica é curta (até 120 caracteres), em texto puro, e não contém a palavra nem parte dela.
- A dica não pode conter a palavra nem outra forma dela (conjugada, infinitivo, plural, feminino): descreva o sentido com outras palavras.
- A dica pode ser uma frase com a lacuna ___ no lugar da palavra, se o resto da frase levar a ela. É a melhor saída para verbo conjugado.
- A dica precisa estar certa e ter resposta clara: a graça nunca vale mais que o sentido.
- Não use fatos que precisem de conferência: datas, recordes, obras, pessoas.
- Não use estereótipo nem piada batida, como as de sogra.
- Palavra ligada a sofrimento, crime, doença ou injustiça (como escravidão) nunca tem graça: dica sempre "direta", séria e respeitosa.
- Varie o começo das dicas: evite repetir "O que a gente faz", "Como fica", "Aquele que" e "tipo".
- Evite política partidária, religião, violência, sexo, tragédias, doenças graves e linguagem ofensiva.
Estilos ("style"):
- "direta": sem piada, mas nunca definição de dicionário. Mostra a palavra numa cena do cotidiano e dá para resolver de primeira. Ruim e boa:
  corda: "Fio grosso usado para amarrar" é ruim; "Duas crianças batem e a outra pula" é boa.
  atenção: "Capacidade de focar" é ruim; "A professora pede quando a turma conversa" é boa.
  vinham: "Estavam a caminho" é ruim; "'Eles já ___ embora quando a chuva caiu'" é boa.
  soltura: "Ação de soltar" é proibida, porque soltar é da mesma família da palavra.
- "humor": faz sorrir com uma situação comum do dia a dia.
- "duplo": brinca com dois sentidos da palavra.
Responda só com JSON neste formato, com as opções de cada palavra em "options", a melhor primeiro (no exemplo, 1 é gato, 2 é lua, 3 é tragam e 4 é rede):
{"clues":[{"n":1,"options":[{"style":"humor","clue":"Dono da casa em que você paga o aluguel"},{"style":"direta","clue":"Bicho que mia"}]},{"n":2,"options":[{"style":"humor","clue":"Culpada pelo corte de cabelo que deu errado"},{"style":"direta","clue":"Brilha no céu à noite"}]},{"n":3,"options":[{"style":"direta","clue":"'___ gelo!', súplica no churrasco"},{"style":"direta","clue":"Venham com algo nas mãos"}]},{"n":4,"options":[{"style":"duplo","clue":"Pega peixe, gol e preguiçoso"},{"style":"direta","clue":"Boa para um cochilo na varanda"}]}]}`

export const DIFFICULTY_TEXT: Record<Difficulty, string> = {
  easy: 'Fácil — palavras comuns do dia a dia, dicas diretas e curtas.',
  medium: 'Médio — vocabulário geral, dicas claras.',
  hard: 'Difícil — vocabulário menos comum, dicas menos óbvias.',
}

const FIRST_OPTIONS = 2
const REPAIR_OPTIONS = 3

// O código escolhe quais palavras têm humor, 3 em cada 10 e espalhadas: deixado livre, o modelo fez
// piada em todas, até nas de tema sério (068, research R4).
const humorNumbers = (answers: readonly ClueAnswer[]) =>
  answers
    .filter((_, i) => Math.floor(((i + 1) * 3) / 10) > Math.floor((i * 3) / 10))
    .map((a) => a.n)

export type ClueAnswer = { n: number; form: string }

export function buildCluePrompt(options: {
  answers: readonly ClueAnswer[]
  difficulty: Difficulty
  /** Conserto: poucas palavras, mais opções e nenhuma de duplo sentido. */
  repair?: boolean
  /** Números cujas dicas anteriores foram recusadas. */
  refused?: readonly number[]
}): ChatMessage[] {
  const { answers, refused = [] } = options
  const lines = [
    `Dificuldade: ${DIFFICULTY_TEXT[options.difficulty]}`,
    `Opções por palavra: ${options.repair ? REPAIR_OPTIONS : FIRST_OPTIONS}, bem diferentes entre si.`,
    options.repair
      ? 'Estilo: só "direta".'
      : `Estilos: "humor" na primeira opção só destes números: ${humorNumbers(answers).join(', ') || 'nenhum'}. "duplo" na primeira opção de exatamente um outro número, obrigatório: escolha o que render melhor. Todas as outras opções são "direta".`,
    ...(refused.length > 0
      ? [
          `Atenção: as dicas anteriores destes números foram recusadas, quase sempre por conterem a própria palavra ou outra forma dela: ${refused.join(', ')}. Use a lacuna ___ em pelo menos uma opção.`,
        ]
      : []),
    'Palavras:',
    ...answers.map((a) => `${a.n}. ${a.form}`),
  ]
  return [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: lines.join('\n') },
  ]
}
