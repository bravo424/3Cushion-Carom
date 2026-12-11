import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FriendsScreen, HistoryScreen, HomeScreen, RulesScreen, SetupScreen } from "@/components/MenuScreens"
import { PlayScreen } from "@/components/PlayScreen"
import { TableAudio } from "@/audio/tableAudio"
import { createMatch, otherPlayer, toRecord } from "@/game/match"
import { loadSave, writeSave } from "@/game/storage"
import type { Friend, MatchState, SaveFile } from "@/game/types"
import { t } from "@/i18n/copy"

type View = "home" | "setup" | "play" | "history" | "friends" | "rules"

export default function App() {
  const [save, setSave] = useState<SaveFile | null>(() => loadSave().save)
  const [storageOk, setStorageOk] = useState(() => loadSave().persistent)
  const [view, setView] = useState<View>("home")
  const [setupMode, setSetupMode] = useState<"match" | "practice">("match")
  const [confirmNew, setConfirmNew] = useState(false)
  const [audio] = useState(() => new TableAudio())
  const saveRef = useRef(save)

  useEffect(() => {
    saveRef.current = save
  }, [save])

  useEffect(() => {
    if (!save) return
    const ok = writeSave(save)
    audio.apply(save.settings)
    document.documentElement.lang = save.settings.locale
    document.title = save.settings.locale === "ko" ? "쓰리쿠션" : "Three-cushion"
    if (!ok) setStorageOk(false)
  }, [audio, save])

  useEffect(() => {
    const persist = () => {
      const current = saveRef.current
      if (current && !writeSave(current)) setStorageOk(false)
    }
    const onHide = () => {
      if (document.visibilityState === "hidden") persist()
    }
    window.addEventListener("pagehide", persist)
    document.addEventListener("visibilitychange", onHide)
    const unlock = () => audio.unlock()
    window.addEventListener("pointerdown", unlock)
    return () => {
      window.removeEventListener("pagehide", persist)
      document.removeEventListener("visibilitychange", onHide)
      window.removeEventListener("pointerdown", unlock)
    }
  }, [audio])

  if (!save) {
    return (
      <div className="grid min-h-dvh place-items-center text-[#f6edd8]">
        <p className="font-heading text-5xl">Three-cushion</p>
      </div>
    )
  }

  const locale = save.settings.locale
  const shell = {
    locale,
    musicOn: save.settings.musicOn,
    onToggleMusic: () => setSave({ ...save, settings: { ...save.settings, musicOn: !save.settings.musicOn } }),
    onLocale: () =>
      setSave({
        ...save,
        settings: { ...save.settings, locale: locale === "ko" ? "en" : "ko" },
      }),
  }

  function openSetup(mode: "match" | "practice") {
    if (save?.live && !save.live.over) {
      setSetupMode(mode)
      setConfirmNew(true)
      return
    }
    setSetupMode(mode)
    setView("setup")
  }

  function applyMatch(next: MatchState) {
    setSave((current) => {
      if (!current) return current
      const matches = current.matches.filter((item) => item.id !== next.id)
      return {
        ...current,
        matches: next.over ? [toRecord(next), ...matches].slice(0, 200) : matches,
        live: next,
      }
    })
  }

  function start(match: MatchState, friend: Friend | null) {
    setSave((current) => {
      if (!current) return current
      const friends = friend ? [friend, ...current.friends].slice(0, 80) : current.friends
      return { ...current, profileName: match.names[0], friends, live: match }
    })
    setView("play")
  }

  function rematch() {
    const current = saveRef.current?.live
    if (!current) return
    start(
      createMatch({
        mode: current.mode,
        raceTo: current.raceTo,
        names: current.names,
        friendIds: current.friendIds,
        breaker: current.mode === "match" ? otherPlayer(current.breaker) : 0,
      }),
      null,
    )
  }

  return (
    <>
      {view === "home" && (
        <HomeScreen
          {...shell}
          save={save}
          storageOk={storageOk}
          onContinue={() => setView("play")}
          onSetup={openSetup}
          onHistory={() => setView("history")}
          onFriends={() => setView("friends")}
          onRules={() => setView("rules")}
          onProfile={(name) => setSave({ ...save, profileName: name })}
        />
      )}
      {view === "setup" && (
        <SetupScreen {...shell} mode={setupMode} save={save} onBack={() => setView("home")} onStart={start} />
      )}
      {view === "play" && save.live && (
        <PlayScreen
          key={save.live.id}
          match={save.live}
          settings={save.settings}
          audio={audio}
          onMatch={applyMatch}
          onSettings={(partial) => setSave({ ...save, settings: { ...save.settings, ...partial } })}
          onExit={() => setView("home")}
          onRematch={rematch}
          onHistory={() => setView("history")}
        />
      )}
      {view === "play" && !save.live && (
        <HomeScreen
          {...shell}
          save={save}
          storageOk={storageOk}
          onContinue={() => setView("home")}
          onSetup={openSetup}
          onHistory={() => setView("history")}
          onFriends={() => setView("friends")}
          onRules={() => setView("rules")}
          onProfile={(name) => setSave({ ...save, profileName: name })}
        />
      )}
      {view === "history" && (
        <HistoryScreen
          {...shell}
          save={save}
          onBack={() => setView("home")}
          onDelete={(id) =>
            setSave({
              ...save,
              matches: save.matches.filter((item) => item.id !== id),
              live: save.live?.id === id ? null : save.live,
            })
          }
        />
      )}
      {view === "friends" && (
        <FriendsScreen
          {...shell}
          save={save}
          onBack={() => setView("home")}
          onAdd={(name) =>
            setSave({
              ...save,
              friends: [{ id: crypto.randomUUID(), name, createdAt: Date.now() }, ...save.friends].slice(0, 80),
            })
          }
          onDelete={(id) => setSave({ ...save, friends: save.friends.filter((friend) => friend.id !== id) })}
          onImport={(next) => {
            setSave(next)
            setView("home")
          }}
        />
      )}
      {view === "rules" && <RulesScreen {...shell} onBack={() => setView("home")} />}

      <Dialog open={confirmNew} onOpenChange={setConfirmNew}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t(locale, "newMatch")}</DialogTitle>
            <DialogDescription>{t(locale, "confirmNewMatch")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmNew(false)}>
              {t(locale, "cancel")}
            </Button>
            <Button
              type="button"
              onClick={() => {
                setConfirmNew(false)
                setView("setup")
              }}
            >
              {t(locale, "confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
