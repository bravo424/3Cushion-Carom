import { describe, expect, it } from "vitest"
import { TABLE_LENGTH, TABLE_WIDTH } from "./constants"
import { loupeCorner, placeControls } from "./loupeCorner"

describe("loupe corner", () => {
  it("stays at the lower left when that corner is empty", () => {
    const balls = [
      { x: TABLE_LENGTH * 0.5, y: TABLE_WIDTH * 0.5 },
      { x: 1.2, y: 0.9 },
    ]
    expect(loupeCorner(balls, "portrait", "bl")).toBe("bl")
  })

  it("leaves the lower left when a ball sits there", () => {
    const balls = [{ x: TABLE_LENGTH - 0.38, y: TABLE_WIDTH - 0.3 }]
    expect(loupeCorner(balls, "portrait", "bl")).not.toBe("bl")
  })

  it("comes back to the lower left once the ball has gone", () => {
    const parked = [{ x: 0.5, y: TABLE_WIDTH * 0.5 }]
    expect(loupeCorner(parked, "portrait", "tl")).toBe("bl")
  })

  it("uses the open side in landscape too", () => {
    const balls = [{ x: 0.38, y: 0.3 }]
    expect(loupeCorner(balls, "landscape", "bl")).not.toBe("bl")
  })

  it("moves the spin pad off a ball and keeps it apart from the loupe", () => {
    const open = [{ x: TABLE_LENGTH * 0.5, y: TABLE_WIDTH * 0.5 }]
    expect(placeControls(open, "portrait", "bl", "br")).toEqual({ loupe: "bl", spin: "br" })
    const onSpin = [{ x: TABLE_LENGTH - 0.38, y: 0.3 }]
    const moved = placeControls(onSpin, "portrait", "bl", "br")
    expect(moved.spin).not.toBe("br")
    expect(moved.loupe).not.toBe(moved.spin)
    const both = [
      { x: TABLE_LENGTH - 0.38, y: TABLE_WIDTH - 0.3 },
      { x: TABLE_LENGTH - 0.38, y: 0.3 },
    ]
    const split = placeControls(both, "portrait", "bl", "br")
    expect(split.loupe).not.toBe("bl")
    expect(split.spin).not.toBe("br")
    expect(split.loupe).not.toBe(split.spin)
  })

  it("brings the spin pad back to the lower right", () => {
    const parked = [{ x: 0.5, y: TABLE_WIDTH * 0.5 }]
    expect(placeControls(parked, "portrait", "bl", "tr").spin).toBe("br")
  })

  it("returns the spin pad after the cue ball leaves the lower right", () => {
    const head = TABLE_LENGTH * 0.75
    const opening = [
      { x: head + 0.2, y: TABLE_WIDTH * 0.78 },
      { x: head, y: TABLE_WIDTH * 0.5 },
      { x: TABLE_LENGTH * 0.25, y: TABLE_WIDTH * 0.5 },
    ]
    const away = placeControls(opening, "portrait", "bl", "br")
    // The breaker sits on the lower left, the same side as in the 3D view.
    expect(away.loupe).not.toBe("bl")
    expect(away.spin).toBe("br")
    const onRight = [
      { x: head + 0.15, y: 0.28 },
      opening[1],
      opening[2],
    ]
    const shifted = placeControls(onRight, "portrait", away.loupe, away.spin)
    expect(shifted.spin).not.toBe("br")
    const cleared = [
      { x: head + 0.15, y: TABLE_WIDTH * 0.5 },
      opening[1],
      opening[2],
    ]
    const back = placeControls(cleared, "portrait", shifted.loupe, shifted.spin)
    expect(back.spin).toBe("br")
    expect(back.loupe).not.toBe(back.spin)
  })
})