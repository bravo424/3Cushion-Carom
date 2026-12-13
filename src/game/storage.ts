import type { Friend, MatchRecord, MatchState, SaveFile, Settings } from "./types"

const KEY = "threecushion.v1"

export function defaultSettings(): Settings {
  return { music: 0.35, sfx: 0.75, musicOn: true, guide: true, locale: "ko", tableView: "3d" }
}

export function emptySave(): SaveFile {
  return {
    version: 1,
    profileName: "나",
    friends: [],
    matches: [],
    settings: defaultSettings(),
    live: null,
  }
}

function isNumberPair(value: unknown): value is [number, number] {
  return Array.isArray(value) && value.length === 2 && value.every((item) => typeof item === "number")
}

function isMatchState(value: unknown): value is MatchState {
  if (!value || typeof value !== "object") return false
  const match = value as MatchState
  return (
    typeof match.id === "string" &&
    (match.mode === "match" || match.mode === "practice") &&
    Array.isArray(match.balls) &&
    match.balls.length === 3 &&
    isNumberPair(match.scores) &&
    isNumberPair(match.innings) &&
    (match.turn === 0 || match.turn === 1)
  )
}

function isRecord(value: unknown): value is MatchRecord {
  if (!value || typeof value !== "object") return false
  const record = value as MatchRecord
  return typeof record.id === "string" && isNumberPair(record.scores) && Array.isArray(record.names)
}

function isFriend(value: unknown): value is Friend {
  if (!value || typeof value !== "object") return false
  const friend = value as Friend
  return typeof friend.id === "string" && typeof friend.name === "string"
}

export function sanitizeSave(value: unknown): SaveFile {
  const base = emptySave()
  if (!value || typeof value !== "object") return base
  const raw = value as Partial<SaveFile>
  const settings = { ...base.settings, ...(raw.settings ?? {}) }
  if (settings.locale !== "ko" && settings.locale !== "en") settings.locale = "ko"
  settings.music = clampUnit(settings.music, base.settings.music)
  settings.sfx = clampUnit(settings.sfx, base.settings.sfx)
  settings.musicOn = Boolean(settings.musicOn)
  settings.guide = settings.guide !== false
  settings.tableView = settings.tableView === "2d" ? "2d" : "3d"
  return {
    version: 1,
    profileName: cleanName(raw.profileName, base.profileName),
    friends: Array.isArray(raw.friends) ? raw.friends.filter(isFriend).slice(0, 80) : [],
    matches: Array.isArray(raw.matches) ? raw.matches.filter(isRecord).slice(0, 200) : [],
    settings,
    live: isMatchState(raw.live) ? raw.live : null,
  }
}

function clampUnit(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback
}

export function cleanName(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback
  const trimmed = value.trim().slice(0, 16)
  return trimmed.length > 0 ? trimmed : fallback
}

export interface StorageStatus {
  save: SaveFile
  persistent: boolean
}

export function loadSave(): StorageStatus {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return { save: emptySave(), persistent: true }
    return { save: sanitizeSave(JSON.parse(raw)), persistent: true }
  } catch {
    return { save: emptySave(), persistent: false }
  }
}

export function writeSave(save: SaveFile): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(save))
    return true
  } catch {
    return false
  }
}

export function readBackup(value: unknown): SaveFile | null {
  if (!value || typeof value !== "object") return null
  if ((value as { version?: unknown }).version !== 1) return null
  return sanitizeSave(value)
}

export function exportName(date = new Date()): string {
  const stamp = date.toISOString().slice(0, 10)
  return `three-cushion-${stamp}.json`
}
