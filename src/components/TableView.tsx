import { useEffect, useRef, useState } from "react"
import { BALL_RADIUS, TABLE_LENGTH, powerToSpeed } from "@/game/constants"
import { computeLayout, drawLoupe, drawTable, physFromCanvas, type DrawState } from "@/game/drawTable"

interface TableViewProps {
  state: DrawState
  disabled: boolean
  onAim: (angle: number, power: number | null) => void
  onPlace: (x: number, y: number) => void
}

export function TableView({ state, disabled, onAim, onPlace }: TableViewProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const gesture = useRef<"place" | "aim" | null>(null)
  const [width, setWidth] = useState(720)
  const layout = computeLayout(width)

  useEffect(() => {
    const node = wrapRef.current
    if (!node) return
    const observer = new ResizeObserver(() => setWidth(node.clientWidth))
    observer.observe(node)
    setWidth(node.clientWidth)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.floor(layout.width * dpr)
    canvas.height = Math.floor(layout.height * dpr)
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    drawTable(ctx, layout, state)
  }, [layout, state])

  function pointOf(event: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } | null {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    const px = ((event.clientX - rect.left) / rect.width) * layout.width
    const py = ((event.clientY - rect.top) / rect.height) * layout.height
    return physFromCanvas(layout, px, py)
  }

  function onPointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    if (disabled) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const point = pointOf(event)
    const cue = state.balls.find((ball) => ball.id === state.cueId)
    const nearCue =
      state.placing &&
      point &&
      cue &&
      Math.hypot(point.x - cue.x, point.y - cue.y) < BALL_RADIUS * 8
    gesture.current = nearCue ? "place" : "aim"
    move(event)
  }

  function move(event: React.PointerEvent<HTMLCanvasElement>) {
    if (disabled || !event.currentTarget.hasPointerCapture(event.pointerId)) return
    const point = pointOf(event)
    if (!point) return
    if (gesture.current === "place") {
      onPlace(point.x, point.y)
      return
    }
    const cue = state.balls.find((ball) => ball.id === state.cueId)
    if (!cue) return
    const dx = point.x - cue.x
    const dy = point.y - cue.y
    const dist = Math.hypot(dx, dy)
    if (dist < 0.001) return
    const angle = Math.atan2(dy, dx)
    if (dist < BALL_RADIUS * 5) onAim(angle, null)
    else onAim(angle, Math.min(1, Math.max(0.08, (dist - BALL_RADIUS) / (TABLE_LENGTH * 0.42))))
  }

  return (
    <div ref={wrapRef} className="w-full">
      <canvas
        ref={canvasRef}
        className="block w-full touch-none rounded-2xl"
        style={{ height: layout.height * (width / layout.width) }}
        onPointerDown={onPointerDown}
        onPointerMove={move}
        aria-label="table"
      />
      <span className="sr-only">{powerToSpeed(state.power).toFixed(1)}</span>
    </div>
  )
}

export function LoupeView({ state }: { state: DrawState }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const size = 148

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.floor(size * dpr)
    canvas.height = Math.floor(size * dpr)
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    drawLoupe(ctx, size, state)
  }, [state])

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      className="mx-auto block size-36 rounded-full"
      aria-hidden="true"
    />
  )
}
