import { describe, expect, it } from "vitest"
import { cameraAxes, loupePoint, loupeScreen } from "./drawTable"
import { HOME_VIEW } from "./orbit"

describe("loupe orientation", () => {
  it("matches the camera at the head of the table", () => {
    const azimuth = HOME_VIEW.azimuth
    const axes = cameraAxes(azimuth)
    // Shooter's right, looking from the head toward the foot, is decreasing y.
    expect(axes.rightY).toBeLessThan(-0.9)
    expect(Math.abs(axes.rightX)).toBeLessThan(0.05)
    const up = loupePoint(azimuth, 1, 0.7, 0.7, 0.7, 200, 200)
    const right = loupePoint(azimuth, 1, 0.7, 1, 0.55, 200, 200)
    expect(up.py).toBeLessThan(100)
    expect(right.px).toBeGreaterThan(100)
  })

  it("turns with the camera", () => {
    const home = loupePoint(HOME_VIEW.azimuth, 1, 0.7, 1, 0.55, 200, 200)
    const turned = loupePoint(HOME_VIEW.azimuth + Math.PI, 1, 0.7, 1, 0.55, 200, 200)
    expect(home.px - 100).toBeGreaterThan(10)
    expect(turned.px - 100).toBeLessThan(-10)
  })

  it("puts the right-hand side of a flat portrait table on the right", () => {
    const right = loupeScreen(0, true, 1, 0.7, 1, 0.55, 200, 200)
    const far = loupeScreen(0, true, 1, 0.7, 0.7, 0.7, 200, 200)
    expect(right.px).toBeGreaterThan(100)
    expect(far.py).toBeLessThan(100)
  })
})
