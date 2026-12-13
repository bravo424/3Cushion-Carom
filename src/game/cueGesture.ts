/** Extra distance from the ball, in meters, before a drag counts as drawing the cue. */
export const ARM_PULL = 0.045
/** Backward travel required on release before the cue ball is struck. */
export const FIRE_PULL = 0.08

export interface CueDrag {
  aim: number
  pull: number
  travel: number
  locked: boolean
  /** Finger angle around the cue ball when this touch began. */
  anchor: number
  /** Cue direction when this touch began. Later movement is added to it. */
  baseAim: number
  /** Aim when this pull locked. A turn away from it cancels the pull. */
  pullAim: number | null
  /** This touch changed direction during a pull, so releasing it must not shoot. */
  spoiled: boolean
}

function wrapAngle(delta: number): number {
  let value = delta
  while (value > Math.PI) value -= Math.PI * 2
  while (value < -Math.PI) value += Math.PI * 2
  return value
}

/** Start a touch without moving the cue. The direction already on the cue is kept. */
export function beginCueStroke(aim: number, fingerX: number, fingerY: number, cueX: number, cueY: number): CueDrag {
  const dist = Math.hypot(fingerX - cueX, fingerY - cueY)
  const anchor = dist < 1e-4 ? aim : Math.atan2(cueY - fingerY, cueX - fingerX)
  return { aim, pull: 0, travel: 0, locked: false, anchor, baseAim: aim, pullAim: null, spoiled: false }
}

/**
 * Moving the finger turns the cue by how far the finger orbits the ball,
 * starting from the direction the cue already had. A new touch elsewhere
 * does not jump the aim. The shot arms only while that angle stays put and
 * the finger moves straight back, away from the ball.
 */
export function applyCueDrag(
  drawn: CueDrag,
  dx: number,
  dy: number,
  cueX: number,
  cueY: number,
  fingerX: number,
  fingerY: number,
): "aim" | "pull" {
  const dist = Math.hypot(fingerX - cueX, fingerY - cueY)
  const fingerAim = dist < 0.02 ? drawn.anchor : Math.atan2(cueY - fingerY, cueX - fingerX)
  const newAim = wrapAngle(drawn.baseAim + wrapAngle(fingerAim - drawn.anchor))
  const turned = Math.abs(wrapAngle(newAim - drawn.aim))
  const prev = Math.hypot(fingerX - dx - cueX, fingerY - dy - cueY)
  const grew = dist - prev
  const moved = Math.hypot(dx, dy)
  // 1 is straight away from the ball. A sideways aim stays near 0 even when the finger drifts outward.
  const radial = dist < 1e-4 || moved < 1e-6 ? 0 : ((fingerX - cueX) * dx + (fingerY - cueY) * dy) / (dist * moved)
  const straight = radial > 0.85
  const drifted = drawn.pullAim !== null && Math.abs(wrapAngle(newAim - drawn.pullAim)) > 0.09
  if (drawn.spoiled || drifted || (drawn.locked && turned > 0.12)) {
    drawn.spoiled = true
    drawn.aim = newAim
    drawn.baseAim = newAim
    drawn.anchor = fingerAim
    drawn.travel = 0
    drawn.pull = 0
    drawn.locked = false
    drawn.pullAim = null
    return "aim"
  }
  if (turned > 0.12 || (!drawn.locked && !straight)) {
    drawn.aim = newAim
    drawn.travel = 0
    drawn.pull = 0
    drawn.locked = false
    drawn.pullAim = null
    return "aim"
  }
  drawn.aim = newAim
  if (!drawn.locked) {
    if (grew > 0.004) {
      drawn.travel += grew
      if (drawn.travel >= ARM_PULL) {
        drawn.locked = true
        drawn.pull = drawn.travel
        drawn.pullAim = newAim
      }
      return drawn.locked ? "pull" : "aim"
    }
    drawn.travel = 0
    return "aim"
  }
  drawn.pull = Math.max(0, drawn.pull + grew)
  if (drawn.pull < 0.02) {
    drawn.locked = false
    drawn.travel = 0
    drawn.pull = 0
    drawn.pullAim = null
    return "aim"
  }
  return "pull"
}

export function shouldFire(drawn: CueDrag): boolean {
  return drawn.locked && !drawn.spoiled && drawn.pull >= FIRE_PULL
}

/**
 * The meter follows a real backward pull. Letting go, or going back to aiming,
 * restores the speed from before that pull.
 */
export function keepShotPower(
  current: number,
  preview: number | null,
  shown: number | null,
): { power: number; preview: number | null } {
  if (shown !== null) return { power: shown, preview: preview ?? current }
  if (preview !== null) return { power: preview, preview: null }
  return { power: current, preview: null }
}
