interface Note {
  beat: number
  midi: number
  beats: number
  vel: number
  voice: "piano" | "bass"
}

interface Piece {
  bpm: number
  beats: number
  notes: Note[]
}

const n = (beat: number, midi: number, beats: number, vel = 0.62, voice: Note["voice"] = "piano"): Note => ({
  beat,
  midi,
  beats,
  vel,
  voice,
})

/**
 * Four original ballads written for this table: a slow romance, a night drive,
 * a pentatonic moon piece, and a Korean-ballad mood. They are not the commercial
 * songs those moods recall, and they are not recordings of those songs.
 */
const PIECES: Piece[] = [
  {
    bpm: 62,
    beats: 32,
    notes: [
      n(0, 74, 2, 0.58), n(2, 78, 1, 0.5), n(3, 81, 1, 0.48),
      n(4, 79, 1.5, 0.55), n(5.5, 78, 0.5, 0.42), n(6, 76, 2, 0.52),
      n(8, 78, 1, 0.5), n(9, 76, 1, 0.46), n(10, 74, 1, 0.5), n(11, 76, 1, 0.46),
      n(12, 74, 4, 0.54),
      n(16, 81, 2, 0.52), n(18, 79, 1, 0.46), n(19, 78, 1, 0.44),
      n(20, 76, 2, 0.5), n(22, 78, 2, 0.48),
      n(24, 79, 1, 0.5), n(25, 78, 1, 0.44), n(26, 76, 1, 0.46), n(27, 74, 1, 0.44),
      n(28, 74, 4, 0.56),
      n(0, 50, 4, 0.34, "bass"), n(4, 45, 4, 0.3, "bass"), n(8, 55, 4, 0.28, "bass"), n(12, 45, 4, 0.3, "bass"),
      n(16, 54, 4, 0.28, "bass"), n(20, 55, 4, 0.28, "bass"), n(24, 45, 4, 0.3, "bass"), n(28, 50, 4, 0.34, "bass"),
    ],
  },
  {
    bpm: 69,
    beats: 24,
    notes: [
      n(0, 72, 3, 0.5), n(3, 69, 3, 0.46),
      n(6, 70, 1, 0.48), n(7, 72, 1, 0.46), n(8, 74, 1, 0.5),
      n(9, 72, 3, 0.48),
      n(12, 69, 2, 0.46), n(14, 67, 1, 0.42),
      n(15, 65, 3, 0.5),
      n(18, 76, 1.5, 0.48), n(19.5, 74, 0.5, 0.4), n(20, 72, 1, 0.44),
      n(21, 65, 3, 0.52),
      n(0, 41, 1, 0.32, "bass"), n(1, 48, 1, 0.2, "bass"), n(2, 48, 1, 0.18, "bass"),
      n(3, 41, 1, 0.3, "bass"), n(4, 48, 1, 0.18, "bass"), n(5, 48, 1, 0.16, "bass"),
      n(6, 46, 1, 0.28, "bass"), n(7, 53, 1, 0.16, "bass"), n(8, 53, 1, 0.16, "bass"),
      n(9, 41, 1, 0.3, "bass"), n(10, 48, 1, 0.16, "bass"), n(11, 48, 1, 0.16, "bass"),
      n(12, 43, 1, 0.28, "bass"), n(13, 50, 1, 0.16, "bass"), n(14, 50, 1, 0.16, "bass"),
      n(15, 41, 1, 0.32, "bass"), n(16, 48, 1, 0.16, "bass"), n(17, 48, 1, 0.16, "bass"),
      n(18, 43, 1, 0.28, "bass"), n(19, 48, 1, 0.16, "bass"), n(20, 48, 1, 0.16, "bass"),
      n(21, 41, 1, 0.34, "bass"), n(22, 45, 1, 0.18, "bass"), n(23, 48, 1, 0.16, "bass"),
    ],
  },
  {
    bpm: 54,
    beats: 24,
    notes: [
      n(0, 76, 2, 0.46), n(2, 74, 1, 0.4),
      n(3, 72, 3, 0.48),
      n(6, 71, 2, 0.44), n(8, 72, 1, 0.4),
      n(9, 74, 3, 0.46),
      n(12, 76, 2, 0.48), n(14, 72, 1, 0.4),
      n(15, 71, 3, 0.44),
      n(18, 69, 2, 0.46), n(20, 71, 1, 0.38),
      n(21, 69, 3, 0.5),
      n(0, 45, 6, 0.3, "bass"), n(6, 43, 3, 0.26, "bass"), n(9, 40, 3, 0.26, "bass"),
      n(12, 45, 6, 0.28, "bass"), n(18, 40, 3, 0.26, "bass"), n(21, 45, 3, 0.3, "bass"),
    ],
  },
  {
    bpm: 66,
    beats: 32,
    notes: [
      n(0, 65, 2, 0.5), n(2, 69, 1, 0.44), n(3, 72, 1, 0.46),
      n(4, 70, 2, 0.48), n(6, 69, 1, 0.42), n(7, 67, 1, 0.4),
      n(8, 65, 3, 0.5), n(11, 62, 1, 0.4),
      n(12, 67, 2, 0.46), n(14, 69, 2, 0.44),
      n(16, 72, 1.5, 0.5), n(17.5, 70, 0.5, 0.4), n(18, 69, 2, 0.46),
      n(20, 65, 2, 0.48), n(22, 67, 2, 0.42),
      n(24, 69, 1, 0.46), n(25, 67, 1, 0.42), n(26, 65, 2, 0.48),
      n(28, 62, 4, 0.52),
      n(0, 41, 4, 0.3, "bass"), n(4, 46, 4, 0.26, "bass"), n(8, 43, 4, 0.28, "bass"), n(12, 38, 4, 0.26, "bass"),
      n(16, 41, 4, 0.3, "bass"), n(20, 46, 4, 0.26, "bass"), n(24, 43, 4, 0.28, "bass"), n(28, 41, 4, 0.32, "bass"),
    ],
  },
]

function otherPiece(current: number): number {
  if (PIECES.length < 2) return 0
  const roll = Math.floor(Math.random() * (PIECES.length - 1))
  return roll >= current ? roll + 1 : roll
}

function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12)
}

export class TableAudio {
  private ctx: AudioContext | null = null
  private musicGain: GainNode | null = null
  private sfxGain: GainNode | null = null
  private noise: AudioBuffer | null = null
  private timer = 0
  private cursor = 0
  private nextTime = 0
  private pieceIndex = 0
  private musicOn = true
  private musicVolume = 0.35
  private sfxVolume = 0.75
  private ducked = false

  apply(settings: { music: number; sfx: number; musicOn: boolean }): void {
    this.musicVolume = settings.music
    this.sfxVolume = settings.sfx
    const wasOn = this.musicOn
    this.musicOn = settings.musicOn
    this.writeMusicGain()
    this.writeSfxGain()
    if (this.musicOn && !wasOn && this.ctx) this.startMusic()
    if (!this.musicOn) this.stopMusic()
  }

  unlock(): void {
    if (typeof window === "undefined") return
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctx) return
      this.ctx = new Ctx()
      this.musicGain = this.ctx.createGain()
      this.sfxGain = this.ctx.createGain()
      this.musicGain.connect(this.ctx.destination)
      this.sfxGain.connect(this.ctx.destination)
      this.writeMusicGain()
      this.writeSfxGain()
      const length = Math.floor(this.ctx.sampleRate * 0.25)
      this.noise = this.ctx.createBuffer(1, length, this.ctx.sampleRate)
      const data = this.noise.getChannelData(0)
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
    }
    if (this.ctx.state === "suspended") void this.ctx.resume()
    if (this.musicOn) this.startMusic()
  }

  duck(on: boolean): void {
    this.ducked = on
    this.writeMusicGain()
  }

  playCushion(speed: number): void {
    this.burst(320 + Math.min(speed, 7) * 140, 0.09, Math.min(0.45, 0.08 + speed * 0.05), "bandpass")
  }

  playBall(speed: number): void {
    this.burst(780 + Math.min(speed, 7) * 160, 0.06, Math.min(0.4, 0.1 + speed * 0.045), "bandpass")
  }

  playScore(): void {
    this.tone(523.25, 0.7, 0.08)
    this.tone(783.99, 0.9, 0.06)
  }

  playMiss(): void {
    this.tone(164.81, 0.28, 0.04)
  }

  private writeMusicGain(): void {
    if (!this.musicGain || !this.ctx) return
    const target = this.musicOn ? this.musicVolume * (this.ducked ? 0.35 : 1) : 0
    this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08)
  }

  private writeSfxGain(): void {
    if (!this.sfxGain || !this.ctx) return
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.05)
  }

  private startMusic(): void {
    if (!this.ctx || this.timer) return
    if (this.cursor === 0) this.pieceIndex = Math.floor(Math.random() * PIECES.length)
    this.nextTime = this.ctx.currentTime + 0.08
    this.timer = window.setInterval(this.tick, 90)
    this.tick()
  }

  private stopMusic(): void {
    if (this.timer) window.clearInterval(this.timer)
    this.timer = 0
  }

  private tick = (): void => {
    const ctx = this.ctx
    if (!ctx || !this.musicOn) return
    const piece = PIECES[this.pieceIndex]
    const step = 0.5
    const horizon = ctx.currentTime + 0.28
    let guard = 0
    while (this.nextTime < horizon && guard < 16) {
      guard++
      const beatLength = 60 / piece.bpm
      for (const note of piece.notes) {
        if (Math.abs(note.beat - this.cursor) < 0.02) this.playNote(this.nextTime, note)
      }
      this.cursor += step
      this.nextTime += beatLength * step
      if (this.cursor >= piece.beats - 0.01) {
        this.cursor = 0
        this.pieceIndex = otherPiece(this.pieceIndex)
        this.nextTime += 0.9
        break
      }
    }
  }

  private playNote(time: number, note: Note): void {
    const ctx = this.ctx
    const dest = this.musicGain
    if (!ctx || !dest) return
    const freq = midiToHz(note.midi)
    const osc = ctx.createOscillator()
    const overtone = ctx.createOscillator()
    const overtoneGain = ctx.createGain()
    const filter = ctx.createBiquadFilter()
    const gain = ctx.createGain()
    osc.type = "sine"
    overtone.type = "triangle"
    osc.frequency.setValueAtTime(freq, time)
    overtone.frequency.setValueAtTime(freq * 2, time)
    overtoneGain.gain.value = note.voice === "bass" ? 0.08 : 0.18
    filter.type = "lowpass"
    filter.frequency.setValueAtTime(note.voice === "bass" ? 420 : 1600, time)
    const peak = (note.voice === "bass" ? 0.22 : 0.11) * note.vel
    const dur = Math.max(0.25, (note.beats * 60) / PIECES[this.pieceIndex].bpm * 0.92)
    gain.gain.setValueAtTime(0.0001, time)
    gain.gain.exponentialRampToValueAtTime(peak, time + 0.035)
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * 0.35), time + Math.min(0.28, dur * 0.45))
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur)
    osc.connect(filter)
    overtone.connect(overtoneGain)
    overtoneGain.connect(filter)
    filter.connect(gain)
    gain.connect(dest)
    osc.start(time)
    overtone.start(time)
    osc.stop(time + dur + 0.05)
    overtone.stop(time + dur + 0.05)
  }

  private burst(freq: number, dur: number, volume: number, type: BiquadFilterType): void {
    const ctx = this.ctx
    const dest = this.sfxGain
    if (!ctx || !dest || !this.noise) return
    const source = ctx.createBufferSource()
    source.buffer = this.noise
    const filter = ctx.createBiquadFilter()
    filter.type = type
    filter.frequency.value = freq
    filter.Q.value = 0.7
    const gain = ctx.createGain()
    const now = ctx.currentTime
    gain.gain.setValueAtTime(volume, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur)
    source.connect(filter)
    filter.connect(gain)
    gain.connect(dest)
    source.start(now)
    source.stop(now + dur + 0.02)
  }

  private tone(freq: number, dur: number, volume: number): void {
    const ctx = this.ctx
    const dest = this.sfxGain
    if (!ctx || !dest) return
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = "sine"
    osc.frequency.value = freq
    const now = ctx.currentTime
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur)
    osc.connect(gain)
    gain.connect(dest)
    osc.start(now)
    osc.stop(now + dur + 0.02)
  }
}
