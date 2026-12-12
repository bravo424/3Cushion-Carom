import { describe, expect, it } from "vitest"
import { applyCueDrag, shouldFire, type CueDrag } from "./cueGesture"

function drag(aim = Math.PI): CueDrag {
  return { aim, pull: 0, travel: 0, locked: false }
}

describe("cue gesture", () => {
  it("does not fire when the cue is only swung around the ball", () => {
    const drawn = drag()
    const cue = { x: 2.1, y: 0.71 }
    let finger = { x: cue.x + 0.42, y: cue.y }
    drawn.aim = Math.atan2(cue.y - finger.y, cue.x - finger.x)
    for (let step = 1; step <= 16; step++) {
      const angle = (Math.PI * 2 * step) / 16
      const next = { x: cue.x + Math.cos(angle) * 0.42, y: cue.y + Math.sin(angle) * 0.42 }
      applyCueDrag(drawn, next.x - finger.x, next.y - finger.y, cue.x, cue.y, next.x, next.y)
      finger = next
    }
    expect(shouldFire(drawn)).toBe(false)
    expect(Math.hypot(finger.x - cue.x, finger.y - cue.y)).toBeGreaterThan(0.3)
  })

  it("fires only after the cue is drawn straight back", () => {
    const cue = { x: 2.1, y: 0.71 }
    const drawn = drag(0)
    let x = cue.x - 0.2
    for (let step = 0; step < 8; step++) {
      const next = x - 0.02
      applyCueDrag(drawn, next - x, 0, cue.x, cue.y, next, cue.y)
      x = next
    }
    expect(shouldFire(drawn)).toBe(true)
  })

  it("lets the player aim first and still require a backward pull", () => {
    const cue = { x: 1.4, y: 0.71 }
    const drawn = drag(Math.PI)
    const swung = { x: cue.x + 0.05, y: cue.y + 0.4 }
    applyCueDrag(drawn, swung.x - (cue.x + 0.3), swung.y - cue.y, cue.x, cue.y, swung.x, swung.y)
    expect(shouldFire(drawn)).toBe(false)
    let finger = swung
    const span = Math.hypot(swung.x - cue.x, swung.y - cue.y)
    const ux = (swung.x - cue.x) / span
    const uy = (swung.y - cue.y) / span
    for (let step = 0; step < 8; step++) {
      const next = { x: finger.x + ux * 0.02, y: finger.y + uy * 0.02 }
      applyCueDrag(drawn, next.x - finger.x, next.y - finger.y, cue.x, cue.y, next.x, next.y)
      finger = next
    }
    expect(shouldFire(drawn)).toBe(true)
  })
})