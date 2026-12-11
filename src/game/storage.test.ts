import { beforeEach, describe, expect, it, vi } from "vitest"
import { emptySave, loadSave, sanitizeSave, writeSave } from "./storage"

const memory = new Map<string, string>()

beforeEach(() => {
  memory.clear()
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => {
      memory.set(key, value)
    },
    removeItem: (key: string) => {
      memory.delete(key)
    },
  })
})

describe("save file", () => {
  it("round-trips a live match through localStorage", () => {
    const save = emptySave()
    save.profileName = "민"
    save.friends.push({ id: "f1", name: "레오", createdAt: 10 })
    save.live = {
      id: "m1",
      mode: "match",
      raceTo: 10,
      names: ["민", "레오"],
      friendIds: [null, "f1"],
      breaker: 0,
      balls: [
        { id: "white", x: 1, y: 1, vx: 0, vy: 0, wx: 0, wy: 0, wz: 0 },
        { id: "yellow", x: 2, y: 0.7, vx: 0, vy: 0, wx: 0, wy: 0, wz: 0 },
        { id: "red", x: 0.7, y: 0.7, vx: 0, vy: 0, wx: 0, wy: 0, wz: 0 },
      ],
      scores: [2, 1],
      innings: [1, 1],
      highRuns: [2, 1],
      currentRun: 0,
      turn: 0,
      breakPlaced: true,
      over: false,
      winner: null,
      undo: [],
      shotLog: [],
      startedAt: 10,
    }
    expect(writeSave(save)).toBe(true)
    const loaded = loadSave()
    expect(loaded.persistent).toBe(true)
    expect(loaded.save.profileName).toBe("민")
    expect(loaded.save.live?.scores).toEqual([2, 1])
    expect(loaded.save.friends[0]?.name).toBe("레오")
  })

  it("drops a corrupt live match instead of throwing", () => {
    const save = sanitizeSave({ version: 1, live: { id: 4 }, profileName: "  " })
    expect(save.live).toBeNull()
    expect(save.profileName).toBe("나")
  })
})
