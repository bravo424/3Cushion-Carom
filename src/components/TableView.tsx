import { useEffect, useRef, useState } from "react"
import { BALL_RADIUS, clamp, powerToSpeed } from "@/game/constants"
import { applyCueDrag, beginCueStroke, shouldFire, type CueDrag } from "@/game/cueGesture"
import {
  drawLoupe,
  drawTable,
  fitLayout,
  physFromCanvas,
  type DrawState,
  type TableOrientation,
} from "@/game/drawTable"

interface TableViewProps {
  state: DrawState
  disabled: boolean
  onAim: (angle: number) => void
  onPull: (meters: number) => void
  onShoot: (angle: number, power: number, pulled: number) => void
  onPlace: (x: number, y: number) => void
  onOrientation?: (orientation: TableOrientation) => void
  /** Keep the table upright even when the box around it is short. */
  forceOrientation?: TableOrientation
}

export function pullToPower(pull: number): number {
  return clamp((pull - 0.02) / 0.42, 0.14, 1)
}

interface Stroke extends CueDrag {
  lastX: number
  lastY: number
}

export function TableView({ state, disabled, onAim, onPull, onShoot, onPlace, onOrientation, forceOrientation }: TableViewProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const placing = useRef(false)
  const stroke = useRef<Stroke | null>(null)
  const [box, setBox] = useState({ w: 360, h: 520 })
  const layout = fitLayout(box.w, box.h, forceOrientation)

  useEffect(() => {
    const node = wrapRef.current
    if (!node) return
    const measure = () => setBox({ w: node.clientWidth, h: Math.max(160, node.clientHeight) })
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    measure()
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    onOrientation?.(layout.orientation)
  }, [layout.orientation, onOrientation])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.max(1, Math.floor(layout.width * dpr))
    canvas.height = Math.max(1, Math.floor(layout.height * dpr))
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    drawTable(ctx, layout, { ...state, orientation: layout.orientation })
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
      Math.hypot(point.x - cue.x, point.y - cue.y) < BALL_RADIUS * 3.2
    placing.current = Boolean(nearCue)
    stroke.current =
      point && cue && !nearCue
        ? { ...beginCueStroke(state.aimAngle, point.x, point.y, cue.x, cue.y), lastX: point.x, lastY: point.y }
        : null
    if (nearCue) move(event)
  }

  function move(event: React.PointerEvent<HTMLCanvasElement>) {
    if (disabled || !event.currentTarget.hasPointerCapture(event.pointerId)) return
    const point = pointOf(event)
    if (!point) return
    if (placing.current) {
      onPlace(point.x, point.y)
      return
    }
    const drawn = stroke.current
    const cue = state.balls.find((ball) => ball.id === state.cueId)
    if (!drawn || !cue) return
    const dx = point.x - drawn.lastX
    const dy = point.y - drawn.lastY
    drawn.lastX = point.x
    drawn.lastY = point.y
    const phase = applyCueDrag(drawn, dx, dy, cue.x, cue.y, point.x, point.y)
    if (phase === "aim") {
      onAim(drawn.aim)
      onPull(0)
    } else {
      onAim(drawn.aim)
      onPull(drawn.locked ? drawn.pull : drawn.travel)
    }
  }

  function finish(event: React.PointerEvent<HTMLCanvasElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    const drawn = stroke.current
    const wasPlacing = placing.current
    placing.current = false
    stroke.current = null
    if (wasPlacing || !drawn) return
    if (shouldFire(drawn)) onShoot(drawn.aim, pullToPower(drawn.pull), drawn.pull)
    else onPull(0)
  }

  return (
    <div ref={wrapRef} className="relative h-full min-h-40 w-full overflow-hidden">
      <canvas
        ref={canvasRef}
        className="absolute top-1/2 left-1/2 block -translate-x-1/2 -translate-y-1/2 touch-none rounded-2xl"
        style={{ width: layout.width, height: layout.height }}
        onPointerDown={onPointerDown}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={finish}
        aria-label="table"
      />
      <span className="sr-only">{powerToSpeed(state.power).toFixed(1)}</span>
    </div>
  )
}

export function LoupeView({ state, size = 148 }: { state: DrawState; size?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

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
  }, [state, size])

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      className="block shrink-0 rounded-full"
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  )
}
