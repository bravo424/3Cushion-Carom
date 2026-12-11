import type { BallId } from "./types"
import type { Locale } from "@/i18n/copy"

export type { Locale }

export function formatSpin(side: number, follow: number, locale: Locale): string {
  const tip = (value: number) => Math.round(Math.abs(value) * 30) / 10
  const vertical = tip(follow)
  const horizontal = tip(side)
  if (vertical < 0.05 && horizontal < 0.05) return locale === "ko" ? "중앙" : "Center"
  const parts: string[] = []
  if (vertical >= 0.05) {
    const label = follow > 0 ? (locale === "ko" ? "상" : "Follow") : locale === "ko" ? "하" : "Draw"
    parts.push(`${label} ${vertical.toFixed(1)}`)
  }
  if (horizontal >= 0.05) {
    const label = side > 0 ? (locale === "ko" ? "우" : "Right") : locale === "ko" ? "좌" : "Left"
    parts.push(`${label} ${horizontal.toFixed(1)}`)
  }
  return parts.join(" · ")
}

export function formatThickness(thickness: number | null, locale: Locale): string | null {
  if (thickness === null) return null
  if (locale === "ko") {
    if (thickness > 0.85) return "정면"
    if (thickness > 0.62) return "두꺼움"
    if (thickness > 0.4) return "1/2"
    if (thickness > 0.18) return "얇음"
    return "스침"
  }
  if (thickness > 0.85) return "Full"
  if (thickness > 0.62) return "Thick"
  if (thickness > 0.4) return "Half"
  if (thickness > 0.18) return "Thin"
  return "Feather"
}

export function formatWhen(timestamp: number, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "ko" ? "ko-KR" : "en-GB", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(timestamp)
}

export function ballName(id: BallId, locale: Locale): string {
  if (locale === "ko") return id === "white" ? "흰 공" : id === "yellow" ? "노란 공" : "빨간 공"
  return id === "white" ? "White" : id === "yellow" ? "Yellow" : "Red"
}
