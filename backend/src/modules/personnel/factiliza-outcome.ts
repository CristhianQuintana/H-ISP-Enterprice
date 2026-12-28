export type FactilizaOutcome = 'ok' | 'timeout' | 'not_found' | 'unavailable' | 'limited' | 'unauthorized';

export function classifyFactilizaResponse(status: number, success: boolean, message: string): FactilizaOutcome {
  if (status === 401 || status === 403) {
    return 'unauthorized';
  }
  if (status === 429) {
    return 'limited';
  }
  if (status === 404) {
    return 'not_found';
  }
  if (status === 408 || status === 504 || /tiempo acabado|tiempo de espera|timeout/i.test(message)) {
    return 'timeout';
  }
  if (status >= 500) {
    return 'unavailable';
  }
  if (!success) {
    return 'not_found';
  }
  return 'ok';
}
