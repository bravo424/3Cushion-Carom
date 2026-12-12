import { describe, expect, it } from "vitest"
import { TABLE_LENGTH, TABLE_WIDTH } from "./constants"
import { loupeCorner } from "./loupeCorner"

describe("loupe corner", () => {
  it("stays at the lower left when that corner is empty", () => {
    const balls = [
      { x: TABLE_LENGTH * 0.5, y: TABLE_WIDTH * 0.5 },
      { x: 1.2, y: 0.9 },
    ]
    expect(loupeCorner(balls, "portrait", "bl")).toBe("bl")
  })

  it("leaves the lower left when a ball sits there", () => {
    const balls = [{ x: TABLE_LENGTH - 0.38, y: 0.3 }]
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
})