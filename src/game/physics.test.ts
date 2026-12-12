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

  it("does not drag a center-hit cue ball back down the table", () => {
    const balls = [
      restBall("white", 0.3, CENTER_Y),
      restBall("yellow", 2.5, 0.25),
      restBall("red", 2.2, CENTER_Y),
    ]
    applyStrike(balls[0], 0, 4, 0, 0)
    const sim = simulate(balls, "white")
    const white = sim.balls.find((ball) => ball.id === "white")
    expect(white && white.x).toBeGreaterThan(1.6)
  })

  it("lets an object ball leave a cushion instead of turning back into it", () => {
    const balls = [
      restBall("white", 0.4, CENTER_Y),
      restBall("yellow", 2.4, 0.3),
      restBall("red", 0.9, CENTER_Y),
    ]
    applyStrike(balls[0], 0, 3.5, 0, 0)
    const sim = simulate(balls, "white", { maxTime: 4 })
    let leftTheRail = false
    let turnedBack = false
    for (const sample of sim.samples) {
      const red = sample.balls.find((ball) => ball.id === "red")
      if (!red) continue
      if (red.x > 2.55) leftTheRail = true
      if (leftTheRail && red.x < 2.3 && sample.t > 0.8) {
        const later = sim.samples.find((next) => next.t > sample.t + 0.35)
        const nextRed = later?.balls.find((ball) => ball.id === "red")
        if (nextRed && nextRed.x > red.x + 0.12) turnedBack = true
      }
    }
    expect(leftTheRail).toBe(true)
    expect(turnedBack).toBe(false)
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
    const onTable = (x: number, y: number) =>
      x > 0.14 && x < TABLE_LENGTH - 0.14 && y > 0.14 && y < TABLE_WIDTH - 0.14
    const clearOf = (
      samples: { t: number; balls: { x: number; y: number }[] }[],
      until: number,
      x: number,
      y: number,
    ) => samples.every((sample) => sample.t > until || Math.hypot(sample.balls[0].x - x, sample.balls[0].y - y) > 0.12)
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
      const index = trace.samples.findIndex((sample) => sample.t >= mark.t + 0.08)
      if (index < 0 || index + 2 >= trace.samples.length) continue
      const here = trace.samples[index].balls[0]
      const next = trace.samples[index + 2].balls[0]
      const dx = next.x - here.x
      const dy = next.y - here.y
      const length = Math.hypot(dx, dy)
      if (length < 0.008) continue
      const ux = dx / length
      const uy = dy / length
      const px = -uy
      const py = ux
      const redX = here.x + ux * 0.08 + px * 0.05
      const redY = here.y + uy * 0.08 + py * 0.05
      if (!onTable(redX, redY)) continue
      const parked = [
        { x: 0.2, y: 0.2 },
        { x: 0.2, y: TABLE_WIDTH - 0.2 },
        { x: TABLE_LENGTH - 0.2, y: 0.2 },
      ].find((spot) => clearOf(trace.samples, mark.t + 0.2, spot.x, spot.y) && Math.hypot(spot.x - redX, spot.y - redY) > 0.15)
      if (!parked) continue
      const first = [
        restBall("white", origin.x, origin.y),
        restBall("yellow", parked.x, parked.y),
        restBall("red", redX, redY),
      ]
      applyStrike(first[0], angle, speed, 0, 0)
      const after = simulate(first, "white", { maxTime: 5 })
      const hit = after.events.find((event) => event.type === "ball" && event.ballId === "red")
      if (!hit || hit.cushionsBeforeSecond < 3) continue
      const afterHit = after.samples.findIndex((sample) => sample.t >= hit.t + 0.04)
      if (afterHit < 0 || afterHit + 2 >= after.samples.length) continue
      const cueNow = after.samples[afterHit].balls[0]
      const cueNext = after.samples[afterHit + 2].balls[0]
      const mx = cueNext.x - cueNow.x
      const my = cueNext.y - cueNow.y
      const run = Math.hypot(mx, my)
      if (run < 0.006) continue
      const yellowX = cueNow.x + (mx / run) * 0.14
      const yellowY = cueNow.y + (my / run) * 0.14
      if (!onTable(yellowX, yellowY)) continue
      if (Math.hypot(yellowX - redX, yellowY - redY) < 0.09) continue
      if (!clearOf(trace.samples, hit.t - 0.02, yellowX, yellowY)) continue
      const live = [
        restBall("white", origin.x, origin.y),
        restBall("yellow", yellowX, yellowY),
        restBall("red", redX, redY),
      ]
      applyStrike(live[0], angle, speed, 0, 0)
      scored = simulate(live, "white", { maxTime: 6, stopAfterSecondBall: true }).scored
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
