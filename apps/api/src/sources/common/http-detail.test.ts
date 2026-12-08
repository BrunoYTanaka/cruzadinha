import { describe, expect, it } from 'vitest'
import { describeFetchError, describeStatus } from './http-detail'

describe('describeStatus', () => {
  it('diz o status e aponta o desafio da Cloudflare', () => {
    expect(describeStatus(new Response('corpo', { status: 403 }))).toBe('HTTP 403')
    const challenge = new Response('', { status: 403, headers: { 'cf-mitigated': 'challenge' } })
    expect(describeStatus(challenge)).toBe('HTTP 403, desafio da Cloudflare')
  })
})

describe('describeFetchError', () => {
  it.each([
    [new DOMException('x', 'TimeoutError'), 'tempo esgotado'],
    [
      new TypeError('fetch failed', {
        cause: Object.assign(new Error('segredo'), { code: 'ECONNRESET' }),
      }),
      'falha de rede, ECONNRESET',
    ],
    [new TypeError('fetch failed'), 'falha de rede'],
    ['x', 'falha de rede'],
  ])('%s', (error, expected) => {
    expect(describeFetchError(error)).toBe(expected)
  })
})
