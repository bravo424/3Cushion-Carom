import type { Friend, MatchRecord, PlayerIndex } from "./types"

export interface SideRecord {
  played: number
  wins: number
  losses: number
  points: number
  innings: number
  highRun: number
}

export function emptyRecord(): SideRecord {
  return { played: 0, wins: 0, losses: 0, points: 0, innings: 0, highRun: 0 }
}

function addSide(record: SideRecord, match: MatchRecord, side: PlayerIndex): void {
  const other: PlayerIndex = side === 0 ? 1 : 0
  record.played += 1
  record.points += match.scores[side]
  record.innings += match.innings[side]
  record.highRun = Math.max(record.highRun, match.highRuns[side])
  if (match.winner === side) record.wins += 1
  else if (match.winner === other) record.losses += 1
}

export function friendRecord(matches: MatchRecord[], friendId: string): SideRecord {
  const record = emptyRecord()
  for (const match of matches) {
    if (match.mode !== "match") continue
    if (match.friendIds[0] === friendId) addSide(record, match, 0)
    else if (match.friendIds[1] === friendId) addSide(record, match, 1)
  }
  return record
}

export function namedRecord(matches: MatchRecord[], name: string): SideRecord {
  const record = emptyRecord()
  for (const match of matches) {
    if (match.mode !== "match") continue
    if (match.names[0] === name && match.names[1] !== name) addSide(record, match, 0)
    else if (match.names[1] === name && match.names[0] !== name) addSide(record, match, 1)
  }
  return record
}

export function matchesForFriend(matches: MatchRecord[], friend: Friend): MatchRecord[] {
  return matches.filter(
    (match) => match.friendIds[0] === friend.id || match.friendIds[1] === friend.id,
  )
}
