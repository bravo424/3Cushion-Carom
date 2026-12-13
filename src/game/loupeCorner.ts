import { TABLE_LENGTH, TABLE_WIDTH } from "./constants"
import type { TableOrientation } from "./drawTable"

export type LoupeCorner = "tl" | "tr" | "bl" | "br"

const LOUPE_ORDER: LoupeCorner[] = ["bl", "tl", "tr", "br"]
const SPIN_ORDER: LoupeCorner[] = ["br", "tr", "tl", "bl"]

function anchors(orientation: TableOrientation): Record<LoupeCorner, { x: number; y: number }> {
  const along = 0.26
  const across = 0.22
  if (orientation === "portrait") {
    // Upright table, head at the bottom. Screen-right is decreasing y, matching the 3D view.
    return {
      tl: { x: along, y: TABLE_WIDTH - across },
      tr: { x: along, y: across },
      bl: { x: TABLE_LENGTH - along, y: TABLE_WIDTH - across },
      br: { x: TABLE_LENGTH - along, y: across },
    }
  }
  return {
    tl: { x: along, y: TABLE_WIDTH - across },
    tr: { x: TABLE_LENGTH - along, y: TABLE_WIDTH - across },
    bl: { x: along, y: across },
    br: { x: TABLE_LENGTH - along, y: across },
  }
}

function clearance(balls: { x: number; y: number }[], spot: { x: number; y: number }): number {
  let gap = Number.POSITIVE_INFINITY
  for (const ball of balls) gap = Math.min(gap, Math.hypot(ball.x - spot.x, ball.y - spot.y))
  return gap
}

function pickCorner(
  gap: (corner: LoupeCorner) => number,
  current: LoupeCorner,
  home: LoupeCorner,
  order: LoupeCorner[],
  blocked: ReadonlySet<LoupeCorner>,
  leaveAt: number,
  homeAt: number,
): LoupeCorner {
  const open = (corner: LoupeCorner) => !blocked.has(corner) && gap(corner) > leaveAt
  if (open(home) && gap(home) > homeAt && (current === home || open(current))) return home
  if (open(current)) return current
  for (const corner of order) if (open(corner)) return corner
  let best = current
  let bestGap = blocked.has(current) ? -1 : gap(current)
  for (const corner of order) {
    if (blocked.has(corner)) continue
    const next = gap(corner)
    if (next > bestGap + 0.06) {
      best = corner
      bestGap = next
    }
  }
  return best
}

/**
 * Keep the magnifier in a corner that no ball is sitting in.
 * It returns to the lower left once that corner is empty again.
 */
export function loupeCorner(
  balls: { x: number; y: number }[],
  orientation: TableOrientation,
  current: LoupeCorner,
  avoid?: LoupeCorner,
): LoupeCorner {
  const spots = anchors(orientation)
  const gap = (corner: LoupeCorner) => clearance(balls, spots[corner])
  const blocked = new Set<LoupeCorner>()
  if (avoid) blocked.add(avoid)
  return pickCorner(gap, current, "bl", LOUPE_ORDER, blocked, 0.42, 0.52)
}

/** Magnifier prefers the lower left. The spin pad prefers the lower right. They never share a corner. */
export function placeControls(
  balls: { x: number; y: number }[],
  orientation: TableOrientation,
  loupeAt: LoupeCorner,
  spinAt: LoupeCorner,
): { loupe: LoupeCorner; spin: LoupeCorner } {
  const spots = anchors(orientation)
  const gap = (corner: LoupeCorner) => clearance(balls, spots[corner])
  const loupe = pickCorner(gap, loupeAt, "bl", LOUPE_ORDER, new Set(), 0.42, 0.52)
  const spin = pickCorner(gap, spinAt, "br", SPIN_ORDER, new Set([loupe]), 0.46, 0.54)
  return { loupe, spin }
}
