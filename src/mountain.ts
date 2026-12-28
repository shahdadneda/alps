import { clamp, mix, noise, random, smooth } from './maths'

// Metres, with s increasing down the valley. Rendering uses z = -s.
// Keep numeric terrain construction independent of the renderer.
export type Route = {
  name: string
  altitude: number
  length: number
  seed: number
  grade: number
  density: number
  width: number
  jumps: number
  sky: 0 | 1 | 2
  railwayAt?: number
  forestAtSummit?: boolean
}

export const routes: readonly Route[] = [
  {
    name: 'Col du Soleil',
    altitude: 2840,
    length: 2400,
    seed: 12,
    grade: 0.296,
    density: 0.74,
    width: 23,
    jumps: 1.0,
    sky: 0,
    railwayAt: 1520,
  },
  {
    name: 'Bois de Brume',
    altitude: 2130,
    length: 1850,
    seed: 78,
    grade: 0.233,
    density: 0.97,
    width: 14,
    jumps: 0.71,
    sky: 1,
    forestAtSummit: true,
  },
  {
    name: 'Crête Rose',
    altitude: 3320,
    length: 3200,
    seed: 41,
    grade: 0.344,
    density: 0.56,
    width: 28,
    jumps: 1.36,
    sky: 2,
  },
]
export type Prop = {
  x: number
  s: number
  y: number
  size: number
  spin: number
  type: 'fir' | 'rock' | 'hut' | 'tower' | 'pole' | 'chapel' | 'pier'
  radius: number
}
export type Rail = { s: number; x: number; y: number }
export type Lift = { s: number; x: number; angle: number; h: number }
const { sin, abs, max } = Math
const bin = 12
export class Mountain {
  props: Prop[] = []
  cells = new Map<number, Prop[]>()
  lifts: Lift[] = []
  rail?: Rail
  readonly route: Route
  constructor(
    readonly index: number,
    custom?: Route,
  ) {
    this.route = custom ?? routes[index]
    if (!custom) this.populate()
  }
  line(s: number) {
    const seed = this.route.seed
    return (
      (sin(0.012 * s + seed) * 18 + sin(0.024 * s) * 6 + sin(0.005 * s - seed) * 22) *
      smooth(19, 145, s) *
      smooth(this.route.length, this.route.length - 250, s)
    )
  }
  branch(_s: number) {
    return 0
  }
  width(s: number) {
    return this.route.width * (1 + 0.24 * sin(s * 0.022) + 0.3 * sin(s * 0.009 + this.route.seed))
  }

  height(x: number, s: number) {
    const { seed, length, grade, jumps } = this.route
    const d = abs(x - this.line(s))
    const end = max(0, s - length + 48)
    const start = smooth(0, 55, s)
    const run = Math.min(length + 40, s)
    const rolling =
      (3.7 * sin(run * 0.026 + seed) +
        1.27 * sin(run * 0.056) +
        (1.08 * noise(x * 0.048, run * 0.049 + seed) + 0.21 * noise(x * 0.114, run * 0.12)) * jumps) *
      start *
      smooth(length + 30, length - 85, s)
    // A small shelf at the top, a faster pitch over its lip, a flat apron at the lodge.
    let y = -run * grade + grade * (Math.min(9, run) * 0.58 + (end < 88 ? (end * end) / 176 : 44)) + rolling
    const bank = smooth(22, 135, d)
    y +=
      (1.85 * noise(x * 0.039 + seed, s * 0.024) + 3.8 * noise(x * 0.016, s * 0.011)) * bank +
      Math.min(130, max(0, d - 48)) ** 1.6 * 0.016
    // Long wind lips in the bowl taper off across the fall line.
    const band = Math.round(s / 116)
    if (band > 0 && band * 116 < length - 80 && d < 80) {
      const at = band * 116 + sin(seed + band * 8) * 20
      const lip = (s - at + 0.135 * x * sin(band * 2)) / jumps
      const across = (x - this.line(at) - 16 * sin(band * 5.1 + seed)) / 17
      y += 2.22 * jumps * smooth(-13, 1, lip) * smooth(8, 1, lip) * smooth(1.45, 0.3, abs(across))
    }
    if (d > 94) {
      const cliff = smooth(94, 485, d)
      const ridge = smooth(-0.59, 0.75, noise(x * 0.0012 + seed, s * 0.00157))
      const spine = noise(x * 0.003, s * 0.003 + seed)
      y +=
        cliff *
        (d * (-0.085 + 0.417 * ridge) +
          118 * spine +
          32 * noise(x * 0.009, s * 0.008 + seed) +
          13 * noise(x * 0.022, s * 0.018))
    }
    return y
  }

  protected place(type: Prop['type'], x: number, s: number, size: number, spin: number, radius: number) {
    const p = { type, x, s, size, spin, radius, y: this.height(x, s) }
    this.props.push(p)
    if (radius > 0 && abs(x) < 180) {
      const key = Math.floor(s / bin)
      if (!this.cells.has(key)) this.cells.set(key, [])
      this.cells.get(key)!.push(p)
    }
  }
  private populate() {
    const { seed, length, density, railwayAt, forestAtSummit } = this.route
    const rand = random(seed)
    for (let i = 0; i < 3; i++) {
      const s = [137, length * 0.415, length * 0.807][i]
      const x = this.line(s)
      const angle = i % 2 ? -0.35 : 0.26
      this.lifts.push({ x, s, angle, h: this.height(x, s) + 26 })
      for (const k of [-1, 1]) this.place('tower', x + 49 * k, s + angle * 49 * k, 1, angle, 1.3)
    }
    for (let i = 0; i < Math.floor(length / 450); i++) {
      const s = 245 + i * 446 + rand() * 90
      const x = this.line(s) + (i % 2 ? 1 : -1) * (this.width(s) + 6)
      this.place('hut', x, s, 0.86 + rand() * 0.45, rand() * 0.56 - 0.28, 5)
    }
    this.place('hut', -14, length + 10, 1.44, 0.33, 6.8)
    this.place('hut', 22, length + 25, 1.16, -0.25, 5)
    this.place('chapel', -32, length + 56, 1, 0.34, 6)
    for (const [x, s, scale, angle] of [
      [-49, 43, 1.38, -0.31],
      [-21, 79, 1.74, 0.39],
      [8, 101, 1.28, 0.09],
      [32, 67, 1.69, -0.26],
      [-3, 71, 1.26, -0.4],
      [17, 57, 0.93, 0.13],
      [-22, 113, 1.26, 0.23],
      [-64, 79, 0.91, 0.41],
      [62, 96, 1.33, 0.78],
    ])
      this.place('hut', x, length + s, scale, angle, scale * 4.1)
    for (let s = 52; s < length - 40; s += 58) {
      const sign = (Math.round((s - 52) / 58) % 2) * 2 - 1
      this.place('pole', this.line(s) + this.width(s) * 0.86 * sign, s, 1, sign, 0)
    }
    if (railwayAt !== undefined) {
      const s = railwayAt,
        x = this.line(s)
      this.rail = { x, s, y: this.height(x, s) }
      for (let j = -154; j <= 154; j += 44) this.place('pier', x + j, s, 1, 0, 3.15)
    }
    const landmarks = this.props.filter((p) => p.type !== 'pole')
    // Keep the skyline legible from the starting shelf.
    for (const [x, s, h] of [
      [-9, 5, 9],
      [-11, 8, 12],
      [-7.4, 9, 5.2],
      [10.8, 7, 8],
      [12, 10, 12],
      [8.9, 9, 3.6],
      [6.7, 3.95, 5.6],
      [-5.6, 5.8, 5.2],
      [-17, 16, 8],
      [18, 16, 6],
    ]) {
      this.place('fir', x, s, h, rand() * 6, 0.23 + h * 0.025)
    }
    for (let s0 = -34; s0 < length + 385; s0 += 5.8) {
      for (let x0 = -395; x0 < 395; x0 += 5.8) {
        const s = s0 + rand() * 5.72,
          x = x0 + rand() * 5.72
        const d = abs(x - this.line(s))
        if (this.rail && abs(this.rail.s - s) < 5 && abs(x - this.rail.x) > 84) continue
        if (s < 23 && d < 17) continue
        if (s > length - 31 && s < length + 49 && d < 18) continue
        const w = this.width(s)
        const patch = noise(x * 0.027 + seed, s * 0.023) * 0.5 + noise(x * 0.012, s * 0.008 + seed) * 0.44
        const treeline = forestAtSummit ? 1 : mix(0.46, 1, smooth(90, length * 0.52, s))
        const cover = clamp(0.78 + patch * 1.4 + 0.39 * sin(0.009 * s)) * density
        const narrows = smooth(0.05, 0.76, sin(s * 0.018 + seed * 0.2)) * smooth(80, 260, s)
        const chance =
          Math.max(0.022, cover) *
          mix(0.49, 1, treeline) *
          smooth(w * (0.72 - 0.37 * narrows), w * (1.26 - 0.49 * narrows) + 5, d) *
          smooth(386, 116, d)
        const t = rand()
        const rock = t > chance && t < chance + 0.043 * smooth(w * 0.72, w + 16, d) * smooth(205, 89, d)
        if (!rock && t > chance) continue
        if (landmarks.some((a) => Math.abs(s - a.s) < a.radius + 3 && Math.abs(a.x - x) < a.radius + 3))
          continue
        if (rock) {
          const size = 0.4 + 3.9 * rand() ** 2
          this.place('rock', x, s, size, rand() * 6, size * 0.89)
        } else {
          const size = (2.5 + 10.7 * Math.pow(rand(), 0.74)) * (0.76 + 0.33 * treeline)
          this.place('fir', x, s, size, rand() * 6, 0.18 + size * 0.025)
        }
      }
    }
  }
  visit(x: number, s: number, range: number, fn: (p: Prop, dx: number, ds: number) => void) {
    for (let k = Math.floor((s - range - 7) / bin); k <= Math.floor((s + range + 7) / bin); k++) {
      const group = this.cells.get(k)
      if (!group) continue
      for (const p of group) {
        const dx = x - p.x,
          ds = s - p.s
        if (abs(dx) < range + p.radius && abs(ds) < range + p.radius) fn(p, dx, ds)
      }
    }
  }
}
