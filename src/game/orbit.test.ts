import { describe, expect, it } from "vitest"
import { HOME_VIEW, orbitFromGesture, zoomFromPinch } from "./orbit"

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

  it("zooms in when the fingers move apart and out when they close", () => {
    expect(zoomFromPinch(1, 100, 180)).toBeCloseTo(1.8)
    expect(zoomFromPinch(1.8, 180, 90)).toBeCloseTo(0.9)
    expect(zoomFromPinch(2.4, 100, 400)).toBe(3.6)
    expect(zoomFromPinch(0.8, 100, 20)).toBe(0.7)
  })
})