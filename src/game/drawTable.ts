import { BALL_RADIUS, HEAD_X, TABLE_LENGTH, TABLE_WIDTH } from "./constants"
import type { BallId } from "./types"

export interface TableLayout {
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
}

const VISUAL_SCALE = 1.38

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

export function computeLayout(width: number): TableLayout {
  const safe = Math.max(280, width)
  const rail = Math.min(36, Math.max(18, safe * 0.042))
  const feltW = safe - rail * 2
  const feltH = feltW * (TABLE_WIDTH / TABLE_LENGTH)
  return {
    rail,
    feltX: rail,
    feltY: rail,
    feltW,
    feltH,
    width: safe,
    height: feltH + rail * 2,
  }
}

export function canvasFromPhys(layout: TableLayout, x: number, y: number): { px: number; py: number } {
  return {
    px: layout.feltX + (x / TABLE_LENGTH) * layout.feltW,
    py: layout.feltY + (1 - y / TABLE_WIDTH) * layout.feltH,
  }
}

export function physFromCanvas(layout: TableLayout, px: number, py: number): { x: number; y: number } {
  return {
    x: ((px - layout.feltX) / layout.feltW) * TABLE_LENGTH,
    y: (1 - (py - layout.feltY) / layout.feltH) * TABLE_WIDTH,
  }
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
  for (let i = 1; i <= 7; i++) {
    const x = feltX + (i / 8) * feltW
    diamond(ctx, x, rail * 0.48, diamondSize)
    diamond(ctx, x, height - rail * 0.48, diamondSize)
  }
  for (let i = 1; i <= 3; i++) {
    const y = feltY + (i / 4) * feltH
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

  if (state.placing) {
    const head = canvasFromPhys(layout, HEAD_X, TABLE_WIDTH)
    ctx.save()
    ctx.beginPath()
    ctx.rect(head.px, feltY, feltX + feltW - head.px, feltH)
    ctx.clip()
    ctx.fillStyle = "rgba(255, 236, 200, 0.08)"
    ctx.fillRect(head.px, feltY, feltW, feltH)
    ctx.restore()
  }

  const headLine = canvasFromPhys(layout, HEAD_X, 0)
  ctx.strokeStyle = "rgba(244, 236, 220, 0.35)"
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(headLine.px, feltY + 6)
  ctx.lineTo(headLine.px, feltY + feltH - 6)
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
  const radius = ((BALL_RADIUS * scale) / TABLE_LENGTH) * layout.feltW
  ctx.save()
  ctx.translate(px, py)
  ctx.fillStyle = "rgba(0,0,0,0.28)"
  ctx.beginPath()
  ctx.ellipse(1.5, radius * 0.72, radius * 0.85, radius * 0.38, 0, 0, Math.PI * 2)
  ctx.fill()

  const palette =
    ball.id === "white"
      ? ["#fffdf8", "#e4ddd0", "#9a9388"]
      : ball.id === "yellow"
        ? ["#ffe7a0", "#e0b03a", "#8d6414"]
        : ["#ff7a70", "#c53630", "#701816"]
  const body = ctx.createRadialGradient(-radius * 0.35, -radius * 0.4, radius * 0.15, 0, 0, radius)
  body.addColorStop(0, palette[0])
  body.addColorStop(0.55, palette[1])
  body.addColorStop(1, palette[2])
  ctx.beginPath()
  ctx.arc(0, 0, radius, 0, Math.PI * 2)
  ctx.fillStyle = body
  ctx.fill()
  ctx.beginPath()
  ctx.arc(-radius * 0.32, -radius * 0.36, radius * 0.22, 0, Math.PI * 2)
  ctx.fillStyle = "rgba(255,255,255,0.75)"
  ctx.fill()

  if (ball.id === state.cueId && state.showCue && Math.abs(state.side) > 0.04) {
    const dirx = Math.cos(state.aimAngle)
    const diry = -Math.sin(state.aimAngle)
    const rx = -diry
    const ry = dirx
    ctx.beginPath()
    ctx.arc(rx * state.side * radius * 0.55, ry * state.side * radius * 0.55, Math.max(1.5, radius * 0.16), 0, Math.PI * 2)
    ctx.fillStyle = "#8d1d1a"
    ctx.fill()
  }
  ctx.restore()
}

function drawCue(
  ctx: CanvasRenderingContext2D,
  layout: TableLayout,
  ball: DrawBall,
  state: DrawState,
  scale: number,
): void {
  const { px, py } = canvasFromPhys(layout, ball.x, ball.y)
  const radius = ((BALL_RADIUS * scale) / TABLE_LENGTH) * layout.feltW
  const dirx = Math.cos(state.aimAngle)
  const diry = -Math.sin(state.aimAngle)
  const length = 64 + state.power * 130
  const gap = radius + 7 + (1 - state.power) * 16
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
  ctx.restore()
}

/** Magnified view of the cue ball, drawn into its own square canvas so it never covers the cloth. */
export function drawLoupe(ctx: CanvasRenderingContext2D, size: number, state: DrawState): void {
  const layout = computeLayout(960)
  const cue = state.balls.find((ball) => ball.id === state.cueId)
  ctx.clearRect(0, 0, size, size)
  ctx.save()
  ctx.beginPath()
  ctx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2)
  ctx.fillStyle = "#0c4e30"
  ctx.fill()
  if (cue) {
    ctx.beginPath()
    ctx.arc(size / 2, size / 2, size / 2 - 3, 0, Math.PI * 2)
    ctx.clip()
    const center = canvasFromPhys(layout, cue.x, cue.y)
    ctx.translate(size / 2, size / 2)
    ctx.scale(3.3, 3.3)
    ctx.translate(-center.px, -center.py)
    drawWorld(ctx, layout, { ...state, cushions: null }, VISUAL_SCALE)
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
