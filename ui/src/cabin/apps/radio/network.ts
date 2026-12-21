/** How the radio shows the way to its stream: latency in ms, loss in percent of the last probes. */

/** `42 ms`; `—` before a probe has succeeded. */
export function formatLatency(latencyMs: number | null): string {
  if (latencyMs === null || !Number.isFinite(latencyMs)) return '—'
  return `${Math.max(0, Math.round(latencyMs))} ms`
}

/** `0%`, `4%`, `8.5%`: whole percent from 10 up, one decimal below (a loss of one in twenty is 5%, of one in
 * twenty-five 4%, of one in twenty on a second probe 5%). `—` before any probe. */
export function formatLoss(loss: number | null): string {
  if (loss === null || !Number.isFinite(loss)) return '—'
  const clamped = Math.min(100, Math.max(0, loss))
  const value = clamped < 10 ? Math.round(clamped * 10) / 10 : Math.round(clamped)
  return `${value}%`
}
