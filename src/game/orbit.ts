import { clamp } from "./constants"

export interface TableViewAngle {
  azimuth: number
  polar: number
}

/** Default view sits at the head of the table and looks down the cloth. */
export const HOME_VIEW: TableViewAngle = { azimuth: Math.PI / 2, polar: 0.96 }

const MIN_POLAR = 0.58
const MAX_POLAR = 1.22

/** 1 is the starting camera distance. Larger is closer. */
/** Farther than the old 0.7 stop, so a pinch can show the whole table smaller. */
export const MIN_ZOOM = 0.5
export const MAX_ZOOM = 3.6

/**
 * Two fingers on the glass, then a slide or a tilt of the phone.
 * Horizontal movement orbits the table. Vertical movement raises and lowers the view.
 */
export function orbitFromGesture(
  start: TableViewAngle,
  fingerDx: number,
  fingerDy: number,
  yawDelta: number,
  pitchDelta: number,
): TableViewAngle {
  return {
    azimuth: start.azimuth - fingerDx * 0.006 - yawDelta,
    polar: clamp(start.polar + fingerDy * 0.0045 + pitchDelta, MIN_POLAR, MAX_POLAR),
  }
}

/** Fingers moving apart zoom in. Fingers moving together zoom out. */
export function zoomFromPinch(startZoom: number, startSpan: number, span: number): number {
  if (startSpan < 24) return clamp(startZoom, MIN_ZOOM, MAX_ZOOM)
  return clamp(startZoom * (span / startSpan), MIN_ZOOM, MAX_ZOOM)
}
