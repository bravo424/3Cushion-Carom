import { describe, expect, it } from "vitest"
import { HOME_VIEW, orbitFromGesture } from "./orbit"

describe("table orbit", () => {
  it("turns the table when two fingers slide sideways", () => {
    const next = orbitFromGesture(HOME_VIEW, 80, 0, 0, 0)
    expect(next.azimuth).toBeLessThan(HOME_VIEW.azimuth - 0.4)
    expect(next.polar).toBeCloseTo(HOME_VIEW.polar)
  })

  it("follows a tilt of the phone and stays above the cloth", () => {
    const next = orbitFromGesture(HOME_VIEW, 0, 0, 0.4, 0.9)
    expect(next.azimuth).toBeCloseTo(HOME_VIEW.azimuth - 0.4)
    expect(next.polar).toBeLessThan(1.23)
    expect(next.polar).toBeGreaterThan(0.57)
  })
})