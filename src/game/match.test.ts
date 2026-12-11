import { describe, expect, it } from "vitest"
import { createMatch, cueBallId, displayInnings, endPractice, formatAverage, placeCueBall, settleShot, undoShot } from "./match"
import { restBall } from "./physics"
import type { MatchState } from "./types"

function fresh(): MatchState {
  return createMatch({
    mode: "match",
    raceTo: 3,
    names: ["아인", "레오"],
    friendIds: [null, null],
    breaker: 0,
  })
}

describe("match rules", () => {
  it("keeps the turn after a score and ends the match on the race", () => {
    let state = fresh()
    expect(displayInnings(state, 0)).toBe(1)
    expect(formatAverage(0, 0)).toBe("0.000")
    state = settleShot(state, { balls: state.balls, scored: true, cushionsBeforeSecond: 3, ballsHit: ["red", "yellow"] })
    expect(state.turn).toBe(0)
    expect(state.scores).toEqual([1, 0])
    expect(state.currentRun).toBe(1)
    expect(state.over).toBe(false)
    state = settleShot(state, { balls: state.balls, scored: true, cushionsBeforeSecond: 4, ballsHit: ["yellow", "red"] })
    state = settleShot(state, { balls: state.balls, scored: true, cushionsBeforeSecond: 3, ballsHit: ["red", "yellow"] })
    expect(state.over).toBe(true)
    expect(state.winner).toBe(0)
    expect(state.innings[0]).toBe(1)
    expect(state.highRuns[0]).toBe(3)
    expect(formatAverage(3, displayInnings(state, 0))).toBe("3.000")
  })

  it("switches turns on a miss and counts the inning", () => {
    let state = fresh()
    state = settleShot(state, { balls: state.balls, scored: false, cushionsBeforeSecond: 2, ballsHit: ["red"] })
    expect(state.turn).toBe(1)
    expect(state.innings).toEqual([1, 0])
    expect(state.currentRun).toBe(0)
    expect(displayInnings(state, 1)).toBe(1)
  })

  it("undoes the last shot, including a finished match", () => {
    let state = { ...fresh(), raceTo: 1 }
    state = settleShot(state, { balls: state.balls, scored: true, cushionsBeforeSecond: 5, ballsHit: ["red", "yellow"] })
    state.undo = [
      {
        balls: fresh().balls,
        scores: [0, 0],
        innings: [0, 0],
        highRuns: [0, 0],
        currentRun: 0,
        turn: 0,
        breakPlaced: false,
        over: false,
        winner: null,
        shotLog: [],
      },
    ]
    expect(state.over).toBe(true)
    state = undoShot(state)
    expect(state.over).toBe(false)
    expect(state.scores).toEqual([0, 0])
    expect(state.undo).toHaveLength(0)
  })

  it("keeps practice on the same cue ball", () => {
    let state = createMatch({
      mode: "practice",
      raceTo: 10,
      names: ["나", "연습"],
      friendIds: [null, null],
      breaker: 1,
    })
    expect(state.breaker).toBe(0)
    expect(cueBallId(state.turn)).toBe("white")
    state = settleShot(state, { balls: state.balls, scored: false, cushionsBeforeSecond: 1, ballsHit: [] })
    expect(state.turn).toBe(0)
    state = endPractice(state)
    expect(state.over).toBe(true)
    expect(state.winner).toBeNull()
    expect(state.innings[0]).toBe(2)
  })

  it("keeps the break ball inside the baulk and off the other balls", () => {
    const state = placeCueBall(fresh(), 0.2, 0.2)
    const white = state.balls.find((ball) => ball.id === "white")
    const yellow = state.balls.find((ball) => ball.id === "yellow")
    expect(white).toBeTruthy()
    expect(yellow).toBeTruthy()
    expect(white!.x).toBeGreaterThanOrEqual(TABLE_HEAD)
    const gap = Math.hypot(white!.x - yellow!.x, white!.y - yellow!.y)
    expect(gap).toBeGreaterThan(0.06)
  })
})

const TABLE_HEAD = 2.84 * 0.75

describe("resting layout", () => {
  it("spots three separated balls", () => {
    const balls = fresh().balls
    expect(balls.map((ball) => ball.id).sort()).toEqual(["red", "white", "yellow"])
    for (let i = 0; i < balls.length; i++) {
      for (let j = i + 1; j < balls.length; j++) {
        const gap = Math.hypot(balls[i].x - balls[j].x, balls[i].y - balls[j].y)
        expect(gap).toBeGreaterThan(0.0615)
      }
    }
    expect(restBall("red", 1, 1).vx).toBe(0)
  })
})
