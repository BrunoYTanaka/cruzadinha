import { describe, expect, it } from 'vitest'
import { buildIndex, generateGrid, refillRegion, swapWords } from './fill'
import { seededRandom } from './layout'
import { loadWordList } from './words/word-list'

describe('generateGrid com a lista real', () => {
  it('fecha uma grade 9 x 9 só com o orçamento de nós, sem relógio real', async () => {
    const grid = generateGrid({
      size: 9,
      words: await loadWordList(),
      maxBand: 3,
      random: seededRandom(2026),
      clock: () => new Date(0),
      maxTemplates: 200,
    })
    expect(grid).not.toBeNull()
    expect(new Set(grid!.words.map((w) => w.plain)).size).toBe(grid!.words.length)
  })

  it('reparo local troca a palavra recusada e mantém o resto da grade', async () => {
    const words = await loadWordList()
    const grid = generateGrid({
      size: 11,
      words,
      maxBand: 3,
      random: seededRandom(7),
      clock: () => new Date(0),
      maxTemplates: 200,
    })!
    const swapped = refillRegion(grid, [0], buildIndex(words, 7), { random: seededRandom(1) })
    expect(swapped).not.toBeNull()
    expect(swapped!.map((w) => w.plain)).not.toContain(grid.words[0]!.plain)
    const changed = swapped!.filter((w, i) => w.plain !== grid.words[i]!.plain).length
    expect(changed).toBeLessThan(grid.words.length / 2)
    expect(new Set(swapped!.map((w) => w.plain)).size).toBe(swapped!.length)
    // Cruzamentos coerentes.
    const letters = new Map<string, string>()
    grid.slots.forEach((slot, i) => {
      slot.cells.forEach(([r, c], pos) => {
        const letter = swapped![i]!.plain[pos]!
        expect(letters.get(`${r},${c}`) ?? letter).toBe(letter)
        letters.set(`${r},${c}`, letter)
      })
    })
  })

  it('troca uma palavra por vez, até o teto, sem trazer de volta as recusadas (068)', async () => {
    const words = await loadWordList()
    const grid = generateGrid({
      size: 11,
      words,
      maxBand: 3,
      random: seededRandom(7),
      clock: () => new Date(0),
      maxTemplates: 200,
    })!
    const index = buildIndex(words, 7)
    const failed = [0, 10, 20, 30]
    const swap = (maxSwapped?: number) =>
      swapWords(grid, failed, index, { random: seededRandom(1), maxSwapped })

    const { words: after, changed } = swap()
    expect(changed.length).toBeGreaterThan(0)
    expect(changed.length).toBeLessThanOrEqual(14)
    expect(changed).toEqual(after.flatMap((w, i) => (w.plain === grid.words[i]!.plain ? [] : [i])))
    const refused = new Set(failed.map((i) => grid.words[i]!.plain))
    for (const i of changed) expect(refused.has(after[i]!.plain)).toBe(false)
    const letters = new Map<string, string>()
    grid.slots.forEach((slot, i) => {
      slot.cells.forEach(([r, c], pos) => {
        const letter = after[i]!.plain[pos]!
        expect(letters.get(`${r},${c}`) ?? letter).toBe(letter)
        letters.set(`${r},${c}`, letter)
      })
    })

    expect(swap(0)).toEqual({ words: grid.words, changed: [] })
  })
})
