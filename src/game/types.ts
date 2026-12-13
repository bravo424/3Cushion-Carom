export type BallId = "white" | "yellow" | "red"
export type PlayerIndex = 0 | 1
export type Rail = "left" | "right" | "bottom" | "top"

export interface BallState {
  id: BallId
  x: number
  y: number
  vx: number
  vy: number
  /** Angular velocity about the table axes. wx/wy are rolling spin; wz is sidespin (CCW positive). */
  wx: number
  wy: number
  wz: number
}

export interface Sample {
  t: number
  balls: { id: BallId; x: number; y: number; wx: number; wy: number; wz: number }[]
}

export interface SimEvent {
  t: number
  type: "cushion" | "ball"
  ballId?: BallId
  speed: number
  cushionsBeforeSecond: number
  /** Cue-ball position when it meets another ball. */
  x?: number
  y?: number
}

export interface SimResult {
  samples: Sample[]
  events: SimEvent[]
  balls: BallState[]
  scored: boolean
  cushionsBeforeSecond: number
  cushionHits: number
  ballsHit: BallId[]
  /** 1 is a full-ball hit, 0 is a feather. Null when the cue ball never meets another ball. */
  thickness: number | null
}

export interface ShotLogEntry {
  turn: PlayerIndex
  scored: boolean
  cushions: number
  ballsHit: BallId[]
}

export interface MatchSnapshot {
  balls: BallState[]
  scores: [number, number]
  innings: [number, number]
  highRuns: [number, number]
  currentRun: number
  turn: PlayerIndex
  breakPlaced: boolean
  over: boolean
  winner: PlayerIndex | null
  shotLog: ShotLogEntry[]
}

export interface MatchState {
  id: string
  mode: "match" | "practice"
  raceTo: number
  names: [string, string]
  friendIds: [string | null, string | null]
  breaker: PlayerIndex
  balls: BallState[]
  scores: [number, number]
  /** Innings already closed. The open inning is not included. */
  innings: [number, number]
  highRuns: [number, number]
  currentRun: number
  turn: PlayerIndex
  breakPlaced: boolean
  over: boolean
  winner: PlayerIndex | null
  undo: MatchSnapshot[]
  shotLog: ShotLogEntry[]
  startedAt: number
}

export interface Friend {
  id: string
  name: string
  createdAt: number
}

export interface MatchRecord {
  id: string
  playedAt: number
  mode: "match" | "practice"
  raceTo: number
  names: [string, string]
  friendIds: [string | null, string | null]
  scores: [number, number]
  innings: [number, number]
  highRuns: [number, number]
  winner: PlayerIndex | null
}

export interface Settings {
  music: number
  sfx: number
  musicOn: boolean
  guide: boolean
  locale: "ko" | "en"
  /** Flat portrait table, or the orbiting 3D view. */
  tableView: "2d" | "3d"
}

export interface SaveFile {
  version: 1
  profileName: string
  friends: Friend[]
  matches: MatchRecord[]
  settings: Settings
  live: MatchState | null
}
