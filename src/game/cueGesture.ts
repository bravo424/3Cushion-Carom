/** Extra distance from the ball, in meters, before a drag counts as drawing the cue. */
export const ARM_PULL = 0.045
/** Backward travel required on release before the cue ball is struck. */
export const FIRE_PULL = 0.08

export interface CueDrag {
  aim: number
  pull: number
  travel: number
  locked: boolean
}

function wrapAngle(delta: number): number {
  let value = delta
  while (value > Math.PI) value -= Math.PI * 2
  while (value < -Math.PI) value += Math.PI * 2
  return value
}

/**
 * Moving the finger changes the aim. The shot arms only while the cue's angle
 * stays put and the finger moves straight back, away from the ball.
 * Being far from the ball does not fire, and neither does letting go after a swing.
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
  const newAim = Math.atan2(cueY - fingerY, cueX - fingerX)
  const turned = Math.abs(wrapAngle(newAim - drawn.aim))
  const dist = Math.hypot(fingerX - cueX, fingerY - cueY)
  const prev = Math.hypot(fingerX - dx - cueX, fingerY - dy - cueY)
  const grew = dist - prev
  if (turned > 0.12) {
    drawn.aim = newAim
    drawn.travel = 0
    drawn.pull = 0
    drawn.locked = false
    return "aim"
  }
  drawn.aim = newAim
  if (!drawn.locked) {
    if (grew > 0.004) {
      drawn.travel += grew
      if (drawn.travel >= ARM_PULL) {
        drawn.locked = true
        drawn.pull = drawn.travel
      }
      return "pull"
    }
    drawn.travel = 0
    return "aim"
  }
  drawn.pull = Math.max(0, drawn.pull + grew)
  if (drawn.pull < 0.02) {
    drawn.locked = false
    drawn.travel = 0
    drawn.pull = 0
    return "aim"
  }
  return "pull"
}

export function shouldFire(drawn: CueDrag): boolean {
  return drawn.locked && drawn.pull >= FIRE_PULL
}
