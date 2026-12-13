import { useEffect, useRef } from "react"
import { clamp } from "@/game/constants"
import { formatSpin, type Locale } from "@/game/format"
import { t } from "@/i18n/copy"
import { Button } from "@/components/ui/button"

interface SpinPadProps {
  side: number
  follow: number
  locale: Locale
  disabled: boolean
  compact?: boolean
  onNudge: (dx: number, dy: number) => void
  onReset: () => void
}

export function SpinPad({ side, follow, locale, disabled, compact = false, onNudge, onReset }: SpinPadProps) {
  const reach = Math.hypot(side, follow)
  const stopDrag = useRef<(() => void) | null>(null)
  const travel = compact ? 40 : 58

  useEffect(() => () => stopDrag.current?.(), [])

  function down(event: React.PointerEvent<HTMLDivElement>) {
    if (disabled) return
    event.preventDefault()
    event.stopPropagation()
    stopDrag.current?.()
    const pointerId = event.pointerId
    let prevX = event.clientX
    let prevY = event.clientY
    const end = () => {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
      window.removeEventListener("pointercancel", onUp)
      stopDrag.current = null
    }
    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      const dx = ev.clientX - prevX
      const dy = ev.clientY - prevY
      prevX = ev.clientX
      prevY = ev.clientY
      if (dx !== 0 || dy !== 0) onNudge(dx / travel, -dy / travel)
    }
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      end()
    }
    stopDrag.current = end
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
    window.addEventListener("pointercancel", onUp)
  }

  return (
    <div className="space-y-2">
      {compact ? null : (
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-xs tracking-[0.18em] text-[#e0c48a] uppercase">{t(locale, "spin")}</p>
          <p className="text-sm text-[#f6edd8]">{formatSpin(side, follow, locale)}</p>
        </div>
      )}
      <div
        className={`relative mx-auto touch-none rounded-full border border-[#e6d3b4]/30 bg-[radial-gradient(circle_at_35%_30%,#fffdf8,#d9d0c2_55%,#9a9084)] shadow-[inset_0_0_0_10px_rgba(36,24,16,0.18)] ${compact ? "size-28" : "size-40"}`}
        onPointerDown={down}
        onDoubleClick={onReset}
        role="slider"
        aria-label={t(locale, "spin")}
        aria-valuemin={-3}
        aria-valuemax={3}
        aria-valuenow={Math.round(follow * 30) / 10}
        aria-valuetext={formatSpin(side, follow, locale)}
      >
        <div className="absolute inset-5 rounded-full border border-[#8d1d1a]/25" />
        <div className="absolute top-1/2 left-3 right-3 h-px bg-[#2a2118]/25" />
        <div className="absolute top-3 bottom-3 left-1/2 w-px bg-[#2a2118]/25" />
        <div
          className="absolute size-3.5 rounded-full border border-white/80 shadow"
          style={{
            left: `calc(50% + ${side * (compact ? 40 : 58)}px)`,
            top: `calc(50% + ${-follow * (compact ? 40 : 58)}px)`,
            transform: "translate(-50%, -50%)",
            background: reach > 0.82 ? "#a33b22" : "#8d1d1a",
          }}
        />
      </div>
      {compact ? <p className="text-center text-[10px] text-[#f6edd8]/70">{formatSpin(side, follow, locale)}</p> : null}
      <div className={`grid grid-cols-4 gap-1.5 ${compact ? "hidden" : ""}`}>
        <Button type="button" variant="outline" disabled={disabled} onClick={() => onNudge(0, 0.035)} className="h-9">
          {locale === "ko" ? "상" : "Up"}
        </Button>
        <Button type="button" variant="outline" disabled={disabled} onClick={() => onNudge(0, -0.035)} className="h-9">
          {locale === "ko" ? "하" : "Dn"}
        </Button>
        <Button type="button" variant="outline" disabled={disabled} onClick={() => onNudge(-0.035, 0)} className="h-9">
          {locale === "ko" ? "좌" : "Lt"}
        </Button>
        <Button type="button" variant="outline" disabled={disabled} onClick={() => onNudge(0.035, 0)} className="h-9">
          {locale === "ko" ? "우" : "Rt"}
        </Button>
      </div>
      <div className={`flex justify-end ${compact ? "hidden" : ""}`}>
        <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={onReset}>
          {t(locale, "resetSpin")}
        </Button>
      </div>
      <p className={`text-xs leading-relaxed text-[#b7ab9a] ${compact ? "hidden" : ""}`}>{t(locale, "spinHint")}</p>
      <span className="sr-only">{clamp(reach, 0, 1)}</span>
    </div>
  )
}
