// Detalhe curto de um pedido que falhou (feature 069). Vai ao log e à issue, que são públicos: só o
// status e o código do erro, nunca o corpo nem a mensagem.

export function describeStatus(response: Response): string {
  const challenged = response.headers.get('cf-mitigated') === 'challenge'
  return `HTTP ${response.status}${challenged ? ', desafio da Cloudflare' : ''}`
}

export function describeFetchError(error: unknown): string {
  if (!(error instanceof Error)) return 'falha de rede'
  if (error.name === 'TimeoutError') return 'tempo esgotado'
  // O `fetch` do Node guarda o erro de rede (ECONNRESET, ENOTFOUND...) em `cause`.
  const { cause } = error
  return cause instanceof Error && 'code' in cause && typeof cause.code === 'string'
    ? `falha de rede, ${cause.code}`
    : 'falha de rede'
}
