import { describe, expect, it } from "vitest"
import { applyCueDrag, beginCueStroke, keepShotPower, shouldFire, type CueDrag } from "./cueGesture"

function drag(aim = Math.PI): CueDrag {
  return { aim, pull: 0, travel: 0, locked: false, anchor: aim, baseAim: aim, pullAim: null, spoiled: false }
}

describe("cue gesture", () => {
  it("does not fire when the cue is only swung around the ball", () => {
    const cue = { x: 2.1, y: 0.71 }
    let finger = { x: cue.x + 0.42, y: cue.y }
    const drawn = beginCueStroke(Math.atan2(cue.y - finger.y, cue.x - finger.x), finger.x, finger.y, cue.x, cue.y)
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

  it("keeps the cue direction when the finger comes down somewhere else", () => {
    const cue = { x: 1.2, y: 0.7 }
    const saved = 0.6
    const finger = { x: cue.x - 0.35, y: cue.y + 0.5 }
    const drawn = beginCueStroke(saved, finger.x, finger.y, cue.x, cue.y)
    applyCueDrag(drawn, 0.004, -0.003, cue.x, cue.y, finger.x + 0.004, finger.y - 0.003)
    expect(Math.abs(drawn.aim - saved)).toBeLessThan(0.03)
    expect(shouldFire(drawn)).toBe(false)
  })

  it("continues turning from the saved direction", () => {
    const cue = { x: 1.2, y: 0.7 }
    const saved = 0.4
    const finger = { x: cue.x + 0.5, y: cue.y }
    const drawn = beginCueStroke(saved, finger.x, finger.y, cue.x, cue.y)
    const next = { x: cue.x, y: cue.y + 0.5 }
    applyCueDrag(drawn, next.x - finger.x, next.y - finger.y, cue.x, cue.y, next.x, next.y)
    const fingerTurn = Math.atan2(cue.y - next.y, cue.x - next.x) - Math.atan2(cue.y - finger.y, cue.x - finger.x)
    const cueTurn = drawn.aim - saved
    let gap = cueTurn - fingerTurn
    while (gap > Math.PI) gap -= Math.PI * 2
    while (gap < -Math.PI) gap += Math.PI * 2
    expect(Math.abs(gap)).toBeLessThan(0.02)
    expect(shouldFire(drawn)).toBe(false)
  })

  it("does not arm a pull when a sideways drag drifts away from the ball", () => {
    const cue = { x: 1.2, y: 0.7 }
    let finger = { x: cue.x, y: cue.y + 0.45 }
    const drawn = beginCueStroke(Math.PI / 2, finger.x, finger.y, cue.x, cue.y)
    for (let step = 0; step < 12; step++) {
      const next = { x: finger.x + 0.02, y: finger.y }
      applyCueDrag(drawn, next.x - finger.x, next.y - finger.y, cue.x, cue.y, next.x, next.y)
      finger = next
    }
    expect(drawn.locked).toBe(false)
    expect(drawn.pull).toBe(0)
    expect(shouldFire(drawn)).toBe(false)
  })

  it("cancels the pull when the cue direction changes, so letting go does not shoot", () => {
    const cue = { x: 2.1, y: 0.71 }
    const drawn = drag(0)
    let x = cue.x - 0.2
    for (let step = 0; step < 8; step++) {
      const next = x - 0.02
      applyCueDrag(drawn, next - x, 0, cue.x, cue.y, next, cue.y)
      x = next
    }
    expect(shouldFire(drawn)).toBe(true)
    const finger = { x, y: cue.y }
    const turned = { x: finger.x - 0.01, y: cue.y + 0.08 }
    applyCueDrag(drawn, turned.x - finger.x, turned.y - finger.y, cue.x, cue.y, turned.x, turned.y)
    expect(drawn.pull).toBe(0)
    expect(shouldFire(drawn)).toBe(false)
    let again = turned
    for (let step = 0; step < 8; step++) {
      const next = { x: again.x - 0.02, y: again.y }
      applyCueDrag(drawn, next.x - again.x, next.y - again.y, cue.x, cue.y, next.x, next.y)
      again = next
    }
    expect(shouldFire(drawn)).toBe(false)
  })

  it("cancels a pull when the aim creeps a few degrees while drawing", () => {
    const cue = { x: 2.1, y: 0.71 }
    const drawn = drag(0)
    let finger = { x: cue.x - 0.2, y: cue.y }
    for (let step = 0; step < 8; step++) {
      const next = { x: finger.x - 0.02, y: finger.y }
      applyCueDrag(drawn, next.x - finger.x, next.y - finger.y, cue.x, cue.y, next.x, next.y)
      finger = next
    }
    expect(shouldFire(drawn)).toBe(true)
    for (let step = 0; step < 6; step++) {
      const next = { x: finger.x - 0.004, y: finger.y + 0.012 }
      applyCueDrag(drawn, next.x - finger.x, next.y - finger.y, cue.x, cue.y, next.x, next.y)
      finger = next
    }
    expect(drawn.spoiled).toBe(true)
    expect(shouldFire(drawn)).toBe(false)
  })

  it("restores the previous speed when a pull is cancelled", () => {
    const armed = keepShotPower(0.46, null, 0.2)
    expect(armed).toEqual({ power: 0.2, preview: 0.46 })
    const held = keepShotPower(0.2, armed.preview, 0.35)
    expect(held.preview).toBe(0.46)
    expect(keepShotPower(held.power, held.preview, null)).toEqual({ power: 0.46, preview: null })
  })
})