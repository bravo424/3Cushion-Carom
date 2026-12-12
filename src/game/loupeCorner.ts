import { TABLE_LENGTH, TABLE_WIDTH } from "./constants"
import type { TableOrientation } from "./drawTable"

export type LoupeCorner = "tl" | "tr" | "bl" | "br"

const ORDER: LoupeCorner[] = ["bl", "tl", "tr", "br"]

function anchors(orientation: TableOrientation): Record<LoupeCorner, { x: number; y: number }> {
  const along = 0.38
  const across = 0.3
  if (orientation === "portrait") {
    return {
      tl: { x: along, y: across },
      tr: { x: along, y: TABLE_WIDTH - across },
      bl: { x: TABLE_LENGTH - along, y: across },
      br: { x: TABLE_LENGTH - along, y: TABLE_WIDTH - across },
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

/**
 * Keep the magnifier in a corner that no ball is sitting in.
 * It returns to the lower left once that corner is empty again.
 */
export function loupeCorner(
  balls: { x: number; y: number }[],
  orientation: TableOrientation,
  current: LoupeCorner,
): LoupeCorner {
  const spots = anchors(orientation)
  const gap = (corner: LoupeCorner) => clearance(balls, spots[corner])
  const here = gap(current)
  if (current !== "bl" && gap("bl") > 0.52 && here > 0.42) return "bl"
  if (here > 0.42) return current
  let best: LoupeCorner = current
  let bestGap = here
  for (const corner of ORDER) {
    const next = gap(corner)
    if (next > bestGap + 0.06) {
      best = corner
      bestGap = next
    }
  }
  return best
}
