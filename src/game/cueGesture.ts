import { cameraAxes } from "./drawTable"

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

/** Radians of cue per pixel dragged on the loupe. Slow, so the circle is a fine adjust. */
export const LOUPE_AIM_GAIN = 0.00115

/**
 * Nudge the cue from a drag inside the loupe.
 * The cue turns with the finger, much more slowly than the same drag on the table.
 * Positive when the finger moves toward the cue's right as the loupe shows it.
 */
export function loupeAimNudge(aim: number, azimuth: number, dx: number, dy: number): number {
  const axes = cameraAxes(azimuth)
  const rx = -Math.sin(aim)
  const ry = Math.cos(aim)
  const screenX = rx * axes.rightX + ry * axes.rightY
  const screenY = -(rx * axes.forwardX + ry * axes.forwardY)
  const span = Math.hypot(screenX, screenY) || 1
  return ((dx * screenX + dy * screenY) / span) * LOUPE_AIM_GAIN
}
