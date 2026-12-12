import { useEffect, useMemo, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { Frame } from "@/components/Frame"
import { SpinPad } from "@/components/SpinPad"
import { LoupeView, TableView } from "@/components/TableView"
import type { TableOrientation } from "@/game/drawTable"
import { TableAudio } from "@/audio/tableAudio"
import { clamp, powerToSpeed } from "@/game/constants"
import { formatThickness } from "@/game/format"
import {
  commitShot,
  cueBallId,
  displayInnings,
  endPractice,
  formatAverage,
  guideShot,
  placeCueBall,
  undoShot,
} from "@/game/match"
import { cushionsVisibleAt, sampleAt } from "@/game/physics"
import type { BallId, MatchState, Settings, SimResult } from "@/game/types"
import { t, type Locale } from "@/i18n/copy"

interface PlayScreenProps {
  match: MatchState
  settings: Settings
  audio: TableAudio
  onMatch: (match: MatchState) => void
  onSettings: (partial: Partial<Settings>) => void
  onExit: () => void
  onRematch: () => void
  onHistory: () => void
}

export function PlayScreen({ match, settings, audio, onMatch, onSettings, onExit, onRematch, onHistory }: PlayScreenProps) {
  const locale = settings.locale
  const [aim, setAim] = useState(Math.PI)
  const [power, setPower] = useState(0.46)
  const [side, setSide] = useState(0)
  const [follow, setFollow] = useState(0)
  const [sim, setSim] = useState<SimResult | null>(null)
  const [override, setOverride] = useState<{ id: BallId; x: number; y: number }[] | null>(null)
  const [cushions, setCushions] = useState<number | null>(null)
  const [guide, setGuide] = useState<SimResult | null>(null)
  const [resultOpen, setResultOpen] = useState(match.over)
  const [shownMatch, setShownMatch] = useState<MatchState | null>(null)
  const [orientation, setOrientation] = useState<TableOrientation>("portrait")
  const narrow = useNarrow()
  const skipRef = useRef(false)
  const aimDrag = useRef<number | null>(null)
  const shotCue = useRef<BallId>(cueBallId(match.turn))
  const rolling = sim !== null
  const board = shownMatch ?? match
  const cueId = cueBallId(board.turn)

  useEffect(() => {
    if (!settings.guide || rolling || match.over) return
    let dead = false
    const frame = requestAnimationFrame(() => {
      if (dead) return
      setGuide(guideShot(match.balls, cueId, aim, powerToSpeed(power), follow, side))
    })
    return () => {
      dead = true
      cancelAnimationFrame(frame)
    }
  }, [settings.guide, rolling, match, cueId, aim, power, follow, side])

  useEffect(() => {
    if (!sim) return
    skipRef.current = false
    const cue = shotCue.current
    const ended = match.over
    const finalT = sim.samples[sim.samples.length - 1]?.t ?? 0
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const finish = () => {
      setOverride(null)
      setCushions(null)
      setShownMatch(null)
      audio.duck(false)
      if (sim.scored) audio.playScore()
      else audio.playMiss()
      setSim(null)
      if (ended) setResultOpen(true)
    }
    if (reduce || finalT < 0.04) {
      finish()
      return
    }
    audio.duck(true)
    let raf = 0
    let heard = -1
    const start = performance.now()
    const step = (now: number) => {
      const elapsed = skipRef.current ? finalT : Math.min((now - start) / 1000, finalT)
      setOverride(sampleAt(sim, elapsed))
      setCushions(cushionsVisibleAt(sim, elapsed))
      sim.events.forEach((event, index) => {
        if (index <= heard || event.t > elapsed) return
        heard = index
        if (event.type === "cushion" && event.ballId === cue) audio.playCushion(event.speed)
        if (event.type === "ball" && event.ballId) audio.playBall(event.speed)
      })
      if (elapsed < finalT - 0.001) raf = requestAnimationFrame(step)
      else finish()
    }
    raf = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(raf)
      audio.duck(false)
    }
  }, [sim, audio, match.over])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const tag = (event.target as HTMLElement | null)?.tagName
      if (tag === "INPUT" || tag === "TEXTAREA") return
      if ((event.key === " " || event.key === "z" || event.key === "Z") && event.repeat) return
      if (event.key === "a" || event.key === "A") setAim((value) => value - 0.004)
      else if (event.key === "d" || event.key === "D") setAim((value) => value + 0.004)
      else if (event.key === "w" || event.key === "W") setPower((value) => clamp(value + 0.03, 0.08, 1))
      else if (event.key === "s" || event.key === "S") setPower((value) => clamp(value - 0.03, 0.08, 1))
      else if (event.key === "ArrowUp") {
        event.preventDefault()
        setFollow((value) => clamp(value + 0.04, -1, 1))
      } else if (event.key === "ArrowDown") {
        event.preventDefault()
        setFollow((value) => clamp(value - 0.04, -1, 1))
      } else if (event.key === "ArrowLeft") {
        event.preventDefault()
        setSide((value) => clamp(value - 0.04, -1, 1))
      } else if (event.key === "ArrowRight") {
        event.preventDefault()
        setSide((value) => clamp(value + 0.04, -1, 1))
      } else if (event.key === " ") {
        event.preventDefault()
        if (rolling) skipRef.current = true
        else shoot(aim, power)
      } else if (event.key === "z" || event.key === "Z") undo()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  function shoot(angle = aim, nextPower = power) {
    if (rolling || match.over) return
    shotCue.current = cueBallId(match.turn)
    setShownMatch(match)
    const result = commitShot(match, angle, powerToSpeed(nextPower), follow, side)
    onMatch(result.match)
    setOverride(result.sim.samples[0]?.balls ?? null)
    setCushions(0)
    setSim(result.sim)
  }

  function undo() {
    if (rolling || match.undo.length === 0) return
    setSim(null)
    setShownMatch(null)
    setOverride(null)
    setCushions(null)
    onMatch(undoShot(match))
  }

  const balls = override ?? match.balls
  const guidePoints = useMemo(() => {
    if (!guide || rolling) return null
    return guide.samples
      .filter((sample) => sample.t < 3.5)
      .map((sample) => sample.balls.find((ball) => ball.id === cueId))
      .filter((ball): ball is { id: BallId; x: number; y: number } => Boolean(ball))
  }, [guide, rolling, cueId])

  const last = match.shotLog[match.shotLog.length - 1]
  const aiming = !rolling && !match.over
  const prediction = guide && aiming ? describeGuide(guide, locale) : null
  const tableState = {
    balls,
    cueId,
    aimAngle: aim,
    power,
    showCue: aiming,
    placing: !match.breakPlaced && aiming,
    guide: settings.guide ? guidePoints : null,
    cushions: rolling ? cushions : null,
    side,
    orientation,
  }

  return (
    <Frame
      locale={locale}
      musicOn={settings.musicOn}
      onToggleMusic={() => onSettings({ musicOn: !settings.musicOn })}
      onLocale={() => onSettings({ locale: locale === "ko" ? "en" : "ko" })}
      onBack={onExit}
      fill
    >
      <div className="flex min-h-0 flex-1 flex-col gap-2 lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:items-stretch">
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <Scoreboard match={board} locale={locale} rolling={rolling} cushions={cushions} />
          <TableView
            disabled={rolling || match.over}
            forceOrientation={narrow ? "portrait" : undefined}
            onOrientation={setOrientation}
            onAim={(angle, nextPower) => {
              setAim(angle)
              if (nextPower !== null) setPower(nextPower)
            }}
            onShoot={(angle, nextPower) => {
              setAim(angle)
              setPower(nextPower)
              shoot(angle, nextPower)
            }}
            onPlace={(x, y) => onMatch(placeCueBall(match, x, y))}
            state={tableState}
          />
          <div
            className="hidden h-11 touch-none items-center justify-center rounded-full border border-[#e6d3b4]/20 bg-[#1b1713] text-sm text-[#d9cbb6] select-none lg:flex"
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId)
              aimDrag.current = event.clientX
            }}
            onPointerMove={(event) => {
              if (aimDrag.current === null || rolling || match.over) return
              const dx = event.clientX - aimDrag.current
              aimDrag.current = event.clientX
              if (dx !== 0) setAim((value) => value + dx * 0.00115)
            }}
            onPointerUp={() => {
              aimDrag.current = null
            }}
          >
            {t(locale, "fineAim")} · {aimDegrees(aim)}
          </div>
          <p className="shrink-0 text-xs leading-snug text-[#b7ab9a] lg:text-sm">
            {!match.breakPlaced ? t(locale, "placeHint") : t(locale, "aimHint")}
          </p>
          {prediction && <p className="shrink-0 text-xs text-[#f0d7a2] lg:text-sm">{prediction}</p>}
          {last && !rolling && (
            <p className="shrink-0 text-xs text-[#d9cbb6] lg:text-sm">
              {t(locale, "cushion")} {last.cushions} · {last.scored ? t(locale, "point") : t(locale, "miss")}
              {last.ballsHit.length > 0 ? ` · ${last.ballsHit.map((id) => ballDot(id)).join(" ")}` : ""}
            </p>
          )}
        </div>

        <aside className="shrink-0 rounded-3xl border border-[#e6d3b4]/15 bg-[#1b1713]/80 p-2 lg:space-y-4 lg:overflow-auto lg:p-4">
          <div className="flex items-end gap-2 lg:block lg:space-y-4">
            <div className="space-y-1">
              <p className="hidden text-center text-xs tracking-[0.18em] text-[#e0c48a] uppercase lg:block">{t(locale, "loupe")}</p>
              <LoupeView size={narrow ? 76 : 148} state={{ ...tableState, cushions: null }} />
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-[10px] tracking-[0.16em] text-[#e0c48a] uppercase">{t(locale, "power")}</p>
                <p className="text-sm tabular-nums text-[#f6edd8]">{powerToSpeed(power).toFixed(1)} m/s</p>
              </div>
              <div className="hidden lg:block">
                <Slider
                  min={8}
                  max={100}
                  step={1}
                  value={[Math.round(power * 100)]}
                  disabled={!aiming}
                  onValueChange={(value) => {
                    const next = typeof value === "number" ? value : value[0]
                    setPower((next ?? 46) / 100)
                  }}
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="guide-toggle" className="text-xs lg:text-sm">
                  {t(locale, "guide")}
                </label>
                <Switch
                  id="guide-toggle"
                  checked={settings.guide}
                  onCheckedChange={(checked) => onSettings({ guide: checked })}
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <Button type="button" variant="outline" className="h-9" disabled={rolling || match.undo.length === 0} onClick={undo}>
                  {t(locale, "undo")}
                </Button>
                {rolling ? (
                  <Button type="button" variant="outline" className="h-9" onClick={() => (skipRef.current = true)}>
                    {t(locale, "skip")}
                  </Button>
                ) : match.mode === "practice" ? (
                  <Button type="button" variant="outline" className="h-9" onClick={() => onMatch(endPractice(match))}>
                    {t(locale, "endPractice")}
                  </Button>
                ) : (
                  <Button type="button" variant="outline" className="h-9" disabled={!aiming} onClick={() => shoot()}>
                    {t(locale, "shoot")}
                  </Button>
                )}
              </div>
            </div>
            <div className={narrow ? "w-28 shrink-0" : undefined}>
            <SpinPad
              side={side}
              follow={follow}
              locale={locale}
              compact={narrow}
              disabled={!aiming}
              onNudge={(dSide, dFollow) => {
                setSide((value) => clamp(value + dSide, -1, 1))
                setFollow((value) => clamp(value + dFollow, -1, 1))
              }}
              onReset={() => {
                setSide(0)
                setFollow(0)
              }}
            />
            </div>
          </div>
          <p className="mt-2 hidden text-xs leading-relaxed text-[#b7ab9a] lg:block">{t(locale, "guideHint")}</p>
          <p className="mt-1 hidden text-xs text-[#8d8274] lg:block">{t(locale, "keyboardHint")}</p>
        </aside>
      </div>

      <Dialog open={resultOpen && match.over} onOpenChange={setResultOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-heading text-3xl">
              {match.mode === "practice"
                ? t(locale, "practice")
                : match.winner === null
                  ? t(locale, "finished")
                  : `${match.names[match.winner]} ${t(locale, "winner")}`}
            </DialogTitle>
            <DialogDescription>
              {match.scores[0]} {t(locale, "to")} {match.scores[1]} · {t(locale, "highRun")} {match.highRuns[0]}/{match.highRuns[1]}
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3 text-sm">
            {[0, 1].map((index) => (
              <div key={index} className="rounded-2xl bg-black/20 p-3">
                <p className="text-[#e0c48a]">{match.names[index]}</p>
                <p className="font-heading text-4xl text-[#f6edd8]">{match.scores[index]}</p>
                <p className="text-[#b7ab9a]">
                  {t(locale, "average")} {formatAverage(match.scores[index], match.innings[index])}
                </p>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onHistory}>
              {t(locale, "history")}
            </Button>
            <Button type="button" onClick={onRematch}>
              {t(locale, "rematch")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Frame>
  )
}

function Scoreboard({
  match,
  locale,
  rolling,
  cushions,
}: {
  match: MatchState
  locale: Locale
  rolling: boolean
  cushions: number | null
}) {
  return (
    <div className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-stretch gap-2 rounded-3xl border border-[#e6d3b4]/15 bg-[#1b1713]/90 px-2.5 py-2 sm:px-4 sm:py-3">
      <PlayerBlock match={match} locale={locale} player={0} />
      <div className="flex min-w-16 flex-col items-center justify-center px-1 text-center">
        {rolling ? (
          <>
            <p className="font-heading text-4xl leading-none text-[#f6edd8] sm:text-5xl">{cushions ?? 0}</p>
            <p className="text-[10px] tracking-[0.18em] text-[#e0c48a] uppercase">{t(locale, "cushion")}</p>
          </>
        ) : (
          <>
            <p className="font-heading text-3xl leading-none sm:text-4xl">{match.raceTo}</p>
            <p className="text-[10px] tracking-[0.18em] text-[#b7ab9a] uppercase">{t(locale, "raceTo")}</p>
          </>
        )}
      </div>
      <PlayerBlock match={match} locale={locale} player={1} align="right" />
    </div>
  )
}

function PlayerBlock({
  match,
  locale,
  player,
  align = "left",
}: {
  match: MatchState
  locale: Locale
  player: 0 | 1
  align?: "left" | "right"
}) {
  const active = match.turn === player && !match.over
  const innings = displayInnings(match, player)
  return (
    <div className={align === "right" ? "text-right" : "text-left"}>
      <p className={`truncate text-sm ${active ? "text-[#f6edd8]" : "text-[#b7ab9a]"}`}>
        <span className={`mr-1.5 inline-block size-2.5 rounded-full ${player === 0 ? "bg-[#f4efe6]" : "bg-[#e2b43a]"}`} />
        {match.names[player]}
        {active ? ` · ${t(locale, "yourTurn")}` : ""}
      </p>
      <p className="font-heading text-4xl leading-none text-[#f6edd8] sm:text-5xl">{match.scores[player]}</p>
      <p className="mt-1 text-xs text-[#b7ab9a]">
        {t(locale, "average")} {formatAverage(match.scores[player], innings)} ·{" "}
        {locale === "ko" ? `${innings}이닝` : `${innings} ${t(locale, "inning")}`}
      </p>
      <p className="text-xs text-[#8d8274]">
        {t(locale, "highRun")} {match.highRuns[player]}
        {active && match.currentRun > 0 ? ` · ${match.currentRun}` : ""}
      </p>
    </div>
  )
}

function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(true)
  useEffect(() => {
    const query = window.matchMedia("(max-width: 1023px)")
    const apply = () => setNarrow(query.matches)
    apply()
    query.addEventListener("change", apply)
    return () => query.removeEventListener("change", apply)
  }, [])
  return narrow
}

function aimDegrees(angle: number): string {
  let deg = ((angle - Math.PI) * 180) / Math.PI
  deg = ((deg + 540) % 360) - 180
  const rounded = Math.round(deg * 10) / 10
  return `${rounded.toFixed(1)}°`
}

function ballDot(id: BallId): string {
  if (id === "red") return "●"
  if (id === "yellow") return "●"
  return "○"
}

function describeGuide(guideResult: SimResult, locale: Locale): string {
  const cushions = `${t(locale, "cushion")} ${guideResult.cushionsBeforeSecond}`
  const balls =
    guideResult.ballsHit.length >= 2
      ? t(locale, "bothBalls")
      : guideResult.ballsHit.length === 1
        ? t(locale, "oneBall")
        : t(locale, "noBall")
  const verdict =
    guideResult.ballsHit.length >= 2
      ? guideResult.scored
        ? t(locale, "predictionScore")
        : t(locale, "predictionMiss")
      : balls
  const cut = formatThickness(guideResult.thickness, locale)
  return cut ? `${verdict} · ${cushions} · ${t(locale, "thickness")} ${cut}` : `${verdict} · ${cushions}`
}
