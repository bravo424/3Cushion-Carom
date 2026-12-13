import { describe, expect, it } from "vitest"
import { CENTER_Y, TABLE_LENGTH, TABLE_WIDTH } from "./constants"
import { applyStrike, cuePathUntilBall, restBall, shedSidespin, simulate } from "./physics"

describe("carom physics", () => {
  it("sends the object ball away on a head-on hit", () => {
    const balls = [
      restBall("white", 0.45, CENTER_Y),
      restBall("yellow", 2.45, 0.25),
      restBall("red", 1.05, CENTER_Y),
    ]
    applyStrike(balls[0], 0, 3.2, 0, 0)
    const sim = simulate(balls, "white")
    const outbound = sim.samples.find((sample) => sample.t > 0.55 && sample.t < 0.9)
    const red = outbound?.balls.find((ball) => ball.id === "red")
    const white = outbound?.balls.find((ball) => ball.id === "white")
    expect(red && white && red.x).toBeGreaterThan(1.85)
    expect(red && white && white.x).toBeLessThan((red?.x ?? 0) - 0.4)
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
    const beforeReturn = sim.samples.filter((sample) => sample.t > 0.5 && sample.t < 0.85)
    const whiteThen = beforeReturn.map((sample) => sample.balls.find((ball) => ball.id === "white")?.x ?? 0)
    expect(Math.min(...whiteThen)).toBeGreaterThan(2)
  })

  it("lets an object ball leave a cushion instead of turning back into it", () => {
    const balls = [
      restBall("white", 0.4, CENTER_Y),
      restBall("yellow", 2.4, 0.3),
      restBall("red", 0.9, CENTER_Y),
    ]
    applyStrike(balls[0], 0, 3.5, 0, 0)
    const sim = simulate(balls, "white", { maxTime: 4 })
    let peak = 0
    let peakT = 0
    let sucked = false
    for (const sample of sim.samples) {
      const red = sample.balls.find((ball) => ball.id === "red")
      if (!red) continue
      if (red.x > peak) {
        peak = red.x
        peakT = sample.t
      }
    }
    for (const sample of sim.samples) {
      const red = sample.balls.find((ball) => ball.id === "red")
      if (!red || sample.t < peakT || sample.t > peakT + 0.28) continue
      if (red.x > peak + 0.01) sucked = true
    }
    expect(peak).toBeGreaterThan(2.55)
    expect(sucked).toBe(false)
  })

  it("draws the cue ball back after a full hit and follows through with top spin", () => {
    const place = (follow: number) => {
      const balls = [
        restBall("white", 0.5, CENTER_Y),
        restBall("yellow", 2.4, 0.25),
        restBall("red", 1.15, CENTER_Y),
      ]
      applyStrike(balls[0], 0, 3.2, follow, 0)
      const sim = simulate(balls, "white", { maxTime: 1.2 })
      const hit = sim.events.find((event) => event.type === "ball" && event.ballId === "red")
      const later = sim.samples.find((sample) => hit && sample.t > hit.t + 0.55 && sample.t < hit.t + 0.72)
      const white = later?.balls.find((ball) => ball.id === "white")
      return { contact: hit?.x ?? 0, x: white?.x ?? 0 }
    }
    const draw = place(-1)
    const stun = place(0)
    const follow = place(1)
    expect(draw.x).toBeLessThan(draw.contact - 0.25)
    expect(follow.x).toBeGreaterThan(follow.contact + 0.22)
    expect(stun.x).toBeGreaterThan(stun.contact - 0.05)
    expect(stun.x).toBeLessThan(stun.contact + 0.2)
    expect(draw.x).toBeLessThan(stun.x - 0.2)
    expect(follow.x).toBeGreaterThan(stun.x + 0.15)
  })

  it("lets right english change the rebound", () => {
    const shoot = (side: number) => {
      const balls = [
        restBall("white", TABLE_LENGTH / 2, 0.28),
        restBall("yellow", 0.2, 0.2),
        restBall("red", TABLE_LENGTH - 0.2, 0.2),
      ]
      applyStrike(balls[0], Math.PI / 2, 3.4, 0, side)
      const sim = simulate(balls, "white", { maxTime: 1.6 })
      const hit = sim.events.find((event) => event.type === "cushion" && event.ballId === "white")
      const later = sim.samples.find((sample) => hit && sample.t > hit.t + 0.25)
      return later?.balls.find((ball) => ball.id === "white")
    }
    const plain = shoot(0)
    const english = shoot(1)
    expect(plain && english).toBeTruthy()
    // Shooting toward +y, the shooter's right is decreasing x.
    expect((plain?.x ?? 0) - (english?.x ?? 0)).toBeGreaterThan(0.04)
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

  it("brings a hard draw back down the table after the cushion", () => {
    const balls = [
      restBall("white", 1.42, 0.28),
      restBall("yellow", 0.35, 1.15),
      restBall("red", 2.5, 1.15),
    ]
    applyStrike(balls[0], Math.PI / 2, 7.2, -1, 0)
    const sim = simulate(balls, "white", { maxTime: 4.5 })
    const white = sim.samples.map((sample) => sample.balls.find((ball) => ball.id === "white"))
    const wentUp = white.some((ball) => ball && ball.y > 1.05)
    const cameBack = white.some((ball) => ball && ball.y < 0.55)
    expect(wentUp).toBe(true)
    expect(cameBack).toBe(true)
  })

  it("does not pull a plain rebound back into the cushion", () => {
    const balls = [
      restBall("white", 0.45, CENTER_Y),
      restBall("yellow", 0.3, 0.25),
      restBall("red", 0.3, 1.15),
    ]
    applyStrike(balls[0], 0, 6.2, 0, 0)
    const sim = simulate(balls, "white", { maxTime: 2.2 })
    let peak = 0
    let peakT = 0
    for (const sample of sim.samples) {
      const white = sample.balls.find((ball) => ball.id === "white")
      if (white && white.x > peak) {
        peak = white.x
        peakT = sample.t
      }
    }
    const later = sim.samples.find((sample) => sample.t > peakT + 0.35)
    const white = later?.balls.find((ball) => ball.id === "white")
    expect(peak).toBeGreaterThan(2.6)
    expect(white && white.x).toBeLessThan(peak - 0.25)
  })

  it("lets a hard shot keep running", () => {
    const balls = [
      restBall("white", 0.4, 0.55),
      restBall("yellow", 0.22, 1.2),
      restBall("red", 0.22, 0.18),
    ]
    applyStrike(balls[0], 0.12, 8.6, 0, 0)
    const sim = simulate(balls, "white", { maxTime: 5 })
    let travel = 0
    let prev = sim.samples[0].balls[0]
    for (const sample of sim.samples) {
      const ball = sample.balls[0]
      travel += Math.hypot(ball.x - prev.x, ball.y - prev.y)
      prev = ball
    }
    expect(travel).toBeGreaterThan(7)
  })

  it("stops a 1 m/s ball before it crosses the table", () => {
    const balls = [
      restBall("white", 0.4, CENTER_Y),
      restBall("yellow", 0.3, 0.25),
      restBall("red", 0.3, 1.15),
    ]
    applyStrike(balls[0], 0, 1, 0, 0)
    const sim = simulate(balls, "white", { maxTime: 8 })
    let travel = 0
    let prev = sim.samples[0].balls[0]
    for (const sample of sim.samples) {
      const ball = sample.balls[0]
      travel += Math.hypot(ball.x - prev.x, ball.y - prev.y)
      prev = ball
    }
    expect(travel).toBeGreaterThan(0.8)
    expect(travel).toBeLessThan(1.25)
  })

  it("stops the guide line at the first ball", () => {
    const balls = [
      restBall("white", 0.45, CENTER_Y),
      restBall("yellow", 2.4, 0.3),
      restBall("red", 1.2, CENTER_Y),
    ]
    applyStrike(balls[0], 0, 3.2, 0, 0)
    const sim = simulate(balls, "white")
    const path = cuePathUntilBall(sim, "white")
    const last = path[path.length - 1]
    expect(last.x).toBeGreaterThan(1.05)
    expect(last.x).toBeLessThan(1.22)
    expect(path.every((point) => point.x < 1.25)).toBe(true)
  })

  it("gives some speed back to a cushion and keeps the rest of the run", () => {
    const balls = [
      restBall("white", 1.2, CENTER_Y),
      restBall("yellow", 0.4, 0.3),
      restBall("red", 0.4, 1.1),
    ]
    applyStrike(balls[0], 0, 6, 0, 0)
    const sim = simulate(balls, "white", { maxTime: 1.4 })
    const hit = sim.events.find((event) => event.type === "cushion" && event.ballId === "white")
    expect(hit).toBeTruthy()
    const after = sim.samples.filter((sample) => hit && sample.t > hit.t + 0.03 && sample.t < hit.t + 0.16)
    expect(after.length).toBeGreaterThan(2)
    const span = after[after.length - 1].t - after[0].t
    const a = after[0].balls[0]
    const b = after[after.length - 1].balls[0]
    const outgoing = Math.hypot(b.x - a.x, b.y - a.y) / span
    expect(outgoing).toBeLessThan((hit?.speed ?? 0) * 0.9)
    expect(outgoing).toBeGreaterThan((hit?.speed ?? 0) * 0.62)
  })

  it("slows down at the first and second cushion even with side english", () => {
    const balls = [
      restBall("white", 2.1, 0.48),
      restBall("yellow", 0.35, 0.25),
      restBall("red", 0.4, 1.1),
    ]
    applyStrike(balls[0], Math.atan2(0.85, -1), 3.7, 0.4, 0.8)
    const sim = simulate(balls, "white", { maxTime: 2.2, railsOnly: true })
    const hits = sim.events.filter((event) => event.type === "cushion" && event.ballId === "white").slice(0, 2)
    expect(hits.length).toBe(2)
    for (const hit of hits) {
      const window = sim.samples.filter((sample) => sample.t > hit.t + 0.03 && sample.t < hit.t + 0.12)
      expect(window.length).toBeGreaterThan(1)
      const span = window[window.length - 1].t - window[0].t
      const a = window[0].balls[0]
      const b = window[window.length - 1].balls[0]
      const outgoing = Math.hypot(b.x - a.x, b.y - a.y) / span
      expect(outgoing).toBeLessThan(hit.speed * 0.96)
    }
  })

  it("throws a right-english rebound clearly to the shooter's right", () => {
    const shoot = (side: number) => {
      const balls = [
        restBall("white", TABLE_LENGTH / 2, 0.28),
        restBall("yellow", 0.2, 0.2),
        restBall("red", TABLE_LENGTH - 0.2, 0.2),
      ]
      applyStrike(balls[0], Math.PI / 2, 3.4, 0, side)
      const sim = simulate(balls, "white", { maxTime: 1.6 })
      const hit = sim.events.find((event) => event.type === "cushion" && event.ballId === "white")
      const later = sim.samples.find((sample) => hit && sample.t > hit.t + 0.28)
      return later?.balls.find((ball) => ball.id === "white")
    }
    const plain = shoot(0)
    const english = shoot(1)
    expect((plain?.x ?? 0) - (english?.x ?? 0)).toBeGreaterThan(0.12)
  })

  it("throws right english to the shooter's right when shooting from the head", () => {
    const shoot = (side: number) => {
      const balls = [
        restBall("white", 1.15, CENTER_Y),
        restBall("yellow", 2.4, 0.3),
        restBall("red", 2.2, 1.1),
      ]
      applyStrike(balls[0], Math.PI, 3.4, 0, side)
      const sim = simulate(balls, "white", { maxTime: 1.6 })
      const hit = sim.events.find((event) => event.type === "cushion" && event.ballId === "white")
      const later = sim.samples.find((sample) => hit && sample.t > hit.t + 0.28)
      return later?.balls.find((ball) => ball.id === "white")
    }
    const plain = shoot(0)
    const english = shoot(1)
    // Standing at the head, looking toward the foot. The shooter's right is decreasing y.
    expect((plain?.y ?? 0) - (english?.y ?? 0)).toBeGreaterThan(0.12)
  })

  it("throws the object ball to the shooter's left with right english", () => {
    const hit = (side: number) => {
      const balls = [
        restBall("white", 0.5, CENTER_Y),
        restBall("yellow", 2.4, 0.25),
        restBall("red", 1.2, CENTER_Y),
      ]
      applyStrike(balls[0], 0, 3.2, 0, side)
      const sim = simulate(balls, "white", { maxTime: 0.5 })
      return sim.samples.at(-1)?.balls.find((ball) => ball.id === "red")
    }
    const plain = hit(0)
    const english = hit(1)
    // Shooting toward +x, the shooter's left is decreasing y.
    expect((plain?.y ?? 0) - (english?.y ?? 0)).toBeGreaterThan(0.03)
  })

  it("sends a right-side hit further to the shooter's right, then the cushion keeps that english", () => {
    const depart = (side: number) => {
      const balls = [
        restBall("white", 2.05, 0.66),
        restBall("yellow", 2.45, 1.15),
        restBall("red", 1.3, 0.7),
      ]
      applyStrike(balls[0], Math.PI, 3.8, 0, side)
      const sim = simulate(balls, "white", { maxTime: 0.45 })
      const ballHit = sim.events.find((event) => event.type === "ball")
      const before = sim.samples.find((sample) => ballHit && sample.t >= Math.max(0, ballHit.t - 0.02))
      const after = sim.samples.find((sample) => ballHit && sample.t >= ballHit.t + 0.08)
      const from = before?.balls.find((ball) => ball.id === "white")
      const to = after?.balls.find((ball) => ball.id === "white")
      if (!from || !to) return 0
      return to.y - from.y
    }
    // The cue ball is on the shooter's right of the red, so the red is struck on its right side.
    // Right english has to send the cue ball further right (decreasing y) than a center hit.
    expect(depart(1)).toBeLessThan(depart(0) - 0.03)

    const rail = (side: number) => {
      const balls = [
        restBall("white", 1.55, 0.28),
        restBall("yellow", 2.5, 1.1),
        restBall("red", 2.4, 0.9),
      ]
      applyStrike(balls[0], Math.atan2(-1, -0.55), 3.4, 0, side)
      const sim = simulate(balls, "white", { maxTime: 1.2 })
      const hit = sim.events.find((event) => event.type === "cushion" && event.ballId === "white")
      const later = sim.samples.find((sample) => hit && sample.t > hit.t + 0.22)
      return later?.balls.find((ball) => ball.id === "white")
    }
    const plain = rail(0)
    const english = rail(1)
    expect(plain && english).toBeTruthy()
    // Traveling toward the foot into the right-hand rail. Right english is reverse on
    // that rail: the rebound checks back toward the shooter instead of running to the foot.
    expect((english?.x ?? 0) - (plain?.x ?? 0)).toBeGreaterThan(0.04)
  })

  it("keeps a cushion-first draw shot going after the rail", () => {
    const balls = [
      restBall("white", 1.2, 0.55),
      restBall("yellow", 2.4, 1.15),
      restBall("red", 2.5, 0.2),
    ]
    applyStrike(balls[0], Math.PI / 2, 2.4, -1, 0)
    const sim = simulate(balls, "white", { maxTime: 2.2, railsOnly: true })
    const hits = sim.events.filter((event) => event.type === "cushion" && event.ballId === "white")
    const hit = hits[0]
    const next = hits[1]?.t ?? 99
    const window = sim.samples.filter((sample) => hit && sample.t > hit.t + 0.05 && sample.t < Math.min(next - 0.02, hit.t + 1.2))
    const ys = window.map((sample) => sample.balls[0].y)
    const lowest = Math.min(...ys)
    const afterLow = ys.slice(ys.indexOf(lowest))
    const climbed = Math.max(...afterLow) - lowest
    expect(hit).toBeTruthy()
    // It keeps going down the cloth. The old reverse hooked it back up near the rail it had just left.
    expect(lowest).toBeLessThan(0.5)
    expect(climbed).toBeLessThan(0.08)
  })

  it("lets follow run along a cushion and draw check up", () => {
    const along = (follow: number) => {
      const balls = [
        restBall("white", 0.55, 0.34),
        restBall("yellow", 2.4, 1.1),
        restBall("red", 2.4, 0.25),
      ]
      applyStrike(balls[0], 0.55, 4.2, follow, 0)
      const sim = simulate(balls, "white", { maxTime: 1.2 })
      const hit = sim.events.find((event) => event.type === "cushion" && event.ballId === "white")
      const window = sim.samples.filter((sample) => hit && sample.t > hit.t + 0.02 && sample.t < hit.t + 0.14)
      const first = window[0]?.balls.find((ball) => ball.id === "white")
      const last = window[window.length - 1]?.balls.find((ball) => ball.id === "white")
      if (!first || !last) return 0
      return last.x - first.x
    }
    expect(along(1)).toBeGreaterThan(along(0) + 0.015)
    expect(along(-1)).toBeLessThan(along(0) - 0.015)
  })

  it("sends the cue ball on after a full hit with follow, and throws a cut with side", () => {
    const followShot = (follow: number) => {
      const balls = [
        restBall("white", 0.5, CENTER_Y),
        restBall("yellow", 2.4, 0.3),
        restBall("red", 1.15, CENTER_Y),
      ]
      applyStrike(balls[0], 0, 3.2, follow, 0)
      const sim = simulate(balls, "white", { maxTime: 1.3 })
      return Math.max(...sim.samples.map((sample) => sample.balls.find((ball) => ball.id === "white")?.x ?? 0))
    }
    expect(followShot(1)).toBeGreaterThan(followShot(0) + 0.12)

    const cut = (side: number) => {
      const balls = [
        restBall("white", 0.45, 0.5),
        restBall("yellow", 2.4, 0.25),
        restBall("red", 0.95, 0.56),
      ]
      applyStrike(balls[0], 0, 3.2, 0, side)
      const sim = simulate(balls, "white", { maxTime: 0.7 })
      return sim.balls.find((ball) => ball.id === "red")
    }
    const plain = cut(0)
    const english = cut(1)
    expect(plain && english).toBeTruthy()
    expect(Math.hypot((english?.x ?? 0) - (plain?.x ?? 0), (english?.y ?? 0) - (plain?.y ?? 0))).toBeGreaterThan(0.03)
  })

  it("keeps the same side english for the next cushion", () => {
    // A real cushion impulse used to flip a right tip into left english.
    const kept = shedSidespin(-135, -2.85)
    expect(kept).toBeLessThan(-100)
    expect(kept).toBeGreaterThan(-135)
    expect(shedSidespin(90, 2.1)).toBeGreaterThan(65)
    expect(shedSidespin(0, 2)).toBe(0)

    const shoot = (side: number) => {
      const balls = [
        restBall("white", 1.35, 0.42),
        restBall("yellow", 0.3, 0.2),
        restBall("red", 2.5, 0.25),
      ]
      applyStrike(balls[0], Math.atan2(1, 0.22), 4.6, 0, side)
      return simulate(balls, "white", { maxTime: 2.4, railsOnly: true })
    }
    const third = (side: number) => {
      const sim = shoot(side)
      const hit = sim.events.filter((event) => event.type === "cushion" && event.ballId === "white")[2]
      const near = sim.samples.find((sample) => hit && sample.t >= hit.t + 0.02)
      const far = sim.samples.find((sample) => hit && sample.t >= hit.t + 0.12)
      const a = near?.balls.find((ball) => ball.id === "white")
      const b = far?.balls.find((ball) => ball.id === "white")
      return (b?.x ?? 0) - (a?.x ?? 0)
    }
    // The third rail is the top rail again. Right english still throws toward -x.
    expect(third(1)).toBeLessThan(third(0) - 0.04)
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
