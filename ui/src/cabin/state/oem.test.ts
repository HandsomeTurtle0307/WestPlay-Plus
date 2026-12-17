import { describe, expect, it } from 'vitest'
import { frameInsets, resolveOemStrip } from './oem'

describe('resolveOemStrip', () => {
  it("keeps the screen profile's strip in auto mode", () => {
    expect(resolveOemStrip('auto', 'scania-2025')).toBe('scania-2025')
    expect(resolveOemStrip('auto', null)).toBeNull()
  })

  it('can give CarPlay the whole screen', () => {
    expect(resolveOemStrip('off', 'daf-2021')).toBeNull()
  })
})

describe('frameInsets', () => {
  it('reaches 3 frame pixels into the strip, down the screen in the rows of its page', () => {
    // DAF 2021: its page the frame's size.
    expect(frameInsets({ left: 0, bottom: 106 }, 'daf-2021')).toEqual({ left: 0, bottom: 156 })
    // Scania Smart Dash: its page 1176 tall, so the strip's 117 frame rows are 127.4 of its; across, the frame's.
    const smartDash = frameInsets({ left: 96, bottom: 80 }, 'scania-2025')
    expect(smartDash.left).toBe(141)
    expect(smartDash.bottom).toBeCloseTo((117 * 1176) / 1080)
  })

  it('never reaches past the screen edge', () => {
    expect(frameInsets({ left: 0, bottom: 106 }, null)).toEqual({ left: 0, bottom: 156 })
    expect(frameInsets({ left: 96, bottom: 0 }, 'scania-2025')).toEqual({ left: 141, bottom: 0 })
    expect(frameInsets({ left: 1, bottom: 0 }, 'generic')).toEqual({ left: 0, bottom: 0 })
  })
})
