import { describe, expect, it } from "vitest"
import { ballInAim } from "./drawTable"

const balls = [
  { id: "white" as const, x: 0.7, y: 0.7 },
  { id: "red" as const, x: 1.5, y: 0.7 },
  { id: "yellow" as const, x: 1.9, y: 0.95 },
]

describe("aim loupe target", () => {
  it("magnifies the ball sitting on the cue line", () => {
    expect(ballInAim(balls, "white", 0)?.id).toBe("red")
  })

  it("keeps a ball the line only grazes, so the hit can be thickened", () => {
    const grazed = ballInAim(
      [
        { id: "white", x: 0.7, y: 0.7 },
        { id: "red", x: 1.6, y: 0.75 },
        { id: "yellow", x: 0.4, y: 0.3 },
      ],
      "white",
      0,
    )
    expect(grazed?.id).toBe("red")
  })

  it("ignores a ball the cue is not looking at", () => {
    expect(ballInAim(balls, "white", Math.PI / 2)?.id).not.toBe("red")
  })

  it("uses the nearer ball when two sit on the same line", () => {
    const nearer = ballInAim(
      [
        { id: "white", x: 0.5, y: 0.7 },
        { id: "red", x: 1.1, y: 0.7 },
        { id: "yellow", x: 1.8, y: 0.7 },
      ],
      "white",
      0,
    )
    expect(nearer?.id).toBe("red")
  })
})
