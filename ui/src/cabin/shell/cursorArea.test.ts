import { describe, expect, it } from 'vitest'
import { cursorArea } from './cursorArea'

describe("the host's cursor's area", () => {
  const frame = { width: 1920, height: 1080 }

  it('is the CarPlay area under its black corners, never on the frame’s outermost pixels', () => {
    // The whole screen's CarPlay: three pixels in from every edge, its corners as round less them.
    expect(cursorArea({ left: 0, top: 0, right: 1920, bottom: 1080, radius: 118.05 }, frame, false)).toEqual({
      left: 3,
      top: 3,
      right: 1917,
      bottom: 1077,
      radius: 115.05,
    })
    // Beside a truck's strip (the Smart Dash's, left and below): the area as it is, inside the frame.
    expect(cursorArea({ left: 136, top: 0, right: 1920, bottom: 640, radius: 70 }, frame, false)).toEqual({
      left: 136,
      top: 3,
      right: 1917,
      bottom: 640,
      radius: 67,
    })
  })

  it('is the whole frame while the screen is handed to the truck (WestPlay Plus’s button over it)', () => {
    expect(cursorArea({ left: 600, top: 300, right: 700, bottom: 350, radius: 6 }, frame, true)).toEqual({
      left: 3,
      top: 3,
      right: 1917,
      bottom: 1077,
      radius: 0,
    })
  })
})
