import * as THREE from "three"
import { BALL_RADIUS, HEAD_X, TABLE_LENGTH, TABLE_WIDTH, clamp } from "./constants"
import { HOME_VIEW, MAX_ZOOM, MIN_ZOOM, type TableViewAngle } from "./orbit"
import type { BallId } from "./types"
import type { DrawState } from "./drawTable"

const BALL_COLOR: Record<BallId, string> = {
  white: "#f4efe4",
  yellow: "#f0a024",
  red: "#e03632",
}

/** Short horizontal and vertical marks on the facing side, so spin reads without a belt around the ball. */
function ballTexture(color: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas")
  canvas.width = 512
  canvas.height = 256
  const ctx = canvas.getContext("2d")
  if (!ctx) return new THREE.CanvasTexture(canvas)
  ctx.fillStyle = color
  ctx.fillRect(0, 0, 512, 256)
  ctx.fillStyle = "#161616"
  ctx.fillRect(214, 118, 78, 16)
  ctx.fillRect(308, 72, 16, 70)
  ctx.beginPath()
  ctx.arc(176, 96, 9, 0, Math.PI * 2)
  ctx.fill()
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  texture.needsUpdate = true
  return texture
}

export class TableScene {
  readonly canvas: HTMLCanvasElement
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera: THREE.PerspectiveCamera
  private bed = new THREE.Group()
  private balls: Record<BallId, THREE.Mesh>
  private cue: THREE.Mesh
  private guide: THREE.Line
  private placeBand: THREE.Mesh
  private view: TableViewAngle = { ...HOME_VIEW }
  private baseDistance = 2.7
  /** 1 is the fitted view. Larger moves the camera closer. */
  private zoom = 1
  private state: DrawState | null = null
  private spunAt = 0
  private upAxis = new THREE.Vector3(0, 1, 0)
  private frame = 0
  private host: HTMLElement
  private resize: ResizeObserver
  private ray = new THREE.Raycaster()
  private cloth = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  private hit = new THREE.Vector3()
  private aim = new THREE.Vector3()
  private axis = new THREE.Vector3()

  constructor(host: HTMLElement) {
    this.host = host
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setClearColor(0x1a120e)
    this.renderer.shadowMap.enabled = true
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.canvas = this.renderer.domElement
    this.canvas.className = "block h-full w-full touch-none"
    host.appendChild(this.canvas)

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.05, 30)
    this.scene.add(new THREE.HemisphereLight(0xfff4e2, 0x1a3a28, 0.85))
    const sun = new THREE.DirectionalLight(0xfff6ea, 1.35)
    sun.position.set(1.4, 3.2, 0.6)
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.camera.near = 0.5
    sun.shadow.camera.far = 8
    sun.shadow.camera.left = -2
    sun.shadow.camera.right = 2
    sun.shadow.camera.top = 2
    sun.shadow.camera.bottom = -2
    this.scene.add(sun)

    this.bed.position.set(-TABLE_LENGTH / 2, 0, -TABLE_WIDTH / 2)
    this.scene.add(this.bed)
    this.buildTable()
    this.balls = {
      white: this.ball("white"),
      yellow: this.ball("yellow"),
      red: this.ball("red"),
    }
    this.cue = this.buildCue()
    this.guide = this.buildGuide()
    this.placeBand = this.buildPlaceBand()
    this.resize = new ResizeObserver(() => this.fit())
    this.resize.observe(host)
    this.fit()
    this.loop()
  }

  setState(state: DrawState): void {
    this.state = state
  }

  getView(): TableViewAngle {
    return { ...this.view }
  }

  setView(azimuth: number, polar: number): void {
    this.view = { azimuth, polar }
  }

  getZoom(): number {
    return this.zoom
  }

  setZoom(zoom: number): void {
    this.zoom = clamp(zoom, MIN_ZOOM, MAX_ZOOM)
  }

  clothPoint(clientX: number, clientY: number): { x: number; y: number } | null {
    const rect = this.canvas.getBoundingClientRect()
    if (rect.width < 2 || rect.height < 2) return null
    this.frameCamera()
    this.ray.setFromCamera(
      new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1),
      this.camera,
    )
    if (!this.ray.ray.intersectPlane(this.cloth, this.hit)) return null
    return {
      x: this.hit.x + TABLE_LENGTH / 2,
      y: this.hit.z + TABLE_WIDTH / 2,
    }
  }

  dispose(): void {
    cancelAnimationFrame(this.frame)
    this.resize.disconnect()
    this.renderer.dispose()
    this.canvas.remove()
  }

  private ball(id: BallId): THREE.Mesh {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS, 48, 32),
      new THREE.MeshPhysicalMaterial({
        map: ballTexture(BALL_COLOR[id]),
        roughness: 0.18,
        metalness: 0.02,
        clearcoat: 0.82,
        clearcoatRoughness: 0.16,
      }),
    )
    mesh.castShadow = true
    mesh.visible = false
    this.bed.add(mesh)
    return mesh
  }

  private buildCue(): THREE.Mesh {
    const cue = new THREE.Mesh(
      new THREE.CylinderGeometry(0.007, 0.012, 0.92, 12),
      new THREE.MeshStandardMaterial({ color: "#d7b07a", roughness: 0.45 }),
    )
    cue.castShadow = true
    cue.visible = false
    this.bed.add(cue)
    return cue
  }

  private buildGuide(): THREE.Line {
    const line = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineDashedMaterial({ color: 0xf4d696, dashSize: 0.045, gapSize: 0.035, transparent: true, opacity: 0.9 }),
    )
    line.frustumCulled = false
    this.bed.add(line)
    return line
  }

  private buildPlaceBand(): THREE.Mesh {
    const band = new THREE.Mesh(
      new THREE.PlaneGeometry(TABLE_LENGTH - HEAD_X, TABLE_WIDTH),
      new THREE.MeshBasicMaterial({ color: 0xfff0d2, transparent: true, opacity: 0.1, depthWrite: false }),
    )
    band.rotation.x = -Math.PI / 2
    band.position.set((HEAD_X + TABLE_LENGTH) / 2, 0.003, TABLE_WIDTH / 2)
    band.visible = false
    this.bed.add(band)
    return band
  }

  private buildTable(): void {
    const wood = new THREE.MeshStandardMaterial({ color: "#5a321c", roughness: 0.72 })
    const rubber = new THREE.MeshStandardMaterial({ color: "#163528", roughness: 0.6 })
    const felt = new THREE.Mesh(
      new THREE.PlaneGeometry(TABLE_LENGTH, TABLE_WIDTH),
      new THREE.MeshStandardMaterial({ color: "#147244", roughness: 0.92 }),
    )
    felt.rotation.x = -Math.PI / 2
    felt.position.set(TABLE_LENGTH / 2, 0, TABLE_WIDTH / 2)
    felt.receiveShadow = true
    this.bed.add(felt)

    const rail = 0.07
    const height = 0.05
    const rails: [number, number, number, number, number, number][] = [
      [TABLE_LENGTH / 2, height / 2, -rail / 2, TABLE_LENGTH + rail * 2, height, rail],
      [TABLE_LENGTH / 2, height / 2, TABLE_WIDTH + rail / 2, TABLE_LENGTH + rail * 2, height, rail],
      [-rail / 2, height / 2, TABLE_WIDTH / 2, rail, height, TABLE_WIDTH],
      [TABLE_LENGTH + rail / 2, height / 2, TABLE_WIDTH / 2, rail, height, TABLE_WIDTH],
    ]
    for (const [x, y, z, w, h, d] of rails) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood)
      mesh.position.set(x, y, z)
      mesh.castShadow = true
      mesh.receiveShadow = true
      this.bed.add(mesh)
    }
    const nose = 0.028
    const rubbers: [number, number, number, number, number, number][] = [
      [TABLE_LENGTH / 2, 0.02, nose / 2, TABLE_LENGTH, 0.028, nose],
      [TABLE_LENGTH / 2, 0.02, TABLE_WIDTH - nose / 2, TABLE_LENGTH, 0.028, nose],
      [nose / 2, 0.02, TABLE_WIDTH / 2, nose, 0.028, TABLE_WIDTH],
      [TABLE_LENGTH - nose / 2, 0.02, TABLE_WIDTH / 2, nose, 0.028, TABLE_WIDTH],
    ]
    for (const [x, y, z, w, h, d] of rubbers) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), rubber)
      mesh.position.set(x, y, z)
      this.bed.add(mesh)
    }

    const string = new THREE.Mesh(
      new THREE.BoxGeometry(0.004, 0.002, TABLE_WIDTH),
      new THREE.MeshBasicMaterial({ color: 0xf4ecdc, transparent: true, opacity: 0.45 }),
    )
    string.position.set(HEAD_X, 0.002, TABLE_WIDTH / 2)
    this.bed.add(string)

    const spotMat = new THREE.MeshBasicMaterial({ color: 0xf4ecdc })
    for (const x of [TABLE_LENGTH * 0.25, TABLE_LENGTH * 0.5, TABLE_LENGTH * 0.75]) {
      const spot = new THREE.Mesh(new THREE.CircleGeometry(0.012, 16), spotMat)
      spot.rotation.x = -Math.PI / 2
      spot.position.set(x, 0.002, TABLE_WIDTH / 2)
      this.bed.add(spot)
    }

    const diamond = new THREE.MeshStandardMaterial({ color: "#f3e6cf", roughness: 0.4 })
    for (let i = 1; i <= 7; i++) {
      const x = (i / 8) * TABLE_LENGTH
      this.mark(diamond, x, -rail * 0.45)
      this.mark(diamond, x, TABLE_WIDTH + rail * 0.45)
    }
    for (let i = 1; i <= 3; i++) {
      const z = (i / 4) * TABLE_WIDTH
      this.mark(diamond, -rail * 0.45, z)
      this.mark(diamond, TABLE_LENGTH + rail * 0.45, z)
    }
  }

  private mark(material: THREE.Material, x: number, z: number): void {
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.012, 0), material)
    mesh.scale.set(1, 0.35, 1)
    mesh.position.set(x, 0.052, z)
    this.bed.add(mesh)
  }

  private fit(): void {
    const width = Math.max(1, this.host.clientWidth)
    const height = Math.max(1, this.host.clientHeight)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(width, height, false)
    this.baseDistance = width < height ? 2.85 : 2.45
  }

  private frameCamera(): void {
    const dist = this.baseDistance / this.zoom
    this.camera.position.set(
      Math.sin(this.view.polar) * Math.sin(this.view.azimuth) * dist,
      Math.cos(this.view.polar) * dist,
      Math.sin(this.view.polar) * Math.cos(this.view.azimuth) * dist,
    )
    this.camera.lookAt(0, 0, 0)
  }

  private loop = (): void => {
    this.frame = requestAnimationFrame(this.loop)
    this.frameCamera()
    this.draw()
    this.renderer.render(this.scene, this.camera)
  }

  private draw(): void {
    const state = this.state
    if (!state) return
    const now = performance.now()
    const dt = this.spunAt === 0 ? 0 : Math.min(0.05, (now - this.spunAt) / 1000)
    this.spunAt = now
    for (const id of ["white", "yellow", "red"] as const) {
      const ball = state.balls.find((item) => item.id === id)
      const mesh = this.balls[id]
      mesh.visible = Boolean(ball)
      if (!ball) continue
      const wx = ball.wx ?? 0
      const wy = ball.wy ?? 0
      const wz = ball.wz ?? 0
      const roll = Math.hypot(wx, wy)
      if (dt > 0 && roll > 0.4) {
        this.axis.set(-wx / roll, 0, -wy / roll)
        mesh.rotateOnWorldAxis(this.axis, roll * dt)
      }
      if (dt > 0 && Math.abs(wz) > 0.4) mesh.rotateOnWorldAxis(this.upAxis, wz * dt)
      mesh.position.set(ball.x, BALL_RADIUS, ball.y)
    }

    const cueBall = state.balls.find((ball) => ball.id === state.cueId)
    this.cue.visible = Boolean(state.showCue && cueBall)
    if (state.showCue && cueBall) {
      const length = 0.92
      const back = BALL_RADIUS + 0.028 + (state.cueBack ?? 0)
      this.aim.set(Math.cos(state.aimAngle), 0, Math.sin(state.aimAngle))
      this.cue.position.set(
        cueBall.x - this.aim.x * (back + length / 2),
        BALL_RADIUS * 1.02,
        cueBall.y - this.aim.z * (back + length / 2),
      )
      this.cue.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), this.aim)
    }

    const guide = state.guide
    if (guide && guide.length > 1) {
      const points = guide.map((point) => new THREE.Vector3(point.x, 0.006, point.y))
      this.guide.geometry.dispose()
      this.guide.geometry = new THREE.BufferGeometry().setFromPoints(points)
      this.guide.computeLineDistances()
      this.guide.visible = true
    } else {
      this.guide.visible = false
    }
    this.placeBand.visible = state.placing
  }
}
