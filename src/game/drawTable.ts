import { BALL_DIAMETER, BALL_RADIUS, HEAD_X, TABLE_LENGTH, TABLE_WIDTH } from "./constants"
import type { BallId } from "./types"

export type TableOrientation = "portrait" | "landscape"

export interface TableLayout {
  orientation: TableOrientation
  rail: number
  feltX: number
  feltY: number
  feltW: number
  feltH: number
  width: number
  height: number
}

export interface DrawBall {
  id: BallId
  x: number
  y: number
  wx?: number
  wy?: number
  wz?: number
}

export interface DrawState {
  balls: DrawBall[]
  cueId: BallId
  aimAngle: number
  power: number
  showCue: boolean
  placing: boolean
  guide: DrawBall[] | null
  cushions: number | null
  side: number
  /** Topspin is positive, draw is negative. The loupe marks this on the ghost. */
  follow?: number
  /** How far the cue is drawn back, in meters. Zero rests the tip against the ball. */
  cueBack?: number
  orientation?: TableOrientation
  /** Orbit of the 3D camera. The loupe uses it so left and right match the table. */
  viewAzimuth?: number
  /** Flat portrait table. The loupe then matches that picture, not the 3D camera. */
  flat?: boolean
}

const VISUAL_SCALE = 1.38

const BALL_TINT: Record<BallId, [string, string, string]> = {
  white: ["#fffdf8", "#f3efe6", "#c4bbae"],
  yellow: ["#ffd56a", "#f0a024", "#b86a0c"],
  red: ["#ff6d66", "#e03632", "#8d1c1a"],
}

const stripePose = new Map<BallId, { roll: number; side: number; at: number }>()

/** Turn the marks with the ball's spin, once per timestamp so the loupe does not double it. */
function stripeAngles(ball: DrawBall): { roll: number; side: number } {
  const now = performance.now()
  const prev = stripePose.get(ball.id) ?? { roll: 0, side: 0, at: now }
  if (now === prev.at) return prev
  const dt = Math.min(0.05, Math.max(0, (now - prev.at) / 1000))
  const next = {
    roll: prev.roll + Math.hypot(ball.wx ?? 0, ball.wy ?? 0) * dt,
    side: prev.side + (ball.wz ?? 0) * dt,
    at: now,
  }
  stripePose.set(ball.id, next)
  return next
}

/** Two short strokes, one across and one upright, so the spin can be seen. */
function paintStripe(ctx: CanvasRenderingContext2D, radius: number, ball: DrawBall): void {
  const pose = stripeAngles(ball)
  ctx.save()
  ctx.beginPath()
  ctx.arc(0, 0, radius, 0, Math.PI * 2)
  ctx.clip()
  ctx.rotate(-pose.side)
  const offset = Math.sin(pose.roll) * radius * 0.42
  const shift = Math.cos(pose.roll) * radius * 0.12
  const thick = Math.max(1.2, radius * 0.16)
  ctx.fillStyle = "#161616"
  ctx.fillRect(shift - radius * 0.34, offset - thick / 2, radius * 0.46, thick)
  ctx.fillRect(shift + radius * 0.08, offset - radius * 0.28, thick, radius * 0.4)
  ctx.beginPath()
  ctx.arc(shift - radius * 0.22, offset - radius * 0.22, radius * 0.09, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

let grain: HTMLCanvasElement | null = null

function clothGrain(): HTMLCanvasElement | null {
  if (grain) return grain
  if (typeof document === "undefined") return null
  const canvas = document.createElement("canvas")
  canvas.width = 180
  canvas.height = 180
  const ctx = canvas.getContext("2d")
  if (!ctx) return null
  const image = ctx.createImageData(180, 180)
  for (let i = 0; i < image.data.length; i += 4) {
    const shade = 160 + Math.random() * 90
    image.data[i] = shade
    image.data[i + 1] = shade
    image.data[i + 2] = shade
    image.data[i + 3] = 26
  }
  ctx.putImageData(image, 0, 0)
  grain = canvas
  return grain
}

function railFor(span: number): number {
  return Math.min(34, Math.max(14, span * 0.045))
}

export function computeLayout(width: number, orientation: TableOrientation = "landscape"): TableLayout {
  const safe = Math.max(280, width)
  const rail = railFor(safe)
  if (orientation === "portrait") {
    const feltW = safe - rail * 2
    const feltH = feltW * (TABLE_LENGTH / TABLE_WIDTH)
    return {
      orientation,
      rail,
      feltX: rail,
      feltY: rail,
      feltW,
      feltH,
      width: safe,
      height: feltH + rail * 2,
    }
  }
  const feltW = safe - rail * 2
  const feltH = feltW * (TABLE_WIDTH / TABLE_LENGTH)
  return {
    orientation,
    rail,
    feltX: rail,
    feltY: rail,
    feltW,
    feltH,
    width: safe,
    height: feltH + rail * 2,
  }
}

/** Fit the table inside a box. A tall box, or a forced portrait, stands the table up with the head cushion at the bottom. */
export function fitLayout(maxWidth: number, maxHeight: number, orientation?: TableOrientation): TableLayout {
  const width = Math.max(160, maxWidth)
  const height = Math.max(160, maxHeight)
  const portrait = orientation ? orientation === "portrait" : height > width * 1.08
  const rail = railFor(Math.min(width, height))
  if (portrait) {
    let feltW = width - rail * 2
    let feltH = feltW * (TABLE_LENGTH / TABLE_WIDTH)
    if (feltH > height - rail * 2) {
      feltH = height - rail * 2
      feltW = feltH * (TABLE_WIDTH / TABLE_LENGTH)
    }
    return {
      orientation: "portrait",
      rail,
      feltX: rail,
      feltY: rail,
      feltW,
      feltH,
      width: feltW + rail * 2,
      height: feltH + rail * 2,
    }
  }
  let feltW = width - rail * 2
  let feltH = feltW * (TABLE_WIDTH / TABLE_LENGTH)
  if (feltH > height - rail * 2) {
    feltH = height - rail * 2
    feltW = feltH * (TABLE_LENGTH / TABLE_WIDTH)
  }
  return {
    orientation: "landscape",
    rail,
    feltX: rail,
    feltY: rail,
    feltW,
    feltH,
    width: feltW + rail * 2,
    height: feltH + rail * 2,
  }
}

export function canvasFromPhys(layout: TableLayout, x: number, y: number): { px: number; py: number } {
  if (layout.orientation === "portrait") {
    // Head at the bottom, same left and right as the 3D view from the head: screen-right is decreasing y.
    return {
      px: layout.feltX + (1 - y / TABLE_WIDTH) * layout.feltW,
      py: layout.feltY + (x / TABLE_LENGTH) * layout.feltH,
    }
  }
  return {
    px: layout.feltX + (x / TABLE_LENGTH) * layout.feltW,
    py: layout.feltY + (1 - y / TABLE_WIDTH) * layout.feltH,
  }
}

export function physFromCanvas(layout: TableLayout, px: number, py: number): { x: number; y: number } {
  if (layout.orientation === "portrait") {
    return {
      x: ((py - layout.feltY) / layout.feltH) * TABLE_LENGTH,
      y: (1 - (px - layout.feltX) / layout.feltW) * TABLE_WIDTH,
    }
  }
  return {
    x: ((px - layout.feltX) / layout.feltW) * TABLE_LENGTH,
    y: (1 - (py - layout.feltY) / layout.feltH) * TABLE_WIDTH,
  }
}

/** Shot direction in canvas pixels, y down. */
export function aimOnCanvas(layout: TableLayout, angle: number): { x: number; y: number } {
  const ax = Math.cos(angle)
  const ay = Math.sin(angle)
  if (layout.orientation === "portrait") return { x: -ay, y: ax }
  return { x: ax, y: -ay }
}

function pixelsPerMeter(layout: TableLayout): number {
  return layout.orientation === "portrait" ? layout.feltH / TABLE_LENGTH : layout.feltW / TABLE_LENGTH
}

function round(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

function diamond(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  ctx.beginPath()
  ctx.moveTo(x, y - size)
  ctx.lineTo(x + size * 0.72, y)
  ctx.lineTo(x, y + size)
  ctx.lineTo(x - size * 0.72, y)
  ctx.closePath()
  ctx.fill()
}

function drawWorld(ctx: CanvasRenderingContext2D, layout: TableLayout, state: DrawState, ballsScale: number): void {
  const { feltX, feltY, feltW, feltH, rail, width, height } = layout
  ctx.save()
  round(ctx, 3, 5, width - 6, height - 6, 18)
  ctx.fillStyle = "rgba(0,0,0,0.35)"
  ctx.filter = "blur(8px)"
  ctx.fill()
  ctx.filter = "none"
  ctx.restore()

  const wood = ctx.createLinearGradient(0, 0, 0, height)
  wood.addColorStop(0, "#8d5a34")
  wood.addColorStop(0.18, "#5a321c")
  wood.addColorStop(0.5, "#3a2014")
  wood.addColorStop(0.82, "#6b4124")
  wood.addColorStop(1, "#2a170f")
  round(ctx, 0, 0, width, height, 16)
  ctx.fillStyle = wood
  ctx.fill()

  ctx.save()
  round(ctx, 0, 0, width, height, 16)
  ctx.clip()
  ctx.strokeStyle = "rgba(255, 226, 186, 0.18)"
  ctx.lineWidth = 2
  ctx.strokeRect(rail * 0.45, rail * 0.45, width - rail * 0.9, height - rail * 0.9)
  const diamondSize = Math.max(3.5, rail * 0.16)
  ctx.fillStyle = "#f3e6cf"
  const longAcross = layout.orientation === "portrait"
  const longCount = longAcross ? 3 : 7
  const shortCount = longAcross ? 7 : 3
  for (let i = 1; i <= longCount; i++) {
    const x = feltX + (i / (longCount + 1)) * feltW
    diamond(ctx, x, rail * 0.48, diamondSize)
    diamond(ctx, x, height - rail * 0.48, diamondSize)
  }
  for (let i = 1; i <= shortCount; i++) {
    const y = feltY + (i / (shortCount + 1)) * feltH
    diamond(ctx, rail * 0.48, y, diamondSize)
    diamond(ctx, width - rail * 0.48, y, diamondSize)
  }
  ctx.restore()

  round(ctx, feltX, feltY, feltW, feltH, 4)
  const felt = ctx.createRadialGradient(
    feltX + feltW * 0.5,
    feltY + feltH * 0.42,
    feltW * 0.1,
    feltX + feltW * 0.5,
    feltY + feltH * 0.5,
    feltW * 0.72,
  )
  felt.addColorStop(0, "#1f8a52")
  felt.addColorStop(0.55, "#147244")
  felt.addColorStop(1, "#0c4e30")
  ctx.fillStyle = felt
  ctx.fill()

  const noise = clothGrain()
  if (noise) {
    ctx.save()
    round(ctx, feltX, feltY, feltW, feltH, 4)
    ctx.clip()
    ctx.globalAlpha = 0.35
    ctx.drawImage(noise, feltX, feltY, feltW, feltH)
    ctx.restore()
  }

  const headLine = canvasFromPhys(layout, HEAD_X, 0)
  if (state.placing) {
    ctx.save()
    ctx.beginPath()
    if (layout.orientation === "portrait") {
      ctx.rect(feltX, headLine.py, feltW, feltY + feltH - headLine.py)
    } else {
      ctx.rect(headLine.px, feltY, feltX + feltW - headLine.px, feltH)
    }
    ctx.clip()
    ctx.fillStyle = "rgba(255, 236, 200, 0.08)"
    ctx.fillRect(feltX, feltY, feltW, feltH)
    ctx.restore()
  }

  ctx.strokeStyle = "rgba(244, 236, 220, 0.35)"
  ctx.lineWidth = 1
  ctx.beginPath()
  if (layout.orientation === "portrait") {
    ctx.moveTo(feltX + 6, headLine.py)
    ctx.lineTo(feltX + feltW - 6, headLine.py)
  } else {
    ctx.moveTo(headLine.px, feltY + 6)
    ctx.lineTo(headLine.px, feltY + feltH - 6)
  }
  ctx.stroke()

  for (const spotX of [TABLE_LENGTH * 0.25, TABLE_LENGTH * 0.5, TABLE_LENGTH * 0.75]) {
    const spot = canvasFromPhys(layout, spotX, TABLE_WIDTH / 2)
    ctx.beginPath()
    ctx.arc(spot.px, spot.py, 2.4, 0, Math.PI * 2)
    ctx.fillStyle = "rgba(244, 236, 220, 0.45)"
    ctx.fill()
  }

  ctx.strokeStyle = "rgba(255, 244, 220, 0.28)"
  ctx.lineWidth = 2
  ctx.strokeRect(feltX + 1, feltY + 1, feltW - 2, feltH - 2)

  if (state.guide && state.guide.length > 1) {
    ctx.save()
    ctx.beginPath()
    state.guide.forEach((point, index) => {
      const p = canvasFromPhys(layout, point.x, point.y)
      if (index === 0) ctx.moveTo(p.px, p.py)
      else ctx.lineTo(p.px, p.py)
    })
    ctx.strokeStyle = "rgba(244, 214, 150, 0.85)"
    ctx.lineWidth = 1.5
    ctx.setLineDash([5, 7])
    ctx.stroke()
    ctx.restore()
  }

  const order: BallId[] = ["red", "yellow", "white"]
  for (const id of order) {
    const ball = state.balls.find((item) => item.id === id)
    if (ball) drawBall(ctx, layout, ball, ballsScale, state)
  }

  if (state.showCue) {
    const cue = state.balls.find((ball) => ball.id === state.cueId)
    if (cue) drawCue(ctx, layout, cue, state, ballsScale)
  }

  if (state.cushions !== null && state.cushions > 0) {
    const label = String(state.cushions)
    ctx.save()
    ctx.font = "600 28px Georgia, serif"
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    const x = feltX + feltW / 2
    const y = feltY + 28
    ctx.fillStyle = "rgba(12, 40, 28, 0.55)"
    round(ctx, x - 22, y - 18, 44, 36, 12)
    ctx.fill()
    ctx.fillStyle = "#f6edd8"
    ctx.fillText(label, x, y + 1)
    ctx.restore()
  }
}

function drawBall(
  ctx: CanvasRenderingContext2D,
  layout: TableLayout,
  ball: DrawBall,
  scale: number,
  state: DrawState,
): void {
  const { px, py } = canvasFromPhys(layout, ball.x, ball.y)
  const radius = BALL_RADIUS * scale * pixelsPerMeter(layout)
  ctx.save()
  ctx.translate(px, py)
  ctx.fillStyle = "rgba(0,0,0,0.28)"
  ctx.beginPath()
  ctx.ellipse(1.5, radius * 0.72, radius * 0.85, radius * 0.38, 0, 0, Math.PI * 2)
  ctx.fill()

  const palette = BALL_TINT[ball.id]
  const body = ctx.createRadialGradient(-radius * 0.35, -radius * 0.4, radius * 0.15, 0, 0, radius)
  body.addColorStop(0, palette[0])
  body.addColorStop(0.55, palette[1])
  body.addColorStop(1, palette[2])
  ctx.beginPath()
  ctx.arc(0, 0, radius, 0, Math.PI * 2)
  ctx.fillStyle = body
  ctx.fill()
  paintStripe(ctx, radius, ball)
  ctx.beginPath()
  ctx.arc(-radius * 0.32, -radius * 0.36, radius * 0.18, 0, Math.PI * 2)
  ctx.fillStyle = "rgba(255,255,255,0.7)"
  ctx.fill()

  if (ball.id === state.cueId && state.showCue && Math.abs(state.side) > 0.04) {
    const aim = aimOnCanvas(layout, state.aimAngle)
    const rx = -aim.y
    const ry = aim.x
    ctx.beginPath()
    ctx.arc(rx * state.side * radius * 0.55, ry * state.side * radius * 0.55, Math.max(1.5, radius * 0.16), 0, Math.PI * 2)
    ctx.fillStyle = "#8d1d1a"
    ctx.fill()
  }
  ctx.restore()
}

function roomBehind(x: number, y: number, dx: number, dy: number, width: number, height: number): number {
  const margin = 3
  let limit = Number.POSITIVE_INFINITY
  if (dx > 0) limit = Math.min(limit, (width - margin - x) / dx)
  else if (dx < 0) limit = Math.min(limit, (margin - x) / dx)
  if (dy > 0) limit = Math.min(limit, (height - margin - y) / dy)
  else if (dy < 0) limit = Math.min(limit, (margin - y) / dy)
  return Number.isFinite(limit) ? Math.max(0, limit) : 0
}

function drawCue(
  ctx: CanvasRenderingContext2D,
  layout: TableLayout,
  ball: DrawBall,
  state: DrawState,
  scale: number,
): void {
  const { px, py } = canvasFromPhys(layout, ball.x, ball.y)
  const radius = BALL_RADIUS * scale * pixelsPerMeter(layout)
  const aim = aimOnCanvas(layout, state.aimAngle)
  const span = Math.hypot(aim.x, aim.y) || 1
  const dirx = aim.x / span
  const diry = aim.y / span
  const pullPx = (state.cueBack ?? 0) * pixelsPerMeter(layout)
  const available = roomBehind(px, py, -dirx, -diry, layout.width, layout.height)
  const minShaft = 36
  let gap = radius + 3 + pullPx
  if (gap + minShaft > available) gap = Math.max(radius * 0.2, available - minShaft)
  gap = Math.max(-radius * 0.35, gap)
  const length = Math.max(18, Math.min(168, available - gap))
  const tipX = px - dirx * gap
  const tipY = py - diry * gap
  const endX = tipX - dirx * length
  const endY = tipY - diry * length
  const nx = -diry
  const ny = dirx
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(tipX + nx * 1.5, tipY + ny * 1.5)
  ctx.lineTo(endX + nx * 4.4, endY + ny * 4.4)
  ctx.lineTo(endX - nx * 4.4, endY - ny * 4.4)
  ctx.lineTo(tipX - nx * 1.5, tipY - ny * 1.5)
  ctx.closePath()
  const wood = ctx.createLinearGradient(tipX, tipY, endX, endY)
  wood.addColorStop(0, "#f4efe4")
  wood.addColorStop(0.08, "#d7c4a4")
  wood.addColorStop(0.2, "#c9843a")
  wood.addColorStop(1, "#6a3d22")
  ctx.fillStyle = wood
  ctx.fill()
  ctx.beginPath()
  ctx.arc(tipX, tipY, 3.2, 0, Math.PI * 2)
  ctx.fillStyle = "#f7f1e6"
  ctx.fill()
  ctx.beginPath()
  ctx.arc(tipX, tipY, 3.2, 0, Math.PI * 2)
  ctx.strokeStyle = "#2a2118"
  ctx.lineWidth = 1.2
  ctx.stroke()
  ctx.restore()
}

/**
 * The object ball the cue is looking at. A ball on the aim line wins, and a
 * near miss still counts so the thickness can be opened up from a haircut.
 */
export function ballInAim(balls: DrawBall[], cueId: BallId, angle: number): DrawBall | null {
  const cue = balls.find((ball) => ball.id === cueId)
  if (!cue) return null
  const ax = Math.cos(angle)
  const ay = Math.sin(angle)
  let best: { ball: DrawBall; along: number; lateral: number } | null = null
  for (const ball of balls) {
    if (ball.id === cueId) continue
    const dx = ball.x - cue.x
    const dy = ball.y - cue.y
    const along = dx * ax + dy * ay
    if (along < BALL_DIAMETER * 0.4) continue
    const lateral = Math.abs(-ay * dx + ax * dy)
    if (lateral > BALL_DIAMETER * 1.75) continue
    if (!best) {
      best = { ball, along, lateral }
      continue
    }
    const bestHit = best.lateral <= BALL_DIAMETER
    const hit = lateral <= BALL_DIAMETER
    const nearerHit = hit && (!bestHit || along < best.along)
    const nearerMiss = !hit && !bestHit && (lateral < best.lateral - 0.001 || (Math.abs(lateral - best.lateral) <= 0.001 && along < best.along))
    if (nearerHit || nearerMiss) best = { ball, along, lateral }
  }
  return best?.ball ?? null
}

/** Where the cue ball sits on the aim line when it meets, or lines up with, the target. */
function ghostOnAim(cue: DrawBall, target: DrawBall, angle: number): { x: number; y: number } | null {
  const ax = Math.cos(angle)
  const ay = Math.sin(angle)
  const dx = target.x - cue.x
  const dy = target.y - cue.y
  const along = dx * ax + dy * ay
  const lateral = -ay * dx + ax * dy
  if (Math.abs(lateral) >= BALL_DIAMETER) {
    return { x: cue.x + ax * along, y: cue.y + ay * along }
  }
  const gap = Math.sqrt(BALL_DIAMETER * BALL_DIAMETER - lateral * lateral)
  const travel = along - gap
  if (travel < BALL_RADIUS * 0.2) return null
  return { x: cue.x + ax * travel, y: cue.y + ay * travel }
}

/**
 * Screen axes of the 3D camera, in table coordinates.
 * At the default view the camera sits at the head, and the shooter's right is
 * decreasing y. The old portrait map pointed the other way, which swapped the loupe.
 */
export function cameraAxes(azimuth: number): { rightX: number; rightY: number; forwardX: number; forwardY: number } {
  return {
    rightX: Math.cos(azimuth),
    rightY: -Math.sin(azimuth),
    forwardX: -Math.sin(azimuth),
    forwardY: -Math.cos(azimuth),
  }
}

/** A table point in the loupe. The flat table uses the head-on view, so its right matches the 3D camera. */
export function loupeScreen(
  azimuth: number,
  flat: boolean,
  focusX: number,
  focusY: number,
  x: number,
  y: number,
  zoom: number,
  size: number,
): { px: number; py: number } {
  return loupePoint(flat ? Math.PI / 2 : azimuth, focusX, focusY, x, y, zoom, size)
}

/** A table point in the loupe. Forward on the cloth is up the circle. */
export function loupePoint(
  azimuth: number,
  focusX: number,
  focusY: number,
  x: number,
  y: number,
  zoom: number,
  size: number,
): { px: number; py: number } {
  const axes = cameraAxes(azimuth)
  const dx = x - focusX
  const dy = y - focusY
  const screenX = dx * axes.rightX + dy * axes.rightY
  const into = dx * axes.forwardX + dy * axes.forwardY
  return { px: size / 2 + screenX * zoom, py: size / 2 - into * zoom }
}

function paintDisc(ctx: CanvasRenderingContext2D, px: number, py: number, radius: number, ball: DrawBall): void {
  const palette = BALL_TINT[ball.id]
  ctx.save()
  ctx.translate(px, py)
  ctx.fillStyle = "rgba(0,0,0,0.28)"
  ctx.beginPath()
  ctx.ellipse(1.2, radius * 0.72, radius * 0.85, radius * 0.36, 0, 0, Math.PI * 2)
  ctx.fill()
  const body = ctx.createRadialGradient(-radius * 0.35, -radius * 0.4, radius * 0.15, 0, 0, radius)
  body.addColorStop(0, palette[0])
  body.addColorStop(0.55, palette[1])
  body.addColorStop(1, palette[2])
  ctx.beginPath()
  ctx.arc(0, 0, radius, 0, Math.PI * 2)
  ctx.fillStyle = body
  ctx.fill()
  paintStripe(ctx, radius, ball)
  ctx.beginPath()
  ctx.arc(-radius * 0.32, -radius * 0.36, radius * 0.16, 0, Math.PI * 2)
  ctx.fillStyle = "rgba(255,255,255,0.7)"
  ctx.fill()
  ctx.restore()
}

/** Magnified view of the ball the cue is aimed at. Left and right match the 3D camera. */
export function drawLoupe(ctx: CanvasRenderingContext2D, size: number, state: DrawState): void {
  const cue = state.balls.find((ball) => ball.id === state.cueId)
  const target = cue && state.showCue ? ballInAim(state.balls, state.cueId, state.aimAngle) : null
  const focus = target ?? cue
    const azimuth = state.flat ? Math.PI / 2 : (state.viewAzimuth ?? Math.PI / 2)
  ctx.clearRect(0, 0, size, size)
  ctx.save()
  ctx.beginPath()
  ctx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2)
  ctx.fillStyle = "#0c4e30"
  ctx.fill()
  if (focus && cue) {
    ctx.beginPath()
    ctx.arc(size / 2, size / 2, size / 2 - 3, 0, Math.PI * 2)
    ctx.clip()
    const span = target ? BALL_DIAMETER * 3.7 : BALL_DIAMETER * 2.6
    const zoom = (size * 0.9) / span
    const project = (x: number, y: number) => loupeScreen(azimuth, Boolean(state.flat), focus.x, focus.y, x, y, zoom, size)
    const ax = Math.cos(state.aimAngle)
    const ay = Math.sin(state.aimAngle)
    const ahead = project(focus.x + ax, focus.y + ay)
    const aimX = ahead.px - size / 2
    const aimY = ahead.py - size / 2
    const aimSpan = Math.hypot(aimX, aimY) || 1
    ctx.beginPath()
    ctx.moveTo(size / 2 - (aimX / aimSpan) * size, size / 2 - (aimY / aimSpan) * size)
    ctx.lineTo(size / 2 + (aimX / aimSpan) * size, size / 2 + (aimY / aimSpan) * size)
    ctx.strokeStyle = "rgba(246, 237, 216, 0.8)"
    ctx.lineWidth = 1.4
    ctx.stroke()
    const ghost = target ? ghostOnAim(cue, target, state.aimAngle) : null
    const shaftFrom = ghost ?? cue
    const tail = project(shaftFrom.x - ax * 0.22, shaftFrom.y - ay * 0.22)
    const tip = project(shaftFrom.x, shaftFrom.y)
    ctx.beginPath()
    ctx.moveTo(tip.px, tip.py)
    ctx.lineTo(tail.px, tail.py)
    ctx.strokeStyle = "#c9843a"
    ctx.lineWidth = 3.2
    ctx.lineCap = "round"
    ctx.stroke()
    for (const id of ["red", "yellow", "white"] as const) {
      const ball = state.balls.find((item) => item.id === id)
      if (!ball) continue
      const at = project(ball.x, ball.y)
      paintDisc(ctx, at.px, at.py, BALL_RADIUS * zoom, ball)
    }
    if (ghost) {
      const at = project(ghost.x, ghost.y)
      const radius = BALL_RADIUS * zoom
      ctx.beginPath()
      ctx.arc(at.px, at.py, radius, 0, Math.PI * 2)
      ctx.fillStyle = "rgba(255, 253, 248, 0.28)"
      ctx.fill()
      ctx.lineWidth = 1.7
      ctx.strokeStyle = "#f6edd8"
      ctx.stroke()
      if (Math.hypot(state.side, state.follow ?? 0) > 0.04) {
        ctx.beginPath()
        ctx.arc(
          at.px + state.side * radius * 0.58,
          at.py - (state.follow ?? 0) * radius * 0.58,
          Math.max(2, radius * 0.16),
          0,
          Math.PI * 2,
        )
        ctx.fillStyle = "#8d1d1a"
        ctx.fill()
      }
    }
  }
  ctx.restore()
  ctx.beginPath()
  ctx.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2)
  ctx.strokeStyle = "#e4c48a"
  ctx.lineWidth = 2
  ctx.stroke()
}

export function drawTable(ctx: CanvasRenderingContext2D, layout: TableLayout, state: DrawState): void {
  ctx.clearRect(0, 0, layout.width, layout.height)
  drawWorld(ctx, layout, state, VISUAL_SCALE)
}
