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
  ROLL_DRAG,
  cushionRestitution,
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
  // Right english squirts the cue ball slightly to the shooter's left.
  // The shooter's right, perpendicular to the shot, is (-sin angle, cos angle).
  const squirt = -sideAmt * 0.012
  const ax = Math.cos(angle + squirt)
  const ay = Math.sin(angle + squirt)
  ball.vx = ax * speed
  ball.vy = ay * speed
  const R = BALL_RADIUS
  // A center hit leaves the ball sliding. Follow and draw add topspin or backspin on top of that.
  const extra = followAmt * speed * 2.05
  ball.wy = (extra * ax) / R
  ball.wx = -(extra * ay) / R
  // Negative wz is right english: the right side of the ball is spinning forward,
  // so a cushion throws the rebound to the shooter's right.
  ball.wz = -sideAmt * (speed / R) * 0.95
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
    // A ball that has nearly stopped while still spinning is the draw or follow
    // after a full hit. The cloth grabs there, so the cue ball comes back or
    // runs on instead of sitting. A ball that is still running keeps the
    // ordinary sliding friction.
    const speedNow = Math.hypot(ball.vx, ball.vy)
    const grabbing = speedNow < 0.32 && slip > 2.1
    const mu = grabbing ? 0.46 : MU_SLIDE
    const a = Math.min(mu * GRAVITY, slip / (dt * factor))
    const Fx = (-slipX / slip) * a
    const Fy = (-slipY / slip) * a
    ball.vx += Fx * dt
    ball.vy += Fy * dt
    ball.wx += ((R * Fy) / INERTIA) * dt
    ball.wy += ((-R * Fx) / INERTIA) * dt
    // Overspin can turn into forward speed. A ball that is still running
    // only slows down; the grab that restarts a stopped draw or follow stays.
    const sped = Math.hypot(ball.vx, ball.vy)
    if (!grabbing && sped > speedNow && speedNow > 1e-6) {
      const scale = speedNow / sped
      ball.vx *= scale
      ball.vy *= scale
    }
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

/** Speed the cloth spin is trying to roll at, along the ball's current heading. */
function spinAlong(ball: BallState): number {
  const speed = Math.hypot(ball.vx, ball.vy)
  if (speed < 1e-4) return 0
  const preferX = BALL_RADIUS * ball.wy
  const preferY = -BALL_RADIUS * ball.wx
  return (preferX * ball.vx + preferY * ball.vy) / speed
}

/**
 * A cushion's throw is stronger than the rubber's real grip. Putting that whole
 * impulse back into the spin used to reverse it, so the next cushion threw the
 * other way. Each rail takes some english and leaves the sign the player chose.
 */
export function shedSidespin(wz: number, tangentImpulse: number): number {
  const shed = Math.min(Math.abs(wz) * 0.22, Math.abs((BALL_RADIUS * tangentImpulse) / INERTIA))
  return wz - Math.sign(wz) * shed
}

function setSpinAlong(ball: BallState, along: number, dirX: number, dirY: number): void {
  const span = Math.hypot(dirX, dirY)
  if (span < 1e-4) {
    ball.wx = 0
    ball.wy = 0
    return
  }
  ball.wy = (along * dirX) / (span * BALL_RADIUS)
  ball.wx = -(along * dirY) / (span * BALL_RADIUS)
}

/**
 * Reflect off a cushion. Returns false when the ball is already leaving.
 * Sidespin throws the rebound. Extra follow runs along the cushion, and
 * backspin checks it. A plain slide is left alone so it does not check.
 */
function bounce(ball: BallState, rail: Rail): boolean {
  const n = normalOf(rail)
  const vn = ball.vx * n.x + ball.vy * n.y
  if (vn >= -0.012) return false
  const speedIn = Math.hypot(ball.vx, ball.vy)
  const alongIn = spinAlong(ball)
  const R = BALL_RADIUS
  const Jn = -(1 + cushionRestitution(vn)) * vn
  const tx = -n.y
  const ty = n.x
  const rx = -n.x * R
  const ry = -n.y * R
  const vtCenter = ball.vx * tx + ball.vy * ty
  const vtSpin = -ball.wz * ry * tx + ball.wz * rx * ty
  const factor = 1 + (R * R) / INERTIA
  const slideCap = MU_CUSHION * Math.abs(Jn)
  const JtSlide = clamp(-vtCenter / factor, -slideCap, slideCap)
  const JtEnglish = clamp((-vtSpin * 2.4) / factor, -0.62 * Math.abs(Jn), 0.62 * Math.abs(Jn))
  const Jt = JtSlide + JtEnglish
  ball.vx += Jn * n.x + Jt * tx
  ball.vy += Jn * n.y + Jt * ty
  ball.wz = shedSidespin(ball.wz, JtEnglish)
  const gear = alongIn < -0.05 ? alongIn : Math.max(0, alongIn - speedIn * 0.85)
  if (Math.abs(vtCenter) > 0.2 && Math.abs(gear) > 0.05) {
    const push = clamp(gear * 0.34, -0.72, 1.05) * Math.sign(vtCenter)
    ball.vx += tx * push
    ball.vy += ty * push
  } else if (Math.abs(vtCenter) <= 0.2 && gear < -0.2) {
    const normalOut = ball.vx * n.x + ball.vy * n.y
    const cut = clamp(-gear * 0.06, 0, normalOut * 0.28)
    ball.vx -= n.x * cut
    ball.vy -= n.y * cut
  }
  // Spin may change the angle. It does not raise the speed. Every rail gives some back.
  limitSpeed(ball, speedIn * 0.92)
  // Reverse spin can shorten a running angle. It does not turn the ball around:
  // the rebound keeps most of the speed it had along the cushion.
  preserveTravel(ball, tx, ty, vtCenter, speedIn)
  const speedOut = Math.hypot(ball.vx, ball.vy)
  // A cushion keeps a little of the reverse, slower than the rebound itself.
  // Storing the whole draw as a backward roll made the ball hook back at once.
  // Follow is not stored above the outgoing speed, or the cloth would speed the ball up.
  // A plain slide becomes ordinary roll.
  let kept = speedOut
  if (alongIn < -0.08) kept = clamp(alongIn * 0.18, -speedOut * 0.28, 0)
  setSpinAlong(ball, kept, ball.vx, ball.vy)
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
  const throwV = clamp((a.wz - b.wz) * BALL_RADIUS * 0.2, -0.9, 0.9)
  a.vx -= tx * throwV
  a.vy -= ty * throwV
  b.vx += tx * throwV
  b.vy += ty * throwV
  const R = BALL_RADIUS
  a.wz += (nx * R * (-Jt * ty) - ny * R * (-Jt * tx)) / INERTIA
  b.wz += ((-nx) * R * (Jt * ty) - (-ny) * R * (Jt * tx)) / INERTIA
  // The hit does not wipe follow or draw. Hand part of that spin to the
  // cloth immediately, along the line the ball was traveling, so a full hit
  // runs on or comes back before anything else gets in the way.
  releaseFollow(a, prevAx, prevAy)
  releaseFollow(b, prevBx, prevBy)
  // A moving ball leaves a collision slower than it arrived. A ball that was
  // sitting can still be sent away.
  const prevA = Math.hypot(prevAx, prevAy)
  const prevB = Math.hypot(prevBx, prevBy)
  if (prevA > 0.35) limitSpeed(a, prevA * 0.96)
  if (prevB > 0.35) limitSpeed(b, prevB * 0.96)
}

/**
 * A ball that was running along a cushion still leaves that way.
 * A reverse tip may shorten the tangent. If it would flip the ball around, the rebound keeps some of that forward speed.
 * A ball sent mostly into the rail is left alone, so a square hit can still throw sideways.
 */
function preserveTravel(ball: BallState, tx: number, ty: number, vtIn: number, speedIn: number): void {
  const vnIn = Math.sqrt(Math.max(0, speedIn * speedIn - vtIn * vtIn))
  if (Math.abs(vtIn) < 0.5 || Math.abs(vtIn) < vnIn * 0.55) return
  const vtOut = ball.vx * tx + ball.vy * ty
  // A smaller angle in the same direction is a real check. Only a flipped tangent is pulled back.
  if (vtOut * vtIn > 0) return
  const floor = Math.abs(vtIn) * 0.38
  const target = Math.sign(vtIn) * floor
  const fix = target - vtOut
  ball.vx += tx * fix
  ball.vy += ty * fix
}

function limitSpeed(ball: BallState, maxSpeed: number): void {
  const speed = Math.hypot(ball.vx, ball.vy)
  if (speed <= maxSpeed || speed < 1e-8) return
  const scale = maxSpeed / speed
  ball.vx *= scale
  ball.vy *= scale
}

function releaseFollow(ball: BallState, prevVx: number, prevVy: number): void {
  const prev = Math.hypot(prevVx, prevVy)
  if (prev < 0.45) return
  const along = (BALL_RADIUS * ball.wy * prevVx - BALL_RADIUS * ball.wx * prevVy) / prev
  const grip = prev * 0.5
  if (along > grip + 0.4) {
    const kick = clamp((along - grip) * 0.18, 0, 1.5)
    ball.vx += (prevVx / prev) * kick
    ball.vy += (prevVy / prev) * kick
    return
  }
  if (along < -0.55) {
    const kick = clamp(-along * 0.18, 0, 1.55)
    ball.vx -= (prevVx / prev) * kick
    ball.vy -= (prevVy / prev) * kick
  }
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

  const remember = () => {
    samples.push({
      t: time,
      balls: balls.map((ball) => ({ id: ball.id, x: ball.x, y: ball.y, wx: ball.wx, wy: ball.wy, wz: ball.wz })),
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
      if (cue && other && !ballsHit.includes(other.id)) {
        ballsHit.push(other.id)
        events.push({
          t: time,
          type: "ball",
          ballId: other.id,
          speed: Math.hypot(cue.vx, cue.vy),
          cushionsBeforeSecond,
          x: cue.x,
          y: cue.y,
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
      const primary = bounce(ball, hit.rail)
      let added = primary ? 1 : 0
      if (primary) {
        for (const other of partnerRails(hit.rail)) {
          if (closeToRail(ball, other) && headingInto(ball, other)) {
            if (bounce(ball, other)) added = 2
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

export function sampleAt(sim: SimResult, time: number): { id: BallId; x: number; y: number; wx: number; wy: number; wz: number }[] {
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
    wx: ball.wx + (to.balls[i].wx - ball.wx) * blend,
    wy: ball.wy + (to.balls[i].wy - ball.wy) * blend,
    wz: ball.wz + (to.balls[i].wz - ball.wz) * blend,
  }))
}

/** The cue ball's path, ending where it first meets another ball. */
export function cuePathUntilBall(sim: SimResult, cueId: BallId): { id: BallId; x: number; y: number }[] {
  const contact = sim.events.find((event) => event.type === "ball" && event.x !== undefined && event.ballId !== cueId)
  const until = contact?.t ?? 3.5
  const points = sim.samples
    .filter((sample) => sample.t <= until + 1e-4)
    .map((sample) => sample.balls.find((ball) => ball.id === cueId))
    .filter((ball): ball is { id: BallId; x: number; y: number; wx: number; wy: number; wz: number } => Boolean(ball))
    .map(({ id, x, y }) => ({ id, x, y }))
  if (contact?.x !== undefined && contact.y !== undefined) {
    const last = points[points.length - 1]
    if (!last || Math.hypot(last.x - contact.x, last.y - contact.y) > 0.008) {
      points.push({ id: cueId, x: contact.x, y: contact.y })
    }
  }
  return points
}

export function cushionsVisibleAt(sim: SimResult, time: number): number {
  let cushions = 0
  for (const event of sim.events) {
    if (event.t > time + 1e-4) break
    if (event.type === "cushion") cushions = event.cushionsBeforeSecond
  }
  return cushions
}
