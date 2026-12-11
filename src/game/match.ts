import {
  BALL_DIAMETER,
  BALL_RADIUS,
  CENTER_Y,
  FOOT_SPOT_X,
  HEAD_X,
  TABLE_LENGTH,
  TABLE_WIDTH,
  clamp,
  powerToSpeed,
} from "./constants"
import { applyStrike, cloneBall, restBall, simulate } from "./physics"
import type {
  BallId,
  BallState,
  MatchRecord,
  MatchSnapshot,
  MatchState,
  PlayerIndex,
  ShotLogEntry,
  SimResult,
} from "./types"

export { powerToSpeed }

export function cueBallId(turn: PlayerIndex): BallId {
  return turn === 0 ? "white" : "yellow"
}

export function otherPlayer(player: PlayerIndex): PlayerIndex {
  return player === 0 ? 1 : 0
}

function openingBalls(breaker: PlayerIndex): BallState[] {
  const breakerId = cueBallId(breaker)
  const otherId = cueBallId(otherPlayer(breaker))
  return [
    restBall("white", 0, 0),
    restBall("yellow", 0, 0),
    restBall("red", FOOT_SPOT_X, CENTER_Y),
  ].map((ball) => {
    if (ball.id === breakerId) return restBall(ball.id, HEAD_X + 0.2, TABLE_WIDTH * 0.78)
    if (ball.id === otherId) return restBall(ball.id, HEAD_X, CENTER_Y)
    return ball
  })
}

export function createMatch(options: {
  mode: "match" | "practice"
  raceTo: number
  names: [string, string]
  friendIds: [string | null, string | null]
  breaker: PlayerIndex
}): MatchState {
  const breaker = options.mode === "practice" ? 0 : options.breaker
  return {
    id: crypto.randomUUID(),
    mode: options.mode,
    raceTo: clamp(Math.round(options.raceTo), 1, 100),
    names: options.names,
    friendIds: options.friendIds,
    breaker,
    balls: openingBalls(breaker),
    scores: [0, 0],
    innings: [0, 0],
    highRuns: [0, 0],
    currentRun: 0,
    turn: breaker,
    breakPlaced: false,
    over: false,
    winner: null,
    undo: [],
    shotLog: [],
    startedAt: Date.now(),
  }
}

export function snapshotOf(state: MatchState): MatchSnapshot {
  return {
    balls: state.balls.map(cloneBall),
    scores: [...state.scores],
    innings: [...state.innings],
    highRuns: [...state.highRuns],
    currentRun: state.currentRun,
    turn: state.turn,
    breakPlaced: state.breakPlaced,
    over: state.over,
    winner: state.winner,
    shotLog: state.shotLog.map((entry) => ({ ...entry, ballsHit: [...entry.ballsHit] })),
  }
}

function withSnapshot(state: MatchState, snap: MatchSnapshot): MatchState {
  return {
    ...state,
    balls: snap.balls.map(cloneBall),
    scores: [...snap.scores],
    innings: [...snap.innings],
    highRuns: [...snap.highRuns],
    currentRun: snap.currentRun,
    turn: snap.turn,
    breakPlaced: snap.breakPlaced,
    over: snap.over,
    winner: snap.winner,
    shotLog: snap.shotLog.map((entry) => ({ ...entry, ballsHit: [...entry.ballsHit] })),
  }
}

export function displayInnings(state: MatchState, player: PlayerIndex): number {
  if (state.over) return state.innings[player]
  if (player === state.turn) return state.innings[player] + 1
  return state.innings[player]
}

export function formatAverage(points: number, innings: number): string {
  if (innings <= 0) return "0.000"
  return (points / innings).toFixed(3)
}

export function placeCueBall(state: MatchState, x: number, y: number): MatchState {
  if (state.breakPlaced || state.over) return state
  const id = cueBallId(state.turn)
  const others = state.balls.filter((ball) => ball.id !== id)
  let px = clamp(x, HEAD_X, TABLE_LENGTH - BALL_RADIUS)
  let py = clamp(y, BALL_RADIUS, TABLE_WIDTH - BALL_RADIUS)
  for (let pass = 0; pass < 8; pass++) {
    let clear = true
    for (const other of others) {
      const dx = px - other.x
      const dy = py - other.y
      const dist = Math.hypot(dx, dy)
      if (dist >= BALL_DIAMETER) continue
      clear = false
      if (dist < 1e-6) {
        px = clamp(px + BALL_DIAMETER, HEAD_X, TABLE_LENGTH - BALL_RADIUS)
        continue
      }
      const push = BALL_DIAMETER - dist + 0.0005
      px = clamp(px + (dx / dist) * push, HEAD_X, TABLE_LENGTH - BALL_RADIUS)
      py = clamp(py + (dy / dist) * push, BALL_RADIUS, TABLE_WIDTH - BALL_RADIUS)
    }
    if (clear) break
  }
  return {
    ...state,
    balls: state.balls.map((ball) => (ball.id === id ? restBall(id, px, py) : ball)),
  }
}

export function settleShot(
  state: MatchState,
  sim: Pick<SimResult, "balls" | "scored" | "cushionsBeforeSecond" | "ballsHit">,
): MatchState {
  const turn = state.turn
  const scores: [number, number] = [...state.scores]
  const innings: [number, number] = [...state.innings]
  const highRuns: [number, number] = [...state.highRuns]
  let currentRun = state.currentRun
  let nextTurn = turn
  let over = state.over
  let winner = state.winner
  const entry: ShotLogEntry = {
    turn,
    scored: sim.scored,
    cushions: sim.cushionsBeforeSecond,
    ballsHit: [...sim.ballsHit],
  }

  if (sim.scored) {
    scores[turn] += 1
    currentRun += 1
    highRuns[turn] = Math.max(highRuns[turn], currentRun)
    if (scores[turn] >= state.raceTo) {
      innings[turn] += 1
      over = true
      winner = turn
    }
  } else {
    highRuns[turn] = Math.max(highRuns[turn], currentRun)
    innings[turn] += 1
    currentRun = 0
    if (state.mode === "match") nextTurn = otherPlayer(turn)
  }

  return {
    ...state,
    balls: sim.balls.map(cloneBall),
    scores,
    innings,
    highRuns,
    currentRun,
    turn: nextTurn,
    over,
    winner,
    breakPlaced: true,
    shotLog: [...state.shotLog, entry].slice(-40),
  }
}

export function commitShot(
  state: MatchState,
  angle: number,
  speed: number,
  follow: number,
  side: number,
): { match: MatchState; sim: SimResult } {
  const prior = snapshotOf(state)
  const balls = state.balls.map(cloneBall)
  const cue = balls.find((ball) => ball.id === cueBallId(state.turn))
  if (!cue || state.over) return { match: state, sim: simulate(balls, cueBallId(state.turn), { maxTime: 0.01 }) }
  applyStrike(cue, angle, speed, follow, side)
  const sim = simulate(balls, cue.id)
  const next = settleShot(state, sim)
  next.undo = [...state.undo, prior].slice(-25)
  return { match: next, sim }
}

export function guideShot(
  balls: BallState[],
  cueId: BallId,
  angle: number,
  speed: number,
  follow: number,
  side: number,
): SimResult {
  const next = balls.map(cloneBall)
  const cue = next.find((ball) => ball.id === cueId)
  if (!cue) return simulate(next, cueId, { maxTime: 0.01 })
  applyStrike(cue, angle, speed, follow, side)
  return simulate(next, cueId, { maxTime: 6.5, stopAfterSecondBall: true, dt: 1 / 180 })
}

export function undoShot(state: MatchState): MatchState {
  const prior = state.undo[state.undo.length - 1]
  if (!prior) return state
  return { ...withSnapshot(state, prior), undo: state.undo.slice(0, -1) }
}

export function toRecord(state: MatchState, playedAt = Date.now()): MatchRecord {
  return {
    id: state.id,
    playedAt,
    mode: state.mode,
    raceTo: state.raceTo,
    names: [...state.names],
    friendIds: [...state.friendIds],
    scores: [...state.scores],
    innings: [...state.innings],
    highRuns: [...state.highRuns],
    winner: state.winner,
  }
}

export function endPractice(state: MatchState): MatchState {
  if (state.mode !== "practice" || state.over) return state
  const innings: [number, number] = [...state.innings]
  const highRuns: [number, number] = [...state.highRuns]
  highRuns[0] = Math.max(highRuns[0], state.currentRun)
  innings[0] += 1
  return { ...state, innings, highRuns, currentRun: 0, over: true, winner: null }
}
