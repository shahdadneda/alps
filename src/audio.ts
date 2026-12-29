import { clamp, random, smooth } from './maths'
import { fire } from './stroll'
import { cableX, dock } from './whistler'
import type { Skier } from './skier'
import type { Journey } from './lift'

export function read(key: string, fallback: number) {
  try {
    const saved = localStorage.getItem('alps.' + key)
    if (saved !== null && Number.isFinite(Number(saved))) return Number(saved)
  } catch {
    /* Storage is optional in embedded and private windows. */
  }
  return fallback
}
export function save(key: string, value: number) {
  try {
    localStorage.setItem('alps.' + key, String(value))
  } catch {
    /* session only */
  }
}

type Band = { filter: BiquadFilterNode; gain: GainNode; pan: StereoPannerNode }
type Mixer = {
  context: AudioContext
  master: GainNode
  music: GainNode
  effects: GainNode
  wind: Band
  breeze: Band
  scrape: Band
  ski: Band
  powder: Band
  embers: GainNode
  flame: Band
  flag: Band
  thump: Band
  source: HTMLAudioElement
  texture: GainNode
  contact: AudioBufferSourceNode
  trees: Band
  rail: Band
  square: GainNode
  crowd: AudioBufferSourceNode
}
function mixer(): Mixer {
  const context = new AudioContext()
  const master = context.createGain()
  master.gain.value = 0
  master.connect(context.destination)
  const music = context.createGain(),
    effects = context.createGain()
  music.connect(master)
  effects.connect(master)
  const source = new Audio('./audio/drift.mp3')
  source.loop = true
  context.createMediaElementSource(source).connect(music)
  const texture = context.createGain(),
    contact = context.createBufferSource()
  texture.gain.value = 0
  contact.loop = true
  contact.connect(texture).connect(effects)
  // The crossfaded snow recording carries the grain of the surface.
  // Procedural layers can still respond immediately during this download.
  void fetch('./audio/powder.mp3')
    .then((r) => r.arrayBuffer())
    .then((data) => context.decodeAudioData(data))
    .then((buffer) => {
      contact.buffer = buffer
      contact.start()
    })
    .catch(() => {})
  const square = context.createGain(),
    crowd = context.createBufferSource()
  square.gain.value = 0
  crowd.loop = true
  crowd.connect(square).connect(effects)
  void fetch('./audio/square.mp3')
    .then((r) => r.arrayBuffer())
    .then((data) => context.decodeAudioData(data))
    .then((buffer) => {
      crowd.buffer = buffer
      crowd.start()
    })
    .catch(() => {})
  const rand = random(799)
  const buffer = context.createBuffer(1, context.sampleRate * 7, context.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = rand() * 2 - 1
  function band(type: BiquadFilterType, freq: number, q: number): Band {
    const src = context.createBufferSource()
    src.buffer = buffer
    src.loop = true
    const filter = context.createBiquadFilter(),
      gain = context.createGain(),
      pan = context.createStereoPanner()
    gain.gain.value = 0
    filter.type = type
    filter.frequency.value = freq
    filter.Q.value = q
    src.connect(filter).connect(gain).connect(pan).connect(effects)
    src.start(0, rand() * 6)
    return { filter, gain, pan }
  }
  // Reuse a short bed of irregular, rapidly decaying log pops. Their
  // direct gain is positional, under the same effects and mute controls.
  const pops = context.createBuffer(1, context.sampleRate * 11, context.sampleRate)
  const samples = pops.getChannelData(0)
  for (let j = 0; j < 158; j++) {
    const start = Math.floor(rand() * (samples.length - 6000)),
      length = 180 + Math.floor(rand() ** 3 * 5700)
    let low = 0
    for (let i = 0; i < length; i++) {
      low = 0.6 * low + 0.4 * (rand() * 2 - 1)
      samples[start + i] += low * Math.exp((-6 * i) / length) * (0.2 + (0.62 * length) / 5900)
    }
  }
  const bark = context.createBufferSource(),
    embers = context.createGain()
  bark.buffer = pops
  bark.loop = true
  embers.gain.value = 0
  bark.connect(embers).connect(effects)
  bark.start()
  return {
    embers,
    flame: band('lowpass', 386, 0.45),
    context,
    master,
    music,
    effects,
    source,
    texture,
    contact,
    trees: band('bandpass', 730, 0.8),
    square,
    crowd,
    rail: band('lowpass', 161, 2.3),
    wind: band('lowpass', 240, 0.21),
    breeze: band('bandpass', 539, 0.91),
    scrape: band('bandpass', 1560, 0.66),
    ski: band('bandpass', 620, 0.52),
    powder: band('highpass', 2700, 0.21),
    flag: band('bandpass', 1090, 1.6),
    thump: band('lowpass', 155, 2.6),
  }
}

export class Sound {
  fx = clamp(read('fx', 0.76))
  music = clamp(read('music', 0.58))
  muted = !!read('mute', 0)
  private mix?: Mixer
  private impact = 0
  private air = false
  private cup = false
  private lastGate = -Infinity

  wake() {
    // Always enter from a user gesture. Silence is a valid fallback if
    // embedded playback is denied or Web Audio isn't available.
    if (this.muted) return
    try {
      this.mix ??= mixer()
      const { context, source } = this.mix
      if (context.state !== 'running') void context.resume().catch(() => {})
      if (source.paused) void source.play().catch(() => {})
    } catch {
      return
    }
  }
  setVolume(key: 'music' | 'fx', v: number) {
    this[key] = clamp(v)
    save(key, this[key])
    if (v > 0) {
      this.muted = false
      save('mute', 0)
      this.wake()
    }
  }
  toggle() {
    this.muted = !this.muted
    save('mute', Number(this.muted))
    if (!this.muted) {
      if (!this.fx && !this.music) this.setVolume('fx', 0.76)
      this.wake()
    }
  }
  sleep() {
    if (!this.mix) return
    this.mix.source.pause()
    void this.mix.context.suspend().catch(() => {})
  }
  update(
    p: Skier,
    mode: 'active' | 'summit' | 'pause',
    phase: string,
    elapsed: number,
    lastGate: number,
    sip: number,
    trip: Journey,
  ) {
    const mix = this.mix
    if (!mix) return
    const { context, wind, breeze, ski, scrape, powder, thump } = mix
    const now = context.currentTime
    const active = mode === 'active'
    const spd = active && !p.walking && phase !== 'ride' ? clamp(p.speed / 30) : 0
    const crunch =
      active && phase === 'plaza' && p.walking
        ? smooth(0.1, 1, p.speed) * Math.pow(Math.abs(Math.sin((Math.PI * p.gait) / 0.86)), 6)
        : 0
    if (lastGate !== this.lastGate) {
      this.lastGate = lastGate
      if (active && phase === 'run' && elapsed - lastGate < 0.16) {
        // The two edges of the fabric snap past the skier in quick succession.
        const slap = mix.flag.gain.gain
        slap.cancelScheduledValues(now)
        slap.setTargetAtTime(0.22, now, 0.008)
        slap.setTargetAtTime(0.05, now + 0.036, 0.016)
        slap.setTargetAtTime(0.125, now + 0.08, 0.008)
        slap.setTargetAtTime(0, now + 0.105, 0.045)
        mix.flag.filter.frequency.setValueAtTime(1870, now)
        mix.flag.filter.frequency.exponentialRampToValueAtTime(521, now + 0.18)
      }
    }
    const cut = active ? Math.abs(p.edge) + p.brake : 0
    const gust = Math.sin(now * 0.62) + 0.6 * Math.sin(now * 1.39 + 0.2) + 0.35 * Math.cos(now * 2.38)
    const surface = p.grounded ? spd : 0
    const loose = p.powder
    const pan = p.edge * 0.34
    const grain = 1 + 0.071 * Math.sin(p.distance * 2.1) + 0.14 * Math.cos(p.distance * 0.61)
    const level = (v: AudioParam, n: number, k = 0.054) => v.setTargetAtTime(n, now, k)
    const fade = smooth(0, 2.3, 104 - mix.source.currentTime)
    level(mix.music.gain, this.music * (phase === 'cafe' ? 1.05 : 1.43) * fade, 0.42)
    level(mix.effects.gain, this.fx)
    level(
      mix.texture.gain,
      crunch * 0.48 + Math.sqrt(surface) * (0.95 + 0.67 * cut) + p.push * 0.34 * Number(active),
      0.036,
    )
    level(mix.contact.playbackRate, 0.84 + 0.39 * spd + 0.12 * Math.abs(p.edge) - loose * 0.18, 0.15)
    level(mix.master.gain, this.muted ? 0 : mode === 'pause' ? 0.26 : 1.04, 0.101)
    level(wind.gain.gain, 0.111 + 0.022 * gust + spd * spd * 0.35)
    level(wind.filter.frequency, 216 + gust * 32 + 292 * spd)
    level(wind.pan.pan, -0.12 + gust * 0.12 + pan, 0.14)
    level(breeze.gain.gain, 0.019 + 0.054 * spd + 0.004 * gust)
    level(breeze.filter.frequency, 505 + gust * 46 + spd * 225)
    level(breeze.pan.pan, 0.2 - 0.1 * gust)
    level(ski.gain.gain, grain * Math.sqrt(surface) * (0.042 + 0.058 * cut), 0.037)
    level(ski.filter.frequency, 410 + 420 * spd + 357 * cut - loose * 208)
    level(scrape.pan.pan, -pan)
    level(scrape.gain.gain, grain * surface * (0.011 + 0.044 * cut) * (1 - 0.73 * loose))
    level(scrape.filter.frequency, 1534 + 851 * p.brake + 181 * cut)
    level(
      powder.gain.gain,
      0.032 * crunch + surface * (0.004 + 0.011 * loose + (0.017 + 0.019 * loose) * cut + 0.04 * p.landing),
    )
    level(mix.trees.gain.gain, p.rush * spd * 0.215, 0.049)
    level(mix.trees.pan.pan, p.pan, 0.046)
    level(mix.trees.filter.frequency, 378 + spd * 502 + p.rush * 290)
    const ride = phase === 'ride'
    const villageTime = trip.lane === 1 ? trip.duration - elapsed : trip.fromMidstation ? Infinity : elapsed
    const plaza = ride
      ? 1 - smooth(0.4, 4.6, villageTime)
      : phase === 'done'
        ? 1
        : smooth(dock - 212, dock - 12, p.s)
    // The square is a quiet field bed. Bring voices forward once seated.
    level(mix.square.gain, plaza * (phase === 'cafe' ? 5.9 : 3.55), 0.48)
    const heat =
      active && phase === 'plaza' ? smooth(13, 1.6, Math.hypot(p.x - fire.x, dock - p.s - fire.z)) : 0
    level(mix.embers.gain, 0.37 * heat, 0.17)
    level(mix.flame.gain.gain, (0.105 + 0.019 * Math.sin(now * 5.4)) * heat, 0.09)
    const served = phase === 'cafe' && elapsed > 3.07 && !sip
    if (served && !this.cup) {
      // Ceramic against a saucer, then a much quieter second contact.
      for (const [freq, delay, gain, ring] of [
        [321, 0, 0.048, 0.055],
        [1721, 0, 0.013, 0.12],
        [2520, 0, 0.015, 0.11],
        [4382, 0, 0.009, 0.07],
        [2249, 0.053, 0.009, 0.086],
        [3481, 0.053, 0.008, 0.061],
      ]) {
        const tone = context.createOscillator(),
          amp = context.createGain()
        tone.frequency.value = freq
        amp.gain.setValueAtTime(gain, now + delay)
        amp.gain.exponentialRampToValueAtTime(0.0001, now + delay + ring)
        tone.connect(amp).connect(mix.effects)
        tone.start(now + delay)
        tone.stop(now + delay + ring + 0.015)
      }
    }
    this.cup = served
    const dx = ride ? 0 : cableX(p.s) - p.x
    const proximity =
      ride || phase === 'station' ? 0.83 : (1 - smooth(3, 52, Math.abs(dx))) * (0.28 + 0.44 * plaza)
    const wheels = Math.pow(Math.max(0, Math.sin(13.1 * now)), 6)
    level(mix.rail.gain.gain, proximity * (0.33 + 0.17 * wheels), 0.041)
    level(mix.rail.filter.frequency, 134 + 42 * wheels + 13 * Math.sin(now * 2.9))
    level(mix.rail.pan.pan, clamp(dx / 53, -0.85, 0.85))
    const impact = active ? Math.max(p.landing, p.hit) : 0
    if (impact > this.impact + 0.105 || (active && !p.grounded && !this.air)) {
      thump.gain.gain.cancelScheduledValues(now)
      thump.gain.gain.setTargetAtTime(0.32 + impact * 1.25, now, 0.009)
      thump.gain.gain.setTargetAtTime(0, now + 0.029, 0.065)
    }
    this.impact = impact
    this.air = !p.grounded
  }
}
