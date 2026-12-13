export interface CueAim {
  aim: number
  /** Finger angle around the cue ball when this touch began. */
  anchor: number
  /** Cue direction when this touch began. Later movement is added to it. */
  baseAim: number
}

function wrapAngle(delta: number): number {
  let value = delta
  while (value > Math.PI) value -= Math.PI * 2
  while (value < -Math.PI) value += Math.PI * 2
  return value
}

/** Start a touch without moving the cue. The direction already on the cue is kept. */
export function beginCueAim(aim: number, fingerX: number, fingerY: number, cueX: number, cueY: number): CueAim {
  const dist = Math.hypot(fingerX - cueX, fingerY - cueY)
  const anchor = dist < 1e-4 ? aim : Math.atan2(cueY - fingerY, cueX - fingerX)
  return { aim, anchor, baseAim: aim }
}

/**
 * Turn the cue by how far the finger orbits the ball, starting from the
 * direction the cue already had. A new touch elsewhere does not jump the aim.
 */
export function applyCueAim(drawn: CueAim, cueX: number, cueY: number, fingerX: number, fingerY: number): number {
  const dist = Math.hypot(fingerX - cueX, fingerY - cueY)
  const fingerAim = dist < 0.02 ? drawn.anchor : Math.atan2(cueY - fingerY, cueX - fingerX)
  drawn.aim = wrapAngle(drawn.baseAim + wrapAngle(fingerAim - drawn.anchor))
  return drawn.aim
}
