import { useRef } from "react"
import { clamp, gaugeToPower, powerToSpeed } from "@/game/constants"
import { t, type Locale } from "@/i18n/copy"

interface PowerGaugeProps {
  value: number
  locale: Locale
  disabled: boolean
  /** Changes when the cue moves, which cancels the drag. */
  epoch: number
  onChange: (gauge: number) => void
  onRelease: (gauge: number) => void
}

function gaugeFrom(bar: HTMLDivElement, clientX: number): number {
  const rect = bar.getBoundingClientRect()
  const span = rect.width || 1
  return clamp(Math.round(((clientX - rect.left) / span) * 100), 0, 100)
}

export function PowerGauge({ value, locale, disabled, epoch, onChange, onRelease }: PowerGaugeProps) {
  const barRef = useRef<HTMLDivElement>(null)
  const epochNow = useRef(epoch)
  const epochAtDown = useRef(epoch)
  epochNow.current = epoch
  const speed = powerToSpeed(gaugeToPower(value))

  function down(event: React.PointerEvent<HTMLDivElement>) {
    if (disabled) return
    const bar = barRef.current
    if (!bar) return
    event.preventDefault()
    event.stopPropagation()
    const pointerId = event.pointerId
    epochAtDown.current = epoch
    const sent = { current: gaugeFrom(bar, event.clientX) }
    let done = false
    onChange(sent.current)

    const end = () => {
      if (done) return
      done = true
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
      window.removeEventListener("pointercancel", onUp)
      const spoiled = epochNow.current !== epochAtDown.current
      onRelease(spoiled ? 0 : sent.current)
    }
    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      if (epochNow.current !== epochAtDown.current) {
        sent.current = 0
        onChange(0)
        return
      }
      sent.current = gaugeFrom(bar, ev.clientX)
      onChange(sent.current)
    }
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      end()
    }
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
    window.addEventListener("pointercancel", onUp)
  }

  return (
    <div className="pointer-events-auto absolute inset-x-3 bottom-[max(0.35rem,env(safe-area-inset-bottom))] z-40">
      <div
        ref={barRef}
        className={`relative h-12 touch-none overflow-hidden rounded-full border border-[#e6d3b4]/35 bg-black/50 ${disabled ? "opacity-40" : ""}`}
        onPointerDown={down}
        role="slider"
        aria-label={t(locale, "gauge")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        aria-valuetext={`${value}`}
      >
        <div className="pointer-events-none absolute inset-y-0 left-0 bg-[#e0c48a]" style={{ width: `${value}%` }} />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-between px-3 text-[11px] text-[#f6edd8] [text-shadow:0_1px_2px_rgba(0,0,0,0.9)]">
          <span>0</span>
          <span className="font-heading text-lg tabular-nums">{value}</span>
          <span className="tabular-nums">{value === 0 ? "100" : `${speed.toFixed(1)} m/s`}</span>
        </div>
      </div>
    </div>
  )
}
