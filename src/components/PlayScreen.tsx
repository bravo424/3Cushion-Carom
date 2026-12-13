import { useEffect, useMemo, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Switch } from "@/components/ui/switch"
import { Frame } from "@/components/Frame"
import { SpinPad } from "@/components/SpinPad"
import { PowerGauge } from "@/components/PowerGauge"
import { FlatTable, LoupeView, TableView } from "@/components/TableView"
import type { TableOrientation } from "@/game/drawTable"
import { placeControls, type LoupeCorner } from "@/game/loupeCorner"
import { HOME_VIEW } from "@/game/orbit"
import { TableAudio } from "@/audio/tableAudio"
import { clamp, gaugeToPower, powerToSpeed, SHOT_PLAYBACK } from "@/game/constants"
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
import { cuePathUntilBall, cushionsVisibleAt, sampleAt } from "@/game/physics"
import type { BallId, MatchState, Sample, Settings, SimResult } from "@/game/types"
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
  const [gauge, setGauge] = useState(0)
  const gaugeRef = useRef(0)
  const [cueEpoch, setCueEpoch] = useState(0)
  const [side, setSide] = useState(0)
  const [follow, setFollow] = useState(0)
  const [sim, setSim] = useState<SimResult | null>(null)
  const [override, setOverride] = useState<Sample["balls"] | null>(null)
  const [cushions, setCushions] = useState<number | null>(null)
  const [guide, setGuide] = useState<SimResult | null>(null)
  const [resultOpen, setResultOpen] = useState(match.over)
  const [shownMatch, setShownMatch] = useState<MatchState | null>(null)
  const [orientation, setOrientation] = useState<TableOrientation>("portrait")
  const [viewAzimuth, setViewAzimuth] = useState(HOME_VIEW.azimuth)
  const [loupeAt, setLoupeAt] = useState<LoupeCorner>("bl")
  const [spinAt, setSpinAt] = useState<LoupeCorner>("br")
  const [cueBack, setCueBack] = useState(0)
  const [stroking, setStroking] = useState(false)
  const strokeToken = useRef(0)
  const narrow = useNarrow()
  const skipRef = useRef(false)
  const shotCue = useRef<BallId>(cueBallId(match.turn))
  const replaying = useRef(false)
  const [lastPlay, setLastPlay] = useState<{ sim: SimResult; cue: BallId } | null>(null)
  const rolling = sim !== null
  const board = shownMatch ?? match
  const cueId = cueBallId(board.turn)

  useEffect(() => {
    if (!settings.guide || rolling || match.over) return
    let dead = false
    const frame = requestAnimationFrame(() => {
      if (dead) return
      setGuide(guideShot(match.balls, cueId, aim, powerToSpeed(gaugeToPower(gauge)), follow, side))
    })
    return () => {
      dead = true
      cancelAnimationFrame(frame)
    }
  }, [settings.guide, rolling, match, cueId, aim, gauge, follow, side])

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
      const wasReplay = replaying.current
      replaying.current = false
      if (!wasReplay) {
        if (sim.scored) audio.playScore()
        else audio.playMiss()
        if (ended) setResultOpen(true)
      }
      setSim(null)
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
      const elapsed = skipRef.current ? finalT : Math.min(((now - start) / 1000) * SHOT_PLAYBACK, finalT)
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
      if (event.key === "a" || event.key === "A") {
        setAim((value) => value - 0.004)
        clearGauge()
      } else if (event.key === "d" || event.key === "D") {
        setAim((value) => value + 0.004)
        clearGauge()
      } else if (event.key === "w" || event.key === "W") shiftGauge(4)
      else if (event.key === "s" || event.key === "S") shiftGauge(-4)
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
        else shootGauge(gaugeRef.current)
      } else if (event.key === "z" || event.key === "Z") undo()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  function clearGauge() {
    gaugeRef.current = 0
    setGauge(0)
    setCueEpoch((value) => value + 1)
    if (!stroking) setCueBack(0)
  }

  function previewGauge(value: number) {
    const next = clamp(Math.round(value), 0, 100)
    gaugeRef.current = next
    setGauge(next)
    if (!stroking) setCueBack((next / 100) * 0.3)
  }

  function shiftGauge(delta: number) {
    previewGauge(gaugeRef.current + delta)
  }

  function shootGauge(value: number) {
    if (value < 1 || rolling || match.over || stroking) {
      clearGauge()
      return
    }
    const power = gaugeToPower(value)
    gaugeRef.current = 0
    setGauge(0)
    releaseCue(aim, power, power * 0.3)
  }

  function releaseCue(angle: number, nextPower: number, pulled: number) {
    if (rolling || match.over || stroking) return
    setAim(angle)
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    setStroking(true)
    setCueBack(pulled)
    const token = strokeToken.current + 1
    strokeToken.current = token
    const start = performance.now()
    const strokeMs = reduce ? 180 : 420
    const step = (now: number) => {
      if (strokeToken.current !== token) return
      const t = Math.min(1, (now - start) / strokeMs)
      const eased = t * t * t
      setCueBack(pulled * (1 - eased) - 0.012 * eased)
      if (t < 1) requestAnimationFrame(step)
      else window.setTimeout(() => {
        if (strokeToken.current !== token) return
        setCueBack(0)
        setStroking(false)
        shoot(angle, nextPower)
      }, reduce ? 40 : 110)
    }
    requestAnimationFrame(step)
  }

  function shoot(angle = aim, nextPower = gaugeToPower(gaugeRef.current)) {
    if (rolling || match.over) return
    const cue = cueBallId(match.turn)
    shotCue.current = cue
    replaying.current = false
    setShownMatch(match)
    const result = commitShot(match, angle, powerToSpeed(nextPower), follow, side)
    setLastPlay({ sim: result.sim, cue })
    onMatch(result.match)
    setOverride(result.sim.samples[0]?.balls ?? null)
    setCushions(0)
    setSim(result.sim)
  }

  function replay() {
    if (rolling || !lastPlay) return
    replaying.current = true
    shotCue.current = lastPlay.cue
    setShownMatch(match)
    setOverride(lastPlay.sim.samples[0]?.balls ?? null)
    setCushions(0)
    setSim(lastPlay.sim)
  }

  function undo() {
    if (rolling || match.undo.length === 0) return
    setSim(null)
    setShownMatch(null)
    setOverride(null)
    setCushions(null)
    setLastPlay(null)
    onMatch(undoShot(match))
  }

  const balls = override ?? match.balls
  useEffect(() => {
    const next = placeControls(balls, orientation, loupeAt, spinAt)
    setLoupeAt(next.loupe)
    setSpinAt(next.spin)
  }, [balls, orientation, loupeAt, spinAt])
  const guidePoints = useMemo(() => {
    if (!guide || rolling) return null
    return cuePathUntilBall(guide, cueId)
  }, [guide, rolling, cueId])

  const last = match.shotLog[match.shotLog.length - 1]
  const aiming = !rolling && !match.over && !stroking
  const prediction = guide && aiming ? describeGuide(guide, locale) : null
  const tableState = {
    balls,
    cueId,
    aimAngle: aim,
    power: gaugeToPower(gauge),
    showCue: aiming || stroking,
    placing: !match.breakPlaced && aiming,
    guide: settings.guide ? guidePoints : null,
    cushions: rolling ? cushions : null,
    side,
    follow,
    cueBack,
    orientation,
    viewAzimuth,
    flat: settings.tableView === "2d",
  }

  return (
    <Frame
      locale={locale}
      musicOn={settings.musicOn}
      onToggleMusic={() => onSettings({ musicOn: !settings.musicOn })}
      onLocale={() => onSettings({ locale: locale === "ko" ? "en" : "ko" })}
      onBack={onExit}
      stage
      tableView={settings.tableView}
      onToggleView={() => onSettings({ tableView: settings.tableView === "2d" ? "3d" : "2d" })}
    >
      <div className="absolute inset-0">
        {settings.tableView === "2d" ? (
          <FlatTable
            disabled={rolling || stroking || match.over}
            onOrientation={setOrientation}
            onAim={setAim}
            onCueMove={clearGauge}
            onPlace={(x, y) => onMatch(placeCueBall(match, x, y))}
            state={tableState}
          />
        ) : (
          <TableView
            disabled={rolling || stroking || match.over}
            forceOrientation={narrow ? "portrait" : undefined}
            onOrientation={setOrientation}
            onView={setViewAzimuth}
            onAim={setAim}
            onCueMove={clearGauge}
            onPlace={(x, y) => onMatch(placeCueBall(match, x, y))}
            state={tableState}
          />
        )}
        <SideScores match={board} locale={locale} rolling={rolling} cushions={cushions} />
        <p className="pointer-events-none absolute inset-x-10 top-11 z-20 truncate text-center text-[11px] text-[#f6edd8]/35">
          {!match.breakPlaced ? t(locale, "placeHint") : last || rolling ? "" : t(locale, "aimHint")}
          {rolling ? `${t(locale, "cushion")} ${cushions ?? 0}` : ""}
          {!rolling && prediction ? prediction : ""}
        </p>
        <PowerGauge
          value={gauge}
          locale={locale}
          epoch={cueEpoch}
          disabled={!aiming}
          onChange={previewGauge}
          onRelease={shootGauge}
        />
        <div className="absolute bottom-[max(4.6rem,calc(env(safe-area-inset-bottom)+4.2rem))] left-2 z-20 flex max-w-[78%] flex-col items-start gap-1.5">
          <div className="flex items-center gap-1 rounded-full bg-black/25 px-2 py-1 text-[11px] text-[#f6edd8]/70 backdrop-blur-[2px]">
            <label htmlFor="guide-toggle">
              {t(locale, "guide")}
            </label>
            <Switch id="guide-toggle" checked={settings.guide} onCheckedChange={(checked) => onSettings({ guide: checked })} />
          </div>
          <div className="flex flex-wrap gap-1">
            <Button type="button" variant="ghost" size="sm" disabled={rolling || match.undo.length === 0} onClick={undo}>
              {t(locale, "undo")}
            </Button>
            <Button type="button" variant="ghost" size="sm" disabled={rolling || !lastPlay} onClick={replay}>
              {t(locale, "replay")}
            </Button>
            {rolling ? (
              <Button type="button" variant="ghost" size="sm" onClick={() => (skipRef.current = true)}>
                {t(locale, "skip")}
              </Button>
            ) : match.mode === "practice" ? (
              <Button type="button" variant="ghost" size="sm" onClick={() => onMatch(endPractice(match))}>
                {t(locale, "endPractice")}
              </Button>
            ) : null}
          </div>
        </div>
        <div
          className={`absolute z-20 transition-all duration-300 ${
            {
              bl: "left-2 bottom-[max(10.4rem,calc(env(safe-area-inset-bottom)+9.6rem))]",
              br: "right-2 bottom-[max(8.6rem,calc(env(safe-area-inset-bottom)+7.8rem))]",
              tl: "top-14 left-2",
              tr: "top-14 right-2",
            }[loupeAt]
          }`}
        >
          <LoupeView
            size={narrow ? 112 : 148}
            disabled={!aiming}
            onNudge={(delta) => {
              setAim((value) => {
                let next = value + delta
                while (next > Math.PI) next -= Math.PI * 2
                while (next < -Math.PI) next += Math.PI * 2
                return next
              })
              clearGauge()
            }}
            state={{ ...tableState, cushions: null }}
          />
        </div>
        <div
          className={`absolute z-20 w-28 transition-all duration-300 ${
            {
              br: "right-2 bottom-[max(4.6rem,calc(env(safe-area-inset-bottom)+4.2rem))]",
              tr: "top-14 right-2",
              tl: "top-14 left-2",
              bl: "left-2 bottom-[max(10.4rem,calc(env(safe-area-inset-bottom)+9.6rem))]",
            }[spinAt]
          }`}
        >
          <SpinPad
            side={side}
            follow={follow}
            locale={locale}
            compact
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

function SideScores({
  match,
  locale,
}: {
  match: MatchState
  locale: Locale
  rolling: boolean
  cushions: number | null
}) {
  return (
    <>
      <RailScore match={match} locale={locale} player={0} edge="left" />
      <RailScore match={match} locale={locale} player={1} edge="right" />
    </>
  )
}

function RailScore({
  match,
  locale,
  player,
  edge,
}: {
  match: MatchState
  locale: Locale
  player: 0 | 1
  edge: "left" | "right"
}) {
  const active = match.turn === player && !match.over
  const innings = displayInnings(match, player)
  return (
    <div
      className={`pointer-events-none absolute top-14 bottom-28 z-10 flex w-7 items-center justify-center ${edge === "left" ? "left-0.5" : "right-0.5"}`}
      style={{ writingMode: edge === "left" ? "vertical-lr" : "vertical-rl", opacity: active ? 0.78 : 0.4 }}
    >
      <p className="truncate text-[11px] tracking-wide text-[#f6edd8] [text-shadow:0_1px_2px_rgba(0,0,0,0.65)]">
        <span className={`mr-1 inline-block size-2 rounded-full align-middle ${player === 0 ? "bg-[#f4efe6]" : "bg-[#e2b43a]"}`} />
        {match.names[player]}
        {"  "}
        <span className="font-heading text-base">{match.scores[player]}</span>
        {"  "}
        {formatAverage(match.scores[player], innings)}
        {" · "}
        {locale === "ko" ? `${innings}이닝` : `${innings}`}
        {active ? ` · ${t(locale, "yourTurn")}` : ""}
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
