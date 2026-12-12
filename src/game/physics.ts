import {
  BALL_DIAMETER,
  BALL_RADIUS,
  GRAVITY,
  INERTIA,
  MAX_SIM_TIME,
  MU_BALL,
  MU_CUSHION,
  MU_ROLL,
  MU_SLIDE,
  REST_BALL,
  REST_CUSHION,
  ROLL_DRAG,
  SAMPLE_DT,
  SIM_DT,
  STOP_SPEED,
  TABLE_LENGTH,
  TABLE_WIDTH,
  clamp,
} from "./constants"
import type { BallId, BallState, Rail, SimEvent, SimResult, Sample } from "./types"

const RAILS: Rail[] = ["left", "right", "bottom", "top"]

export function restBall(id: BallId, x: number, y: number): BallState {
  return { id, x, y, vx: 0, vy: 0, wx: 0, wy: 0, wz: 0 }
}

export function cloneBall(ball: BallState): BallState {
  return { ...ball }
}

/**
 * Strike the cue ball.
 * `follow` +1 is maximum follow (top), -1 is maximum draw.
 * `side` +1 is right english, -1 is left english, from the shooter's view.
 */
export function applyStrike(
  ball: BallState,
  angle: number,
  speed: number,
  follow: number,
  side: number,
): void {
  const followAmt = clamp(follow, -1, 1)
  const sideAmt = clamp(side, -1, 1)
  // Right english throws the cue ball slightly to the shooter's left.
  const squirt = sideAmt * 0.012
  const ax = Math.cos(angle + squirt)
  const ay = Math.sin(angle + squirt)
  ball.vx = ax * speed
  ball.vy = ay * speed
  const R = BALL_RADIUS
  // A center hit leaves the ball sliding. Follow and draw add topspin or backspin on top of that.
  const extra = followAmt * speed * 1.7
  ball.wy = (extra * ax) / R
  ball.wx = -(extra * ay) / R
  // Positive wz is counter-clockwise from above: right english, so a head-on rail throws to the shooter's right.
  ball.wz = sideAmt * (speed / R) * 0.62
}

function normalOf(rail: Rail): { x: number; y: number } {
  switch (rail) {
    case "left":
      return { x: 1, y: 0 }
    case "right":
      return { x: -1, y: 0 }
    case "bottom":
      return { x: 0, y: 1 }
    case "top":
      return { x: 0, y: -1 }
  }
}

function partnerRails(rail: Rail): Rail[] {
  return rail === "left" || rail === "right" ? ["bottom", "top"] : ["left", "right"]
}

function applyCloth(ball: BallState, dt: number): void {
  const R = BALL_RADIUS
  const factor = 1 + (R * R) / INERTIA
  const slipX = ball.vx - R * ball.wy
  const slipY = ball.vy + R * ball.wx
  const slip = Math.hypot(slipX, slipY)
  if (slip > 0.004) {
    const a = Math.min(MU_SLIDE * GRAVITY, slip / (dt * factor))
    const Fx = (-slipX / slip) * a
    const Fy = (-slipY / slip) * a
    ball.vx += Fx * dt
    ball.vy += Fy * dt
    ball.wx += ((R * Fy) / INERTIA) * dt
    ball.wy += ((-R * Fx) / INERTIA) * dt
  } else {
    const speed = Math.hypot(ball.vx, ball.vy)
    if (speed > 0) {
      const drag = MU_ROLL * GRAVITY + ROLL_DRAG * speed
      const decel = Math.min(drag * dt, speed)
      ball.vx -= (ball.vx / speed) * decel
      ball.vy -= (ball.vy / speed) * decel
    }
    ball.wy = ball.vx / R
    ball.wx = -ball.vy / R
  }
  ball.wz *= Math.exp(-0.22 * dt)
}

function ballBallTime(a: BallState, b: BallState, maxDt: number): number | null {
  const rx = b.x - a.x
  const ry = b.y - a.y
  const vx = b.vx - a.vx
  const vy = b.vy - a.vy
  const dist2 = rx * rx + ry * ry
  const radius = BALL_DIAMETER
  const overlap = dist2 - radius * radius
  const vv = vx * vx + vy * vy
  const rv = rx * vx + ry * vy
  if (overlap < 1e-8) return rv < -1e-4 ? 0 : null
  if (vv < 1e-12 || rv >= 0) return null
  const disc = rv * rv - vv * overlap
  if (disc < 0) return null
  const t = (-rv - Math.sqrt(disc)) / vv
  if (t > maxDt) return null
  return t < 0 ? 0 : t
}

function railTime(ball: BallState, rail: Rail, maxDt: number): number | null {
  const limit =
    rail === "left" || rail === "bottom"
      ? BALL_RADIUS
      : rail === "right"
        ? TABLE_LENGTH - BALL_RADIUS
        : TABLE_WIDTH - BALL_RADIUS
  const pos = rail === "left" || rail === "right" ? ball.x : ball.y
  const vel = rail === "left" || rail === "right" ? ball.vx : ball.vy
  const inward = rail === "left" || rail === "bottom" ? 1 : -1
  const approaching = vel * inward < -0.01
  const outside = (limit - pos) * inward > 1e-5
  if (outside) return approaching || vel * inward <= 0 ? 0 : null
  if (!approaching) return null
  const t = (limit - pos) / vel
  if (t < 0 || t > maxDt) return null
  return t
}

function closeToRail(ball: BallState, rail: Rail): boolean {
  const slack = BALL_RADIUS * 1.35
  switch (rail) {
    case "left":
      return ball.x <= BALL_RADIUS + slack
    case "right":
      return ball.x >= TABLE_LENGTH - BALL_RADIUS - slack
    case "bottom":
      return ball.y <= BALL_RADIUS + slack
    case "top":
      return ball.y >= TABLE_WIDTH - BALL_RADIUS - slack
  }
}

function headingInto(ball: BallState, rail: Rail): boolean {
  const n = normalOf(rail)
  return ball.vx * n.x + ball.vy * n.y < -0.015
}

/**
 * Reflect off a cushion. Returns false when the ball is already leaving.
 * A ball that has already hit another ball rebounds shorter, so it does not
 * race back and strike the cue ball as if the shot had been a draw.
 */
function bounce(ball: BallState, rail: Rail, lively = true): boolean {
  const n = normalOf(rail)
  const vn = ball.vx * n.x + ball.vy * n.y
  if (vn >= -0.012) return false
  const R = BALL_RADIUS
  const rest = lively ? REST_CUSHION : 0.38
  const Jn = -(1 + rest) * vn
  const tx = -n.y
  const ty = n.x
  const rx = -n.x * R
  const ry = -n.y * R
  const vcx = ball.vx - ball.wz * ry
  const vcy = ball.vy + ball.wz * rx
  const vt = vcx * tx + vcy * ty
  const factor = 1 + (R * R) / INERTIA
  let Jt = -vt / factor
  const cap = MU_CUSHION * Math.abs(Jn)
  Jt = clamp(Jt, -cap, cap)
  ball.vx += Jn * n.x + Jt * tx
  ball.vy += Jn * n.y + Jt * ty
  ball.wz += (-R * Jt) / INERTIA
  // The roll that belonged to the incoming direction must not survive the bounce.
  // Left in place, it is backspin on the way out and drags the ball back off the cushion.
  ball.wy = ball.vx / R
  ball.wx = -ball.vy / R
  const skin = 0.0004
  if (rail === "left") ball.x = Math.max(ball.x, BALL_RADIUS + skin)
  if (rail === "right") ball.x = Math.min(ball.x, TABLE_LENGTH - BALL_RADIUS - skin)
  if (rail === "bottom") ball.y = Math.max(ball.y, BALL_RADIUS + skin)
  if (rail === "top") ball.y = Math.min(ball.y, TABLE_WIDTH - BALL_RADIUS - skin)
  return true
}

function resolveBalls(a: BallState, b: BallState): void {
  let nx = b.x - a.x
  let ny = b.y - a.y
  let dist = Math.hypot(nx, ny)
  if (dist < 1e-8) {
    nx = 1
    ny = 0
    dist = 1
  } else {
    nx /= dist
    ny /= dist
  }
  const overlap = BALL_DIAMETER - dist
  if (overlap > 0) {
    a.x -= nx * overlap * 0.5
    a.y -= ny * overlap * 0.5
    b.x += nx * overlap * 0.5
    b.y += ny * overlap * 0.5
  }
  const relN = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
  if (relN >= -0.001) return
  const Jn = (-(1 + REST_BALL) * relN) / 2
  const tx = -ny
  const ty = nx
  const relT = (b.vx - a.vx) * tx + (b.vy - a.vy) * ty
  const spinT = BALL_RADIUS * (a.wz + b.wz)
  const factor = 1 + (BALL_RADIUS * BALL_RADIUS) / INERTIA
  const Jt = clamp(-(relT - spinT) / (2 * factor), -MU_BALL * Jn, MU_BALL * Jn)
  const prevAx = a.vx
  const prevAy = a.vy
  const prevBx = b.vx
  const prevBy = b.vy
  a.vx -= Jn * nx + Jt * tx
  a.vy -= Jn * ny + Jt * ty
  b.vx += Jn * nx + Jt * tx
  b.vy += Jn * ny + Jt * ty
  const R = BALL_RADIUS
  a.wz += (nx * R * (-Jt * ty) - ny * R * (-Jt * tx)) / INERTIA
  b.wz += ((-nx) * R * (Jt * ty) - (-ny) * R * (Jt * tx)) / INERTIA
  reconcileSpin(a, prevAx, prevAy)
  reconcileSpin(b, prevBx, prevBy)
}

/**
 * Keep follow and draw, and drop the sideways roll that makes a ball swerve
 * after its direction changes. A nearly stopped ball keeps its spin so a
 * draw can still bring it back.
 */
function reconcileSpin(ball: BallState, prevVx: number, prevVy: number): void {
  const R = BALL_RADIUS
  const speed = Math.hypot(ball.vx, ball.vy)
  const prev = Math.hypot(prevVx, prevVy)
  const preferX = R * ball.wy
  const preferY = -R * ball.wx
  if (speed < 0.45 && prev > 0.15) {
    const tx = prevVx / prev
    const ty = prevVy / prev
    const along = preferX * tx + preferY * ty
    // A plain rolling hit may creep forward. A draw keeps its backspin.
    // Neither is allowed to turn into a long reverse run.
    const kept = along >= 0 ? clamp(along * 0.16, 0, 0.7) : clamp(along, -2.6, 0)
    ball.wy = (kept * tx) / R
    ball.wx = -(kept * ty) / R
    return
  }
  const prefer = Math.hypot(preferX, preferY)
  if (prefer < 0.2 || speed < 1e-4) return
  const align = (preferX * ball.vx + preferY * ball.vy) / (prefer * speed)
  if (align < 0.45) {
    ball.wy = ball.vx / R
    ball.wx = -ball.vy / R
    return
  }
  const forward = preferX * (ball.vx / speed) + preferY * (ball.vy / speed)
  const excess = clamp(forward - speed, -0.45, 0.8)
  const target = Math.max(0.05, speed + excess)
  ball.wy = (target * ball.vx) / (speed * R)
  ball.wx = -(target * ball.vy) / (speed * R)
}

function separate(balls: BallState[]): void {
  for (let i = 0; i < balls.length; i++) {
    for (let j = i + 1; j < balls.length; j++) {
      const a = balls[i]
      const b = balls[j]
      let nx = b.x - a.x
      let ny = b.y - a.y
      const dist = Math.hypot(nx, ny)
      if (dist >= BALL_DIAMETER || dist < 1e-9) continue
      const push = (BALL_DIAMETER - dist) / 2
      nx /= dist
      ny /= dist
      a.x -= nx * push
      a.y -= ny * push
      b.x += nx * push
      b.y += ny * push
    }
  }
}

function clampInside(ball: BallState): void {
  if (ball.x < BALL_RADIUS) {
    ball.x = BALL_RADIUS
    if (ball.vx < 0) ball.vx = 0
  } else if (ball.x > TABLE_LENGTH - BALL_RADIUS) {
    ball.x = TABLE_LENGTH - BALL_RADIUS
    if (ball.vx > 0) ball.vx = 0
  }
  if (ball.y < BALL_RADIUS) {
    ball.y = BALL_RADIUS
    if (ball.vy < 0) ball.vy = 0
  } else if (ball.y > TABLE_WIDTH - BALL_RADIUS) {
    ball.y = TABLE_WIDTH - BALL_RADIUS
    if (ball.vy > 0) ball.vy = 0
  }
}

function atRest(balls: BallState[]): boolean {
  return balls.every((ball) => {
    const speed = Math.hypot(ball.vx, ball.vy)
    const roll = Math.hypot(ball.wx, ball.wy) * BALL_RADIUS
    return speed < STOP_SPEED && roll < STOP_SPEED * 2 && Math.abs(ball.wz) < 4
  })
}

function thicknessOf(cue: BallState, other: BallState): number {
  const speed = Math.hypot(cue.vx, cue.vy)
  if (speed < 1e-4) return 1
  const tx = -cue.vy / speed
  const ty = cue.vx / speed
  const lateral = Math.abs((other.x - cue.x) * tx + (other.y - cue.y) * ty)
  return 1 - clamp(lateral / BALL_DIAMETER, 0, 1)
}

export interface SimulateOptions {
  maxTime?: number
  /** Stop once the cue ball has met both object balls. Used by the aim guide. */
  stopAfterSecondBall?: boolean
  dt?: number
  /** Ignore ball-ball contact. Used to trace a cushion path. */
  railsOnly?: boolean
}

export function simulate(
  initial: BallState[],
  cueId: BallId,
  options: SimulateOptions = {},
): SimResult {
  const balls = initial.map(cloneBall)
  const maxTime = options.maxTime ?? MAX_SIM_TIME
  const dtMax = options.dt ?? SIM_DT
  const events: SimEvent[] = []
  const samples: Sample[] = []
  let time = 0
  let cushionsBeforeSecond = 0
  let cushionHits = 0
  const ballsHit: BallId[] = []
  let thickness: number | null = null
  let secondReached = false
  let stagnant = 0
  const hasPlayed = new Set<BallId>()

  const remember = () => {
    samples.push({
      t: time,
      balls: balls.map((ball) => ({ id: ball.id, x: ball.x, y: ball.y })),
    })
  }
  remember()

  let steps = 0
  while (time < maxTime && steps < 24000) {
    steps++
    if (atRest(balls)) break

    let step = Math.min(dtMax, maxTime - time)
    type Hit =
      | { kind: "ball"; i: number; j: number; t: number }
      | { kind: "rail"; i: number; rail: Rail; t: number }
    let hit: Hit | null = null

    for (let i = 0; i < balls.length; i++) {
      if (!options.railsOnly) {
        for (let j = i + 1; j < balls.length; j++) {
          const t = ballBallTime(balls[i], balls[j], step)
          if (t !== null && (hit === null || t < hit.t)) hit = { kind: "ball", i, j, t }
        }
      }
      for (const rail of RAILS) {
        const t = railTime(balls[i], rail, step)
        if (t !== null && (hit === null || t < hit.t)) hit = { kind: "rail", i, rail, t }
      }
    }

    const advance = hit ? hit.t : step
    if (advance > 0) {
      for (const ball of balls) {
        ball.x += ball.vx * advance
        ball.y += ball.vy * advance
        applyCloth(ball, advance)
      }
      time += advance
    }

    if (hit?.kind === "ball") {
      const a = balls[hit.i]
      const b = balls[hit.j]
      const cue = a.id === cueId ? a : b.id === cueId ? b : null
      const other = cue == null ? null : cue === a ? b : a
      if (cue && other && thickness === null) thickness = thicknessOf(cue, other)
      resolveBalls(a, b)
      hasPlayed.add(a.id)
      hasPlayed.add(b.id)
      if (cue && other && !ballsHit.includes(other.id)) {
        ballsHit.push(other.id)
        events.push({
          t: time,
          type: "ball",
          ballId: other.id,
          speed: Math.hypot(cue.vx, cue.vy),
          cushionsBeforeSecond,
        })
        if (ballsHit.length >= 2) secondReached = true
      } else if (!cue) {
        events.push({
          t: time,
          type: "ball",
          speed: Math.hypot(a.vx, a.vy),
          cushionsBeforeSecond,
        })
      }
    } else if (hit?.kind === "rail") {
      const ball = balls[hit.i]
      const speed = Math.hypot(ball.vx, ball.vy)
      const primary = bounce(ball, hit.rail, !hasPlayed.has(ball.id))
      let added = primary ? 1 : 0
      if (primary) {
        for (const other of partnerRails(hit.rail)) {
          if (closeToRail(ball, other) && headingInto(ball, other)) {
            if (bounce(ball, other, !hasPlayed.has(ball.id))) added = 2
          }
        }
      }
      if (added > 0) {
        cushionHits += ball.id === cueId ? added : 0
        if (ball.id === cueId && !secondReached) cushionsBeforeSecond += added
        events.push({
          t: time,
          type: "cushion",
          ballId: ball.id,
          speed,
          cushionsBeforeSecond,
        })
      }
    }

    separate(balls)
    for (const ball of balls) clampInside(ball)

    if (advance < 1e-5) {
      stagnant++
      if (stagnant > 10) {
        separate(balls)
        for (const ball of balls) {
          clampInside(ball)
          // A grazed cushion used to zero anything under 0.2 m/s, which chopped the end of the roll.
          if (Math.hypot(ball.vx, ball.vy) < STOP_SPEED) {
            ball.vx = 0
            ball.vy = 0
            ball.wx = 0
            ball.wy = 0
          }
        }
        stagnant = 0
        time += dtMax
      }
    } else {
      stagnant = 0
    }

    const last = samples[samples.length - 1]
    if (time - last.t >= SAMPLE_DT - 1e-4) remember()

    if (options.stopAfterSecondBall && secondReached) break
  }

  for (const ball of balls) {
    ball.vx = 0
    ball.vy = 0
    ball.wx = 0
    ball.wy = 0
    ball.wz = 0
    clampInside(ball)
  }
  remember()

  return {
    samples,
    events,
    balls,
    scored: ballsHit.length >= 2 && cushionsBeforeSecond >= 3,
    cushionsBeforeSecond,
    cushionHits,
    ballsHit,
    thickness,
  }
}

export function sampleAt(sim: SimResult, time: number): { id: BallId; x: number; y: number }[] {
  const samples = sim.samples
  if (samples.length === 0) return []
  let index = 0
  while (index < samples.length - 1 && samples[index + 1].t < time) index++
  const from = samples[index]
  const to = samples[Math.min(index + 1, samples.length - 1)]
  const span = to.t - from.t
  const blend = span <= 1e-6 ? 1 : clamp((time - from.t) / span, 0, 1)
  return from.balls.map((ball, i) => ({
    id: ball.id,
    x: ball.x + (to.balls[i].x - ball.x) * blend,
    y: ball.y + (to.balls[i].y - ball.y) * blend,
  }))
}

export function cushionsVisibleAt(sim: SimResult, time: number): number {
  let cushions = 0
  for (const event of sim.events) {
    if (event.t > time + 1e-4) break
    if (event.type === "cushion") cushions = event.cushionsBeforeSecond
  }
  return cushions
}
