import { describe, expect, it } from "vitest"
import { applyCueAim, beginCueAim, LOUPE_AIM_GAIN, loupeAimNudge } from "./cueGesture"

describe("cue aim", () => {
  it("keeps the cue direction when the finger comes down somewhere else", () => {
    const cue = { x: 1.2, y: 0.7 }
    const saved = 0.6
    const finger = { x: cue.x - 0.35, y: cue.y + 0.5 }
    const drawn = beginCueAim(saved, finger.x, finger.y, cue.x, cue.y)
    applyCueAim(drawn, cue.x, cue.y, finger.x + 0.004, finger.y - 0.003)
    expect(Math.abs(drawn.aim - saved)).toBeLessThan(0.03)
  })

  it("continues turning from the saved direction", () => {
    const cue = { x: 1.2, y: 0.7 }
    const saved = 0.4
    const finger = { x: cue.x + 0.5, y: cue.y }
    const drawn = beginCueAim(saved, finger.x, finger.y, cue.x, cue.y)
    const next = { x: cue.x, y: cue.y + 0.5 }
    applyCueAim(drawn, cue.x, cue.y, next.x, next.y)
    const fingerTurn = Math.atan2(cue.y - next.y, cue.x - next.x) - Math.atan2(cue.y - finger.y, cue.x - finger.x)
    const cueTurn = drawn.aim - saved
    let gap = cueTurn - fingerTurn
    while (gap > Math.PI) gap -= Math.PI * 2
    while (gap < -Math.PI) gap += Math.PI * 2
    expect(Math.abs(gap)).toBeLessThan(0.02)
  })

  it("turns the cue slowly when the finger drags inside the loupe", () => {
    const drag = loupeAimNudge(Math.PI, Math.PI / 2, 80, 0)
    expect(drag).toBeGreaterThan(0)
    expect(drag).toBeLessThan(0.16)
    expect(drag).toBeCloseTo(80 * LOUPE_AIM_GAIN, 5)
    expect(loupeAimNudge(Math.PI, Math.PI / 2, -40, 0)).toBeLessThan(0)
  })
})