import { describe, expect, it } from "vitest"
import { MAX_SPEED, MIN_SPEED, gaugeToPower, powerToSpeed } from "./constants"

describe("power gauge", () => {
  it("maps 0 to no power and 100 to a full shot", () => {
    expect(gaugeToPower(0)).toBe(0)
    expect(gaugeToPower(100)).toBe(1)
    expect(gaugeToPower(50)).toBe(0.5)
    expect(powerToSpeed(gaugeToPower(0))).toBe(MIN_SPEED)
    expect(powerToSpeed(gaugeToPower(100))).toBeCloseTo(MAX_SPEED)
  })

  it("keeps the soft end of the gauge gentle", () => {
    const soft = powerToSpeed(gaugeToPower(20))
    const hard = powerToSpeed(gaugeToPower(80))
    expect(soft).toBeLessThan(1.2)
    expect(hard).toBeGreaterThan(5)
  })
})