/** Playing surface of a match carom table, in meters. */
export const TABLE_LENGTH = 2.84
export const TABLE_WIDTH = 1.42

export const BALL_DIAMETER = 0.0615
export const BALL_RADIUS = BALL_DIAMETER / 2

export const GRAVITY = 9.81
export const MU_SLIDE = 0.15
/** Rolling resistance. A 1 m/s ball dies in about a meter; a hard shot still runs. */
export const MU_ROLL = 0.028
/** Extra drag while rolling, per (m/s). Light at the top end so a hard shot still runs. */
export const ROLL_DRAG = 0.04
export const REST_BALL = 0.96
export const REST_CUSHION = 0.9
export const MU_CUSHION = 0.13
export const MU_BALL = 0.045

/** I / m for a solid sphere, 2/5 R². */
export const INERTIA = 0.4 * BALL_RADIUS * BALL_RADIUS

/** Head string sits one quarter of the length in from the head cushion. */
export const HEAD_X = TABLE_LENGTH * 0.75
export const FOOT_SPOT_X = TABLE_LENGTH * 0.25
export const CENTER_X = TABLE_LENGTH * 0.5
export const CENTER_Y = TABLE_WIDTH * 0.5

export const STOP_SPEED = 0.018
export const MAX_SIM_TIME = 18
export const SIM_DT = 1 / 240
export const SAMPLE_DT = 1 / 60

export const MIN_SPEED = 0.45
export const MAX_SPEED = 9.4
/** Wall-clock scale for shot playback. The phone-filling table makes 1 m/s look like a sprint. */
export const SHOT_PLAYBACK = 0.58

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** Power is 0–1. Squared so the soft end of the gauge is finer. */
export function powerToSpeed(power: number): number {
  const t = clamp(power, 0, 1)
  return MIN_SPEED + t * t * (MAX_SPEED - MIN_SPEED)
}

/** The bottom gauge reads 0–100. Zero is not a shot. */
export function gaugeToPower(gauge: number): number {
  return clamp(Math.round(gauge), 0, 100) / 100
}
