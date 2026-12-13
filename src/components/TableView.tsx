import { useEffect, useRef, useState } from "react"
import { BALL_RADIUS, powerToSpeed } from "@/game/constants"
import { applyCueAim, beginCueAim, loupeAimNudge, type CueAim } from "@/game/cueGesture"
import { drawLoupe, drawTable, fitLayout, physFromCanvas, type DrawState, type TableLayout, type TableOrientation } from "@/game/drawTable"
import { orbitFromGesture, zoomFromPinch } from "@/game/orbit"
import { TableScene } from "@/game/tableScene"

interface TableViewProps {
  state: DrawState
  disabled: boolean
  onAim: (angle: number) => void
  /** The cue moved, so a charged gauge must drop to zero. */
  onCueMove: () => void
  onPlace: (x: number, y: number) => void
  onOrientation?: (orientation: TableOrientation) => void
  /** Camera orbit, so the loupe can share the table's left and right. */
  onView?: (azimuth: number) => void
  /** Keep the table upright even when the box around it is short. */
  forceOrientation?: TableOrientation
}

interface Orbit {
  azimuth: number
  polar: number
  x: number
  y: number
  yaw: number
  pitch: number
  baseAlpha: number | null
  baseBeta: number | null
  span: number
  zoom: number
}

function fingerSpan(points: { x: number; y: number }[]): number {
  let best = 0
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      best = Math.max(best, Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y))
    }
  }
  return best
}

function centroid(points: { x: number; y: number }[]): { x: number; y: number } {
  const total = points.reduce((sum, point) => ({ x: sum.x + point.x, y: sum.y + point.y }), { x: 0, y: 0 })
  return { x: total.x / points.length, y: total.y / points.length }
}

export function TableView({ state, disabled, onAim, onCueMove, onPlace, onOrientation, onView, forceOrientation }: TableViewProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<TableScene | null>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const orbit = useRef<Orbit | null>(null)
  const hold = useRef(false)
  const placing = useRef(false)
  const stroke = useRef<CueAim | null>(null)
  const tiltBridge = useRef<(event: DeviceOrientationEvent) => void>(() => {})
  const tilt = useRef<(event: DeviceOrientationEvent) => void>((event) => tiltBridge.current(event))
  const onViewRef = useRef(onView)
  onViewRef.current = onView
  const [box, setBox] = useState({ w: 360, h: 520 })
  const orientation: TableOrientation = forceOrientation ?? (box.h > box.w * 1.08 ? "portrait" : "landscape")

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const scene = new TableScene(host)
    sceneRef.current = scene
    onViewRef.current?.(scene.getView().azimuth)
    const measure = () => setBox({ w: host.clientWidth, h: Math.max(160, host.clientHeight) })
    const observer = new ResizeObserver(measure)
    observer.observe(host)
    measure()
    return () => {
      observer.disconnect()
      scene.dispose()
      sceneRef.current = null
      window.removeEventListener("deviceorientation", tilt.current)
    }
  }, [])

  useEffect(() => {
    sceneRef.current?.setState({ ...state, orientation })
  }, [state, orientation])

  useEffect(() => {
    onOrientation?.(orientation)
  }, [orientation, onOrientation])

  function pointOf(clientX: number, clientY: number): { x: number; y: number } | null {
    return sceneRef.current?.clothPoint(clientX, clientY) ?? null
  }

  function applyOrbit() {
    const current = orbit.current
    const scene = sceneRef.current
    const fingers = [...pointers.current.values()]
    if (!current || !scene || fingers.length < 2) return
    const mid = centroid(fingers)
    const next = orbitFromGesture(current, mid.x - current.x, mid.y - current.y, current.yaw, current.pitch)
    scene.setView(next.azimuth, next.polar)
    scene.setZoom(zoomFromPinch(current.zoom, current.span, fingerSpan(fingers)))
    onViewRef.current?.(next.azimuth)
  }

  tiltBridge.current = (event) => {
    const current = orbit.current
    if (!current || event.alpha == null || event.beta == null) return
    if (current.baseAlpha == null || current.baseBeta == null) {
      current.baseAlpha = event.alpha
      current.baseBeta = event.beta
      return
    }
    let yaw = ((event.alpha - current.baseAlpha) * Math.PI) / 180
    while (yaw > Math.PI) yaw -= Math.PI * 2
    while (yaw < -Math.PI) yaw += Math.PI * 2
    current.yaw = -yaw
    current.pitch = ((event.beta - current.baseBeta) * Math.PI) / 180
    applyOrbit()
  }

  async function enableTilt() {
    const sensor = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }
    if (typeof sensor.requestPermission === "function") {
      try {
        if ((await sensor.requestPermission()) !== "granted") return
      } catch {
        return
      }
    }
    window.removeEventListener("deviceorientation", tilt.current)
    window.addEventListener("deviceorientation", tilt.current)
  }

  function beginOrbit() {
    const scene = sceneRef.current
    const fingers = [...pointers.current.values()]
    if (!scene || fingers.length < 2) return
    const view = scene.getView()
    const mid = centroid(fingers)
    orbit.current = {
      ...view,
      x: mid.x,
      y: mid.y,
      yaw: 0,
      pitch: 0,
      baseAlpha: null,
      baseBeta: null,
      span: fingerSpan(fingers),
      zoom: scene.getZoom(),
    }
    stroke.current = null
    placing.current = false
    void enableTilt()
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId)
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointers.current.size >= 2) {
      beginOrbit()
      return
    }
    if (disabled || hold.current || orbit.current) return
    const point = pointOf(event.clientX, event.clientY)
    const cue = state.balls.find((ball) => ball.id === state.cueId)
    const nearCue =
      state.placing && point && cue && Math.hypot(point.x - cue.x, point.y - cue.y) < BALL_RADIUS * 3.2
    placing.current = Boolean(nearCue)
    stroke.current = point && cue && !nearCue ? beginCueAim(state.aimAngle, point.x, point.y, cue.x, cue.y) : null
    if (nearCue && point) {
      onPlace(point.x, point.y)
      onCueMove()
    }
  }

  function move(event: React.PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(event.pointerId)) return
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (orbit.current) {
      applyOrbit()
      return
    }
    if (disabled || hold.current || pointers.current.size !== 1) return
    const point = pointOf(event.clientX, event.clientY)
    if (!point) return
    if (placing.current) {
      onPlace(point.x, point.y)
      onCueMove()
      return
    }
    const drawn = stroke.current
    const cue = state.balls.find((ball) => ball.id === state.cueId)
    if (!drawn || !cue) return
    onAim(applyCueAim(drawn, cue.x, cue.y, point.x, point.y))
    onCueMove()
  }

  function finish(event: React.PointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    pointers.current.delete(event.pointerId)
    if (pointers.current.size < 2 && orbit.current) {
      orbit.current = null
      window.removeEventListener("deviceorientation", tilt.current)
      hold.current = pointers.current.size > 0
      stroke.current = null
      placing.current = false
      return
    }
    if (pointers.current.size === 0) {
      hold.current = false
      placing.current = false
      stroke.current = null
    }
  }

  return (
    <div
      ref={hostRef}
      className="relative h-full min-h-40 w-full touch-none overflow-hidden"
      onPointerDown={onPointerDown}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={finish}
      aria-label="table"
    >
      <span className="sr-only">{powerToSpeed(state.power).toFixed(1)}</span>
    </div>
  )
}

export function LoupeView({
  state,
  size = 148,
  disabled = false,
  onNudge,
}: {
  state: DrawState
  size?: number
  disabled?: boolean
  onNudge?: (delta: number) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const last = useRef<{ x: number; y: number } | null>(null)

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

  function nudge(event: React.PointerEvent<HTMLCanvasElement>) {
    if (disabled || !onNudge || !last.current) return
    const dx = event.clientX - last.current.x
    const dy = event.clientY - last.current.y
    last.current = { x: event.clientX, y: event.clientY }
    const azimuth = state.flat ? Math.PI / 2 : (state.viewAzimuth ?? Math.PI / 2)
    onNudge(loupeAimNudge(state.aimAngle, azimuth, dx, dy))
  }

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      className={`block shrink-0 rounded-full touch-none ${disabled ? "pointer-events-none" : "cursor-crosshair"}`}
      style={{ width: size, height: size }}
      aria-label="loupe aim"
      onPointerDown={(event) => {
        if (disabled || !onNudge) return
        event.stopPropagation()
        event.currentTarget.setPointerCapture(event.pointerId)
        last.current = { x: event.clientX, y: event.clientY }
      }}
      onPointerMove={nudge}
      onPointerUp={() => {
        last.current = null
      }}
      onPointerCancel={() => {
        last.current = null
      }}
    />
  )
}

interface FlatGeom {
  layout: TableLayout
  ox: number
  oy: number
}

/** The whole table, standing up, the way a phone held vertically shows it. */
export function FlatTable({
  state,
  disabled,
  onAim,
  onCueMove,
  onPlace,
  onOrientation,
}: Omit<TableViewProps, "onView" | "forceOrientation">) {
  const hostRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const geom = useRef<FlatGeom | null>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const placing = useRef(false)
  const stroke = useRef<CueAim | null>(null)
  const [box, setBox] = useState({ w: 360, h: 640 })

  useEffect(() => {
    onOrientation?.("portrait")
  }, [onOrientation])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const measure = () => setBox({ w: host.clientWidth, h: Math.max(160, host.clientHeight) })
    const observer = new ResizeObserver(measure)
    observer.observe(host)
    measure()
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    const host = hostRef.current
    if (!canvas || !host) return
    const layout = fitLayout(box.w, box.h, "portrait")
    const ox = (box.w - layout.width) / 2
    const oy = (box.h - layout.height) / 2
    geom.current = { layout, ox, oy }
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.floor(box.w * dpr)
    canvas.height = Math.floor(box.h * dpr)
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, box.w, box.h)
    ctx.fillStyle = "#14110e"
    ctx.fillRect(0, 0, box.w, box.h)
    ctx.setTransform(dpr, 0, 0, dpr, ox * dpr, oy * dpr)
    drawTable(ctx, layout, { ...state, orientation: "portrait", flat: true })
  }, [box, state])

  function pointOf(clientX: number, clientY: number): { x: number; y: number } | null {
    const host = hostRef.current
    const placed = geom.current
    if (!host || !placed) return null
    const rect = host.getBoundingClientRect()
    const px = clientX - rect.left - placed.ox
    const py = clientY - rect.top - placed.oy
    return physFromCanvas(placed.layout, px, py)
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId)
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (disabled || pointers.current.size !== 1) return
    const point = pointOf(event.clientX, event.clientY)
    const cue = state.balls.find((ball) => ball.id === state.cueId)
    const nearCue = state.placing && point && cue && Math.hypot(point.x - cue.x, point.y - cue.y) < BALL_RADIUS * 3.2
    placing.current = Boolean(nearCue)
    stroke.current = point && cue && !nearCue ? beginCueAim(state.aimAngle, point.x, point.y, cue.x, cue.y) : null
    if (nearCue && point) {
      onPlace(point.x, point.y)
      onCueMove()
    }
  }

  function move(event: React.PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(event.pointerId)) return
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (disabled || pointers.current.size !== 1) return
    const point = pointOf(event.clientX, event.clientY)
    if (!point) return
    if (placing.current) {
      onPlace(point.x, point.y)
      onCueMove()
      return
    }
    const drawn = stroke.current
    const cue = state.balls.find((ball) => ball.id === state.cueId)
    if (!drawn || !cue) return
    onAim(applyCueAim(drawn, cue.x, cue.y, point.x, point.y))
    onCueMove()
  }

  function finish(event: React.PointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    pointers.current.delete(event.pointerId)
    if (pointers.current.size === 0) {
      placing.current = false
      stroke.current = null
    }
  }

  return (
    <div
      ref={hostRef}
      className="relative h-full min-h-40 w-full touch-none overflow-hidden"
      onPointerDown={onPointerDown}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={finish}
      aria-label="table"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  )
}
