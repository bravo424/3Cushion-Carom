import { useRef, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import { Frame } from "@/components/Frame"
import { ballName, formatWhen } from "@/game/format"
import { createMatch, formatAverage } from "@/game/match"
import { cleanName, exportName, readBackup } from "@/game/storage"
import { friendRecord, namedRecord } from "@/game/stats"
import type { Friend, MatchRecord, MatchState, PlayerIndex, SaveFile } from "@/game/types"
import { t, type Locale } from "@/i18n/copy"

interface ShellProps {
  locale: Locale
  musicOn: boolean
  onToggleMusic: () => void
  onLocale: () => void
  onBack?: () => void
}

const RACES = [5, 10, 15, 30, 40]

export function HomeScreen({
  save,
  onContinue,
  onSetup,
  onHistory,
  onFriends,
  onRules,
  onProfile,
  storageOk,
  ...shell
}: ShellProps & {
  save: SaveFile
  storageOk: boolean
  onContinue: () => void
  onSetup: (mode: "match" | "practice") => void
  onHistory: () => void
  onFriends: () => void
  onRules: () => void
  onProfile: (name: string) => void
}) {
  const locale = shell.locale
  const record = namedRecord(save.matches, save.profileName)
  const live = save.live
  const [draftName, setDraftName] = useState(save.profileName)
  return (
    <Frame {...shell}>
      <div className="flex min-h-[calc(100dvh-3.5rem)] flex-col gap-8 pt-4">
        <div>
          <p className="text-[11px] tracking-[0.38em] text-[#e0c48a] uppercase">{t(locale, "eyebrow")}</p>
          <h1 className="font-heading text-7xl leading-[0.9] text-[#f6edd8] sm:text-8xl">{t(locale, "title")}</h1>
          <p className="mt-3 max-w-sm text-lg text-[#d9cbb6]">{t(locale, "tagline")}</p>
        </div>

        {live && (
          <div className="rounded-3xl border border-[#e6d3b4]/20 bg-[#1b1713] p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs tracking-[0.2em] text-[#e0c48a] uppercase">
                {live.over ? t(locale, "finished") : t(locale, "openMatch")}
              </p>
              <Badge variant="outline">
                {live.scores[0]} {t(locale, "to")} {live.scores[1]}
              </Badge>
            </div>
            <p className="mt-2 font-heading text-3xl">
              {live.names[0]} <span className="text-[#b7ab9a]">{t(locale, "to")}</span> {live.names[1]}
            </p>
            <Button type="button" className="mt-4 h-11 w-full" onClick={onContinue}>
              {live.over ? t(locale, "viewResult") : t(locale, "continue")}
            </Button>
          </div>
        )}

        <div className="space-y-2">
          <Button type="button" className="h-12 w-full text-base" onClick={() => onSetup("match")}>
            {t(locale, "newMatch")}
          </Button>
          <Button type="button" variant="outline" className="h-12 w-full text-base" onClick={() => onSetup("practice")}>
            {t(locale, "practice")}
          </Button>
          <div className="grid grid-cols-3 gap-2">
            <Button type="button" variant="ghost" onClick={onHistory}>
              {t(locale, "history")}
            </Button>
            <Button type="button" variant="ghost" onClick={onFriends}>
              {t(locale, "friends")}
            </Button>
            <Button type="button" variant="ghost" onClick={onRules}>
              {t(locale, "rules")}
            </Button>
          </div>
        </div>

        <Separator />

        <div className="space-y-3">
          <Label htmlFor="profile-name">{t(locale, "profile")}</Label>
          <Input
            id="profile-name"
            value={draftName}
            maxLength={16}
            onChange={(event) => setDraftName(event.target.value.slice(0, 16))}
            onBlur={() => {
              const cleaned = cleanName(draftName, save.profileName)
              setDraftName(cleaned)
              onProfile(cleaned)
            }}
          />
          <p className="text-sm text-[#b7ab9a]">
            {record.played > 0
              ? `${record.wins}${t(locale, "wins")} ${record.losses}${t(locale, "losses")} · ${t(locale, "average")} ${formatAverage(record.points, record.innings)}`
              : t(locale, "savedLocally")}
          </p>
          {record.played > 0 && <p className="text-sm text-[#8d8274]">{t(locale, "savedLocally")}</p>}
          {!storageOk && <p className="text-sm text-[#e7b2a8]">{t(locale, "storageError")}</p>}
        </div>
        <p className="mt-auto pb-2 text-center text-xs tracking-[0.16em] text-[#8d8274]">made by bravo424</p>
      </div>
    </Frame>
  )
}

export function SetupScreen({
  mode,
  save,
  onStart,
  ...shell
}: ShellProps & {
  mode: "match" | "practice"
  save: SaveFile
  onStart: (match: MatchState, friend: Friend | null) => void
}) {
  const locale = shell.locale
  const [name1, setName1] = useState(save.profileName)
  const [name2, setName2] = useState("")
  const [friend2, setFriend2] = useState<string | null>(null)
  const [race, setRace] = useState(15)
  const [breaker, setBreaker] = useState<PlayerIndex>(0)
  const [remember, setRemember] = useState(true)

  function chooseFriend(id: string) {
    if (!id) {
      setFriend2(null)
      return
    }
    const friend = save.friends.find((item) => item.id === id)
    if (!friend) return
    setFriend2(friend.id)
    setName2(friend.name)
  }

  function start() {
    const left = cleanName(name1, save.profileName)
    const right = cleanName(name2, t(locale, "guest"))
    let friend: Friend | null = null
    let friendId = friend2
    if (mode === "match" && remember && !friendId && cleanName(name2, "") !== "") {
      friend = { id: crypto.randomUUID(), name: right, createdAt: Date.now() }
      friendId = friend.id
    }
    const match = createMatch({
      mode,
      raceTo: race,
      names: mode === "practice" ? [left, t(locale, "practice")] : [left, right],
      friendIds: [null, mode === "match" ? friendId : null],
      breaker,
    })
    onStart(match, friend)
  }

  return (
    <Frame {...shell}>
      <div className="space-y-6 pt-2">
        <div>
          <p className="text-[11px] tracking-[0.28em] text-[#e0c48a] uppercase">
            {mode === "practice" ? t(locale, "practice") : t(locale, "newMatch")}
          </p>
          <h1 className="font-heading text-5xl">{mode === "practice" ? t(locale, "practice") : t(locale, "newMatch")}</h1>
          <p className="mt-2 text-sm text-[#b7ab9a]">{mode === "practice" ? t(locale, "practiceBlurb") : t(locale, "matchBlurb")}</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="p1">{t(locale, "player1")}</Label>
          <Input id="p1" value={name1} maxLength={16} onChange={(event) => setName1(event.target.value)} />
        </div>
        {mode === "match" && (
          <>
            <div className="space-y-2">
              <Label htmlFor="p2">{t(locale, "player2")}</Label>
              <Input id="p2" value={name2} maxLength={16} placeholder={t(locale, "guest")} onChange={(event) => {
                setName2(event.target.value)
                setFriend2(null)
              }} />
            </div>
            {save.friends.length > 0 && (
              <div className="space-y-2">
                <Label htmlFor="friend-pick">{t(locale, "pickFriend")}</Label>
                <select
                  id="friend-pick"
                  className="h-10 w-full rounded-lg border border-input bg-transparent px-2 text-sm"
                  value={friend2 ?? ""}
                  onChange={(event) => chooseFriend(event.target.value)}
                >
                  <option value="">{t(locale, "none")}</option>
                  {save.friends.map((friend) => (
                    <option key={friend.id} value={friend.id}>
                      {friend.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="remember">{t(locale, "saveFriend")}</Label>
              <Switch id="remember" checked={remember} onCheckedChange={setRemember} />
            </div>
            <div className="space-y-2">
              <p className="text-sm">{t(locale, "whoBreaks")}</p>
              <div className="grid grid-cols-2 gap-2">
                <Button type="button" variant={breaker === 0 ? "default" : "outline"} onClick={() => setBreaker(0)}>
                  {ballName("white", locale)}
                </Button>
                <Button type="button" variant={breaker === 1 ? "default" : "outline"} onClick={() => setBreaker(1)}>
                  {ballName("yellow", locale)}
                </Button>
              </div>
            </div>
          </>
        )}
        <div className="space-y-2">
          <p className="text-sm">{t(locale, "raceTo")}</p>
          <div className="grid grid-cols-5 gap-1.5">
            {RACES.map((value) => (
              <Button key={value} type="button" variant={race === value ? "default" : "outline"} onClick={() => setRace(value)}>
                {value}
              </Button>
            ))}
          </div>
        </div>
        <Button type="button" className="h-12 w-full text-base" onClick={start}>
          {mode === "practice" ? t(locale, "startPractice") : t(locale, "start")}
        </Button>
      </div>
    </Frame>
  )
}

export function HistoryScreen({
  save,
  onDelete,
  ...shell
}: ShellProps & { save: SaveFile; onDelete: (id: string) => void }) {
  const locale = shell.locale
  const [pending, setPending] = useState<MatchRecord | null>(null)
  return (
    <Frame {...shell}>
      <div className="space-y-4 pt-2">
        <h1 className="font-heading text-5xl">{t(locale, "history")}</h1>
        {save.matches.length === 0 && (
          <div className="rounded-3xl border border-dashed border-[#e6d3b4]/25 px-4 py-10 text-center">
            <BallRow />
            <p className="mt-4 text-[#b7ab9a]">{t(locale, "noHistory")}</p>
          </div>
        )}
        <div className="space-y-2">
          {save.matches.map((match) => (
            <article key={match.id} className="rounded-3xl border border-[#e6d3b4]/15 bg-[#1b1713] p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-[#8d8274]">{formatWhen(match.playedAt, locale)}</p>
                  <p className="mt-1 text-lg">
                    {match.names[0]} <span className="text-[#e0c48a]">{match.scores[0]}</span>
                    <span className="text-[#8d8274]"> {t(locale, "to")} </span>
                    <span className="text-[#e0c48a]">{match.scores[1]}</span> {match.names[1]}
                  </p>
                  <p className="text-sm text-[#b7ab9a]">
                    {match.mode === "practice" ? t(locale, "practice") : `${t(locale, "raceTo")} ${match.raceTo}`}
                    {" · "}
                    {t(locale, "average")} {formatAverage(match.scores[0], match.innings[0])} / {formatAverage(match.scores[1], match.innings[1])}
                    {" · "}
                    {t(locale, "highRun")} {match.highRuns[0]}/{match.highRuns[1]}
                  </p>
                </div>
                <Button type="button" variant="ghost" size="sm" onClick={() => setPending(match)}>
                  {t(locale, "delete")}
                </Button>
              </div>
            </article>
          ))}
        </div>
      </div>
      <Dialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t(locale, "delete")}</DialogTitle>
            <DialogDescription>{t(locale, "confirmDeleteMatch")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPending(null)}>
              {t(locale, "cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (pending) onDelete(pending.id)
                setPending(null)
              }}
            >
              {t(locale, "delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Frame>
  )
}

export function FriendsScreen({
  save,
  onAdd,
  onDelete,
  onImport,
  ...shell
}: ShellProps & {
  save: SaveFile
  onAdd: (name: string) => void
  onDelete: (id: string) => void
  onImport: (save: SaveFile) => void
}) {
  const locale = shell.locale
  const [name, setName] = useState("")
  const [pending, setPending] = useState<Friend | null>(null)
  const [error, setError] = useState(false)
  const [replace, setReplace] = useState<SaveFile | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  function add() {
    const cleaned = cleanName(name, "")
    if (!cleaned) return
    onAdd(cleaned)
    setName("")
  }

  return (
    <Frame {...shell}>
      <div className="space-y-5 pt-2">
        <h1 className="font-heading text-5xl">{t(locale, "friends")}</h1>
        <p className="text-sm leading-relaxed text-[#b7ab9a]">{t(locale, "friendNote")}</p>
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            add()
          }}
        >
          <Input
            value={name}
            maxLength={16}
            placeholder={t(locale, "friendName")}
            aria-label={t(locale, "friendName")}
            onChange={(event) => setName(event.target.value)}
          />
          <Button type="submit">{t(locale, "addFriend")}</Button>
        </form>
        {save.friends.length === 0 && <p className="text-sm text-[#b7ab9a]">{t(locale, "noFriends")}</p>}
        <div className="space-y-2">
          {save.friends.map((friend) => {
            const record = friendRecord(save.matches, friend.id)
            return (
              <article key={friend.id} className="flex items-center justify-between gap-3 rounded-3xl border border-[#e6d3b4]/15 bg-[#1b1713] p-4">
                <div>
                  <p className="text-lg">{friend.name}</p>
                  <p className="text-sm text-[#b7ab9a]">
                    {record.wins}
                    {t(locale, "wins")} {record.losses}
                    {t(locale, "losses")}
                    {record.played > 0 ? ` · ${t(locale, "average")} ${formatAverage(record.points, record.innings)}` : ""}
                  </p>
                </div>
                <Button type="button" variant="ghost" size="sm" onClick={() => setPending(friend)}>
                  {t(locale, "delete")}
                </Button>
              </article>
            )
          })}
        </div>
        <Separator />
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              const blob = new Blob([JSON.stringify(save, null, 2)], { type: "application/json" })
              const url = URL.createObjectURL(blob)
              const link = document.createElement("a")
              link.href = url
              link.download = exportName()
              link.click()
              URL.revokeObjectURL(url)
            }}
          >
            {t(locale, "exportBackup")}
          </Button>
          <Button type="button" variant="outline" onClick={() => fileRef.current?.click()}>
            {t(locale, "importBackup")}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ""
              if (!file) return
              void file.text().then((text) => {
                try {
                  const next = readBackup(JSON.parse(text))
                  if (!next) {
                    setError(true)
                    return
                  }
                  setReplace(next)
                } catch {
                  setError(true)
                }
              })
            }}
          />
        </div>
        {error && <p className="text-sm text-[#e7b2a8]">{t(locale, "importFailed")}</p>}
      </div>
      <Dialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{pending?.name}</DialogTitle>
            <DialogDescription>{t(locale, "confirmDeleteFriend")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPending(null)}>
              {t(locale, "cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (pending) onDelete(pending.id)
                setPending(null)
              }}
            >
              {t(locale, "delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={replace !== null} onOpenChange={(open) => !open && setReplace(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t(locale, "importBackup")}</DialogTitle>
            <DialogDescription>{t(locale, "replaceBackup")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setReplace(null)}>
              {t(locale, "cancel")}
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (replace) onImport(replace)
                setReplace(null)
                setError(false)
              }}
            >
              {t(locale, "confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Frame>
  )
}

export function RulesScreen(props: ShellProps) {
  const locale = props.locale
  const sections = [
    ["ruleScoreTitle", "ruleScore"],
    ["ruleTurnTitle", "ruleTurn"],
    ["rulePlayTitle", "rulePlay"],
    ["ruleSaveTitle", "ruleSave"],
  ] as const
  return (
    <Frame {...props}>
      <div className="space-y-6 pt-2">
        <h1 className="font-heading text-5xl">{t(locale, "rules")}</h1>
        {sections.map(([title, body]) => (
          <section key={title} className="space-y-2">
            <h2 className="font-heading text-3xl text-[#f0d7a2]">{t(locale, title)}</h2>
            <p className="text-sm leading-relaxed text-[#d9cbb6]">{t(locale, body)}</p>
          </section>
        ))}
        <BallRow />
      </div>
    </Frame>
  )
}

function BallRow() {
  return (
    <div className="flex items-center justify-center gap-3" aria-hidden="true">
      <span className="size-8 rounded-full bg-[radial-gradient(circle_at_35%_30%,#fff,#cfc6b8)] shadow" />
      <span className="size-8 rounded-full bg-[radial-gradient(circle_at_35%_30%,#ffe7a2,#c4922a)] shadow" />
      <span className="size-8 rounded-full bg-[radial-gradient(circle_at_35%_30%,#ff8d84,#a52824)] shadow" />
    </div>
  )
}
