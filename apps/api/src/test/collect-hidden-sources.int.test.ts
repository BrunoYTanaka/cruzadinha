import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createPuzzlesService } from '../modules/puzzles/puzzles.service'
import { puzzles } from '../platform/db/schema'
import { todayInSaoPaulo } from '../platform/lib/dates'
import { defaultRateLimits } from '../platform/rate-limit/limits'
import { createRateLimitRepository } from '../platform/rate-limit/rate-limit.repository'
import { createRateLimiter } from '../platform/rate-limit/rate-limit.service'
import { openTestDatabase, testClock, truncateAll } from './database'
import { fakeSource, okResult } from './fake-source'

const handle = openTestDatabase()
const { db } = handle

beforeEach(() => truncateAll(db))
afterAll(() => handle.close())

describe('coleta com fonte escondida (feature 069)', () => {
  it('pula a fonte escondida e coleta a visível', async () => {
    const clock = testClock()
    const today = todayInSaoPaulo(clock.now)
    const hidden = fakeSource(new Map([[today, okResult(today)]]))
    const visible = fakeSource(new Map([[today, okResult(today, 'cruzadaonline')]]), {
      id: 'cruzadaonline',
    })
    const service = createPuzzlesService({
      db,
      clock: clock.now,
      sources: [hidden, visible],
      sourceVisibility: { isVisible: async (id) => id !== 'oglobo' },
      rateLimiter: createRateLimiter(createRateLimitRepository(db)),
      limits: defaultRateLimits,
      historyDays: 0,
      sleep: async () => {},
    })

    const run = await service.collect()

    expect(run.hidden).toEqual(['oglobo'])
    expect(hidden.calls).toEqual([])
    expect(run.sources.map((s) => [s.source, s.report.saved])).toEqual([['cruzadaonline', [today]]])
    expect(await db.select().from(puzzles)).toHaveLength(1)
  })
})
