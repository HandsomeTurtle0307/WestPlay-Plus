import { describe, expect, it } from 'vitest'
import { formatLatency, formatLoss } from './network'

describe('the radio’s network figures', () => {
  it('shows latency in ms, and a dash before one is measured', () => {
    expect(formatLatency(null)).toBe('—')
    expect(formatLatency(0)).toBe('0 ms')
    expect(formatLatency(42.4)).toBe('42 ms')
    expect(formatLatency(120)).toBe('120 ms')
  })

  it('shows loss in percent, with one decimal below ten', () => {
    expect(formatLoss(null)).toBe('—')
    expect(formatLoss(0)).toBe('0%')
    expect(formatLoss(100)).toBe('100%')
    expect(formatLoss(50)).toBe('50%')
    expect(formatLoss(4)).toBe('4%')
    expect(formatLoss(8.5)).toBe('8.5%')
    expect(formatLoss(4.96)).toBe('5%')
  })
})
