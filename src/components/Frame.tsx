import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { t, type Locale } from "@/i18n/copy"

interface FrameProps {
  locale: Locale
  musicOn: boolean
  onToggleMusic: () => void
  onLocale: () => void
  onBack?: () => void
  wide?: boolean
  fill?: boolean
  stage?: boolean
  /** Current table picture. Shown as a button to the right of the music control. */
  tableView?: "2d" | "3d"
  onToggleView?: () => void
  children: ReactNode
}

export function Frame({
  locale,
  musicOn,
  onToggleMusic,
  onLocale,
  onBack,
  wide = false,
  fill = false,
  stage = false,
  tableView,
  onToggleView,
  children,
}: FrameProps) {
  return (
    <div className={fill || stage ? "flex h-dvh flex-col overflow-hidden text-[#f6edd8]" : "min-h-dvh text-[#f6edd8]"}>
      <header
        className={
          stage
            ? "pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-2 px-2 py-1"
            : "mx-auto flex w-full max-w-6xl shrink-0 items-center justify-between gap-2 px-4 py-2 sm:py-3"
        }
      >
        {onBack ? (
          <Button type="button" variant="ghost" className="pointer-events-auto" onClick={onBack}>
            {t(locale, "back")}
          </Button>
        ) : (
          <span className="text-[11px] tracking-[0.32em] text-[#e0c48a]">CAROM</span>
        )}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <Button type="button" variant="ghost" size="sm" onClick={onLocale} aria-label="language">
            {locale === "ko" ? "KO" : "EN"}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={onToggleMusic} aria-pressed={musicOn}>
            {musicOn ? t(locale, "musicOn") : t(locale, "musicOff")}
          </Button>
          {onToggleView && tableView ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onToggleView}
              aria-pressed={tableView === "3d"}
              aria-label={tableView === "3d" ? t(locale, "view2d") : t(locale, "view3d")}
            >
              {tableView === "3d" ? "3D" : "2D"}
            </Button>
          ) : null}
        </div>
      </header>
      <div
        className={
          stage
            ? "relative min-h-0 w-full flex-1"
            : fill
            ? "mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col px-3 pb-[max(0.4rem,env(safe-area-inset-bottom))] sm:px-4"
            : wide
              ? "mx-auto w-full max-w-6xl px-3 pb-10 sm:px-4"
              : "mx-auto w-full max-w-xl px-4 pb-16"
        }
      >
        {children}
      </div>
    </div>
  )
}
