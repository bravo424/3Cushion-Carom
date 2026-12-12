import { describe, expect, it } from "vitest"
import { CENTER_Y, TABLE_LENGTH, TABLE_WIDTH } from "./constants"
import { applyStrike, restBall, simulate } from "./physics"

describe("carom physics", () => {
  it("sends the object ball away on a head-on hit", () => {
    const balls = [
      restBall("white", 0.45, CENTER_Y),
      restBall("yellow", 2.45, 0.25),
      restBall("red", 1.05, CENTER_Y),
    ]
    applyStrike(balls[0], 0, 3.2, 0, 0)
    const sim = simulate(balls, "white")
    const red = sim.balls.find((ball) => ball.id === "red")
    const white = sim.balls.find((ball) => ball.id === "white")
    expect(red && red.x).toBeGreaterThan(1.45)
    expect(white && red && white.x).toBeLessThan(red!.x - 0.15)
    expect(sim.ballsHit).toContain("red")
    expect(sim.scored).toBe(false)
  })

  it("draws the cue ball back after a full hit", () => {
    const balls = [
      restBall("white", 0.55, CENTER_Y),
      restBall("yellow", 2.5, 0.22),
      restBall("red", 1.15, CENTER_Y),
    ]
    applyStrike(balls[0], 0, 3.1, -1, 0)
    const sim = simulate(balls, "white")
    const white = sim.balls.find((ball) => ball.id === "white")
    expect(white && white.x).toBeLessThan(0.7)
  })

  it("lets right english change the rebound", () => {
    const shoot = (side: number) => {
      const balls = [
        restBall("white", TABLE_LENGTH / 2, 0.28),
        restBall("yellow", 0.2, 0.2),
        restBall("red", TABLE_LENGTH - 0.2, 0.2),
      ]
      applyStrike(balls[0], Math.PI / 2, 3.4, 0, side)
      return simulate(balls, "white", { maxTime: 3.2 }).balls.find((ball) => ball.id === "white")
    }
    const plain = shoot(0)
    const english = shoot(1)
    expect(plain && english).toBeTruthy()
    // Shooting up-table, right english has to throw the rebound to the shooter's right.
    expect((english?.x ?? 0) - (plain?.x ?? 0)).toBeGreaterThan(0.04)
  })

  it("does not tunnel through a ball on a fast shot", () => {
    const balls = [
      restBall("white", 0.3, CENTER_Y),
      restBall("yellow", 2.55, CENTER_Y + 0.12),
      restBall("red", 2.2, CENTER_Y),
    ]
    applyStrike(balls[0], 0, 8, 0, 0)
    const sim = simulate(balls, "white")
    expect(sim.ballsHit).toContain("red")
  })

  it("counts a corner as two cushions", () => {
    const balls = [
      restBall("white", 0.55, 0.42),
      restBall("yellow", TABLE_LENGTH - 0.2, TABLE_WIDTH - 0.25),
      restBall("red", TABLE_LENGTH - 0.2, TABLE_WIDTH - 0.45),
    ]
    const angle = Math.atan2(0.05 - 0.42, 0.05 - 0.55)
    applyStrike(balls[0], angle, 3.6, 0, 0)
    const sim = simulate(balls, "white", { maxTime: 2.4 })
    expect(sim.cushionHits).toBeGreaterThanOrEqual(2)
  })

  it("scores when both object balls sit on a three-cushion path", () => {
    const origin = { x: 0.7, y: 0.48 }
    const speed = 5.3
    let scored = false
    for (let deg = 10; deg < 350 && !scored; deg += 8) {
      const angle = (deg * Math.PI) / 180
      const probe = [
        restBall("white", origin.x, origin.y),
        restBall("yellow", 0.2, 0.2),
        restBall("red", 0.2, 0.35),
      ]
      applyStrike(probe[0], angle, speed, 0, 0)
      const trace = simulate(probe, "white", { maxTime: 4.5, railsOnly: true })
      const mark = trace.events.find((event) => event.type === "cushion" && event.cushionsBeforeSecond >= 3)
      if (!mark) continue
      const index = trace.samples.findIndex((sample) => sample.t >= mark.t + 0.12)
      if (index < 0 || index + 3 >= trace.samples.length) continue
      const here = trace.samples[index].balls[0]
      const next = trace.samples[index + 3].balls[0]
      const dx = next.x - here.x
      const dy = next.y - here.y
      const length = Math.hypot(dx, dy)
      if (length < 0.01) continue
      const ux = dx / length
      const uy = dy / length
      const px = -uy
      const py = ux
      const redX = here.x + ux * 0.05 + px * 0.02
      const redY = here.y + uy * 0.05 + py * 0.02
      const yellowX = here.x + ux * 0.16 - px * 0.01
      const yellowY = here.y + uy * 0.16 - py * 0.01
      const inside = [redX, yellowX].every((value) => value > 0.12 && value < TABLE_LENGTH - 0.12)
        && [redY, yellowY].every((value) => value > 0.12 && value < TABLE_WIDTH - 0.12)
      if (!inside) continue
      const live = [
        restBall("white", origin.x, origin.y),
        restBall("yellow", yellowX, yellowY),
        restBall("red", redX, redY),
      ]
      applyStrike(live[0], angle, speed, 0, 0)
      const sim = simulate(live, "white", { maxTime: 6, stopAfterSecondBall: true })
      scored = sim.scored
    }
    expect(scored).toBe(true)
  }, 20000)

  it("sends a cut ball off along the line of centers", () => {
    const balls = [
      restBall("white", 0.45, 0.5),
      restBall("yellow", 2.4, 0.2),
      restBall("red", 0.95, 0.555),
    ]
    applyStrike(balls[0], 0, 3.2, 0, 0)
    const sim = simulate(balls, "white", { maxTime: 0.55 })
    const red = sim.balls.find((ball) => ball.id === "red")
    const white = sim.balls.find((ball) => ball.id === "white")
    expect(sim.ballsHit).toContain("red")
    expect(red && red.y).toBeGreaterThan(0.58)
    expect(white && white.y).toBeLessThan(0.5)
  })

  it("rolls a hard shot out instead of freezing it", () => {
    const balls = [
      restBall("white", 0.35, 0.42),
      restBall("yellow", 2.35, 1.05),
      restBall("red", 2.35, 0.32),
    ]
    applyStrike(balls[0], 0.35, 7.2, 0.15, 0.2)
    const sim = simulate(balls, "white")
    const last = sim.samples[sim.samples.length - 1]
    expect(last.t).toBeGreaterThan(2)
    expect(last.t).toBeLessThan(17.5)
    const earlier = sim.samples[Math.max(0, sim.samples.length - 10)]
    const dt = last.t - earlier.t
    const a = earlier.balls[0]
    const b = last.balls[0]
    const tail = dt > 0 ? Math.hypot(b.x - a.x, b.y - a.y) / dt : 0
    expect(tail).toBeLessThan(0.4)
  })

  it("stops a ball that is already resting", () => {
    const balls = [
      restBall("white", 0.4, 0.4),
      restBall("yellow", 1.4, 0.8),
      restBall("red", 2.1, 0.5),
    ]
    const sim = simulate(balls, "white", { maxTime: 2 })
    expect(sim.samples[sim.samples.length - 1].t).toBeLessThan(0.2)
    expect(sim.scored).toBe(false)
  })
})
