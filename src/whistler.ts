import { Mountain, type Route } from './mountain'
import { clamp, mix, noise, random, smooth } from './maths'

export const end = 3300
export const floor = -1176
export const dock = end + 82
export const lodgeLift = -10
export const lodgeBoard = { x: 6.47, s: 12.5, width: 3.76 } as const
export const cableX = (s: number) => 14 + (13.2904 * (s - lodgeLift)) / (dock - lodgeLift)
// An open, two-way terminal on the outside of the turn above Fir Glade.
export const mid = { s: 1664, level: -582, halfLength: 8, cableHeight: 5.85 } as const
// Roundhouse remains the datum for the original trail and its saved times.
export const peak = -360
export const peakLift = peak - 10
export const starts = {
  summit: { s: peak, x: 0, heading: 0, name: 'Summit' },
  roundhouse: { s: 0, x: 0, heading: 0, name: 'Roundhouse' },
  midstation: { s: mid.s - 24, x: 0, heading: -0.36, name: 'Midstation' },
} as const
export type Start = keyof typeof starts
// The rail shows the whole trail from the highest available point,
// even if the skier joined halfway down.
export function progressAt(s: number, origin: Start) {
  const top = origin === 'summit' ? peak : 0
  return clamp((s - top) / (end - top))
}
export const fork = 1730
export const signS = 1793
export const returnViews = [
  peak,
  peak + 32,
  0,
  32,
  mid.s - 35,
  mid.s,
  1684,
  1720,
  end - 70,
  end,
  dock - 3,
  dock + 29,
] as const
const route: Route = {
  name: 'Whistler Mountain',
  altitude: 1850,
  length: end,
  seed: 610,
  grade: 0.3175,
  width: 23,
  density: 0.78,
  jumps: 0.8,
  sky: 0,
}
const { sin, abs, max, min } = Math

// Hermite profile of the fall line. The second crest of Lower Olympic
// briefly hides the roofs, then the slope flattens into a landing apron.
const sections = [
  [-1800, -615, 0.36],
  [-500, -157, 0.04],
  [peak - 20, -151, 0.04],
  [peak, -150, 0.1],
  [-308, -134, 0.5],
  [-230, -89, 0.44],
  [-152, -55, 0.52],
  [-69, -13, 0.42],
  [-24, -1, 0.04],
  [0, 0, 0.1],
  [62, 17, 0.41],
  [460, 177, 0.352],
  [840, 297, 0.42],
  [1200, 446, 0.33],
  [1490, 535, 0.3],
  [1710, 598, 0.35],
  [1980, 703, 0.425],
  [2190, 797, 0.448],
  [2476, 905, 0.372],
  [2680, 989, 0.42],
  [2800, 1038, 0.39],
  [2910, 1077, 0.25],
  [2990, 1087, 0.12],
  [3090, 1119, 0.43],
  [3200, 1156, 0.28],
  [3270, 1171, 0.18],
  [3300, 1175, 0.08],
  [3325, 1176, 0],
]
// Cache the long, shared profile once. Thousands of vertices share a row.
function profile(s: number) {
  if (s >= end + 25) return floor
  let i = 1
  while (sections[i][0] < s) i++
  const [a, low, slope] = sections[i - 1],
    [b, high, last] = sections[i]
  const d = b - a,
    t = (s - a) / d
  return -(low + (high - low) * t * t * (3 - 2 * t) + d * t * (1 - t) * (slope * (1 - t) - last * t))
}
// Irregular linked turns. The middle two routes share the saddle and runout.
// Progress is distance down-valley, not arc length along the groomed run.
export const bends = [
  [0, 0],
  [39, 0],
  [166, -40],
  [384, 61],
  [578, -31],
  // The Icefall leads into a quick succession of banked corners.
  [691, 22],
  [786, -18],
  [878, 21],
  [978, -25],
  [1140, 49],
  [1290, -22],
  [1406, 29],
  [1500, -13],
  [1588, 24],
  [1694, -25],
  // Broad traverses either side of the cedar island and across the lake.
  [1840, -82],
  [1990, -22],
  [2108, -67],
  [2250, -12],
  [2362, -55],
  [2548, 33],
  // A last set of linked edges before the roofs come into sight.
  [2672, -17],
  [2768, 25],
  [2892, -26],
  [3012, 23],
  [3130, -32],
  [3284, 0],
]
// Four sets of brush gates. The offsets suggest a line into the next
// turn and leave the shoulders free for jumps. Coordinates shared by the
// flag geometry, crossed-plane test, and live paper map.
export const sets = [
  [
    [112, 4],
    [187, 6],
    [259, -5],
    [325, 5],
    [386, -6],
    [480, 5],
  ],
  // Alternate wide and late through the Icefall S-bends. The left
  // lip at 730 m has its own line outside the third pair.
  [
    [573, -4],
    [642, 5],
    [711, 4],
    [788, -4],
    [875, 4],
    [963, -5],
  ],
  [
    [1254, -5],
    [1314, 6],
    [1393, -6],
    [1452, 4],
    [1510, 6],
    [1583, -5],
  ],
  [
    [2612, -5],
    [2687, 6],
    [2760, -6],
    [2884, 5],
    [3005, -6],
    [3121, 5],
  ],
] as const
export const gates = sets.flatMap((set, section) =>
  set.map(([s, offset], i) => ({ s, offset, section, i, half: section === 2 ? 4.9 : 5.65 })),
)

// Optional lips sit on the outsides of the run, leaving the main line smooth.
export const lips = [
  [413, 17, 2],
  [730, -15, 1.55],
  [1080, 16, 1.95],
  [1150, 16, 2.18],
  [1234, 15, 1.8],
  [2220, -15, 1.3],
  [2280, -15, 1.95],
  [2446, -15, 1.62],
  [2675, 17, 1.66],
  [2977, 16, 2.12],
]
export const gallery = [1850, 1859, 1868, 1877, 1886] as const
export const lake = { x: -100, s: 2372, y: profile(2372) + 0.48 }
export const bridge = 264
export const huts = [
  { x: -63, s: 956, scale: 0.98, angle: 0.43, name: 'PATROL' },
  { x: 78, s: 2548, scale: 1.48, angle: -0.48, name: 'RAVEN  LODGE' },
]
export const guns = [866, 1018, 1310, 1530, 2492, 2740, 2822, 2975, 3104]
export const aspens = [1430, 1585, 1960, 2160, 2288, 2610, 2750, 2995]
export class Whistler extends Mountain {
  readonly towers: number[] = []
  private lastS = NaN
  private base = 0
  private centre = 0
  private shoulder = 0
  private otherLine = 0
  private roller = 0
  private forestBlend = 0
  private bankSide = 0
  private jumpOffset = 0
  private jumpHeight = 0
  constructor() {
    super(3, route)
    this.seedValley()
  }
  override line(s: number) {
    if (s < 0) return -22 * smooth(-325, -235, s) * smooth(-100, -235, s)
    if (s >= 3284) return 0
    let i = 1
    while (bends[i][0] < s) i++
    const [a, x] = bends[i - 1],
      [b, X] = bends[i]
    return mix(x, X, smooth(a, b, s))
  }
  override branch(s: number) {
    if (s <= 1680 || s >= 2205) return 0
    // A narrower, independent S across the hollow. The first and last
    // tangents blend into the parent track rather than pinching the join.
    const split = 47 * smooth(1680, 1870, s) * smooth(2205, 2040, s)
    const depth = 12 * smooth(1810, 1926, s) * smooth(2010, 1926, s)
    const hook = 11 * smooth(1990, 2070, s) * smooth(2150, 2070, s)
    return split - depth + hook
  }
  override width(s: number) {
    return (
      24.7 +
      2.86 * sin(0.012 * s) -
      5.25 * smooth(595, 690, s) * smooth(946, 889, s) -
      4.02 * smooth(2610, 2670, s) * smooth(2930, 2860, s) +
      5.2 * smooth(955, 620, s) -
      5.8 * smooth(1290, 1520, s) * smooth(2362, 2150, s) +
      17 * smooth(3070, 3285, s)
    )
  }
  override height(x: number, s: number) {
    if (this.lastS !== s) {
      this.lastS = s
      this.centre = this.line(s)
      this.shoulder = this.width(s) * 0.88
      this.otherLine = this.branch(s)
      this.base = profile(s)
      this.forestBlend = smooth(1150, 1490, s) * smooth(2430, 2150, s)
      // Curvature over a skiable arc, rather than the sign of a single
      // segment. The wall rises outside the apex, then unwinds at the exit.
      const sculpt =
        smooth(55, 144, s) * smooth(3200, 3110, s) * (smooth(1680, 1590, s) + smooth(2174, 2253, s))
      this.bankSide = sculpt
        ? sculpt * clamp((2 * this.centre - this.line(s - 38) - this.line(s + 38)) / 21, -1, 1)
        : 0
      this.jumpHeight = 0
      if (s > 360 && s < 3000)
        for (const [lip, across, h] of lips) {
          if (s < lip - 14 || s > lip + 10) continue
          this.jumpOffset = across
          this.jumpHeight = h * smooth(lip - 14, lip, s) * smooth(lip + 10, lip, s)
          break
        }
      this.roller =
        (sin(s * 0.023) * 1.46 + sin(0.054 * s) * 0.38) * smooth(22, 90, s) * smooth(2750, 2640, s)
    }
    const d = abs(x - this.centre),
      apron = smooth(3070, 3290, s)
    const b = smooth(8, 65, s) * smooth(3240, 3150, s)
    const bank = smooth(27 + 32 * this.forestBlend, 131, d)
    let y = this.base + this.roller
    if (b > 0) {
      y +=
        b *
        ((0.34 * noise(0.049 * x, s * 0.045) + 0.061 * noise(0.12 * x, s * 0.12)) *
          (1 - 0.45 * this.forestBlend) +
          (3.82 * noise(x * 0.019, s * 0.014) + 1.23 * noise(x * 0.035, s * 0.036)) * bank)
      if (this.bankSide) {
        const outside = (x - this.centre) * Math.sign(this.bankSide)
        y += abs(this.bankSide) * smooth(7, 31, outside) * smooth(51, 31, outside) * 3.3
      }
      const margin = min(d - this.shoulder, abs(x - this.centre - this.otherLine) - 11.2)
      if (margin > -0.8 && margin < 21) {
        const rim = smooth(-0.8, 4.7, margin) * smooth(21, 4.7, margin)
        y += rim * b * (0.52 + 0.16 * sin(s * 0.133) + 0.24 * noise(0.12 * x, 0.052 * s))
      }
      if (this.jumpHeight) y += this.jumpHeight * smooth(9.2, 4.4, abs(x - this.centre - this.jumpOffset))
    }
    y += (1 - apron) * 0.014 * min(max(0, d - 48 - this.forestBlend * 23), 132) ** 1.61
    // Exposed shoulders in the high alpine, alternating between a hanging
    // valley to the east and wind-scoured walls above the snow line.
    if (s < 1210 && s > 90) {
      const west = smooth(32, 102, this.centre - x),
        east = smooth(35, 129, x - this.centre)
      y +=
        smooth(90, 200, s) *
        smooth(1210, 960, s) *
        (west * (23 + 16 * sin(s * 0.015) + 13 * noise(x * 0.022, s * 0.028)) +
          east * (14 * sin(s * 0.009) - 21 + 13 * noise(x * 0.011, s * 0.018)))
      if (abs(s - bridge) < 48)
        y += smooth(48, 8, abs(s - bridge)) * smooth(27, 62, abs(x)) * (x > 0 ? 24 : 9)
    }
    // Small level benches carved into the uphill side. The apron extends
    // under the veranda, snowcat tracks and work area behind each hut.
    if (abs(s - mid.s) < 29 && x > 4 && x < 45) {
      // Blend into the shoulder only. Both skiing lines keep their grades.
      const bench = smooth(29, 10, abs(s - mid.s)) * smooth(4, 11, x) * smooth(45, 32, x)
      y = mix(y, mid.level, bench * smooth(13.5, 21, x - this.centre))
    }
    if (s > 914 && s < 984 && x < -36) {
      const flat = smooth(24, 11, abs(x + 60)) * smooth(33, 13, abs(s - 951))
      y = mix(y, profile(951) + 1.63, flat)
    }
    if (abs(s - 2545) < 31 && x > 54) {
      const flat = smooth(24, 12, abs(x - 77)) * smooth(31, 13, abs(s - 2545))
      y = mix(y, profile(2545) + 2.4, flat)
    }
    if (abs(s - lake.s) < 66 && x < -66) {
      const r = Math.sqrt(((x - lake.x) / 26) ** 2 + ((s - lake.s) / 18) ** 2)
      // Ease the downhill shore into the mountain. A short transition
      // here created a steep lip that could suddenly lift the chase camera.
      const shore = 1.65 + 1.52 * smooth(0, 19, s - lake.s)
      y = mix(y, lake.y - 0.22 + 0.48 * smooth(0.88, 1.05, r), smooth(shore, 1.09, r) * smooth(-66, -77, x))
    }
    if (s < 0) {
      // A wind-scoured shoulder, with a sheltered lane through the lodge.
      const rim = smooth(24, 92, d)
      const upper = smooth(-25, -170, s)
      y +=
        upper *
        rim *
        ((x < 0 ? 18 : -28) + 33 * noise(x * 0.009, s * 0.004) + 9 * noise(x * 0.028, s * 0.026))
      y +=
        smooth(-25, -82, s) *
        smooth(peak, peak + 64, s) *
        (0.76 * sin(s * 0.066) + 0.29 * noise(x * 0.047, s * 0.05) + 2.7 * smooth(11, 29, d))
    }
    // Beyond the Stroll, two overlapping spurs separate the valley floor
    // from the glaciated skyline. The river cut faces away from the player.
    if (s > 3458) {
      const near = sin(0.007 * x + 0.72) * 40 + 3670,
        far = 4015 + sin(0.005 * x - 0.6) * 72
      const west = smooth(3458, near, s) * smooth(near + 259, near, s) * smooth(295, -217, x)
      const east = smooth(3690, far, s) * smooth(far + 427, far, s) * smooth(-530, 290, x)
      y +=
        smooth(3458, 4160, s) *
          ((s - 3458) * 0.149 + 41 * noise(x * 0.006, s * 0.003) + 17 * noise(x * 0.015, s * 0.016)) +
        west * (118 + 32 * noise(x * 0.008, s * 0.002)) +
        east * (142 + 49 * noise(x * 0.007, s * 0.001))
    }
    if (d > 117) {
      const ridge = noise(x * 0.00187 + 13, s * 0.00185)
      y +=
        smooth(117, 460, d) *
        (d * (0.21 + 0.24 * ridge) + noise(x * 0.007, s * 0.007) * 59 + noise(x * 0.028, s * 0.022) * 9)
    }
    return y
  }
  private seedValley() {
    const rng = random(this.route.seed)
    // Each support is sited away from the skiing lines. The cable crosses
    // the piste in the long spans between them.
    for (const s of [
      -285, -146, 102, 194, 385, 545, 621, 785, 944, 1140, 1310, 1506, 1725, 1850, 2102, 2170, 2315, 2416,
      2610, 2675, 2865, 3069, 3185, 3270,
    ]) {
      const x = cableX(s)
      this.towers.push(s)
      this.place('tower', x, s, 1, 0, 0.76)
    }
    for (let s = peak + 22; s < -35; s += 19) {
      const width = 9 + 11 * smooth(-28, -127, s)
      for (const side of [-1, 1]) this.place('pole', this.line(s) + side * width, s, 1, side, 0)
    }
    for (let i = -3; i <= 3; i++) this.place('pier', 7.4 + i * 0.59, peak + 12.7, 1, 0, 0.3)
    this.place('pier', -11.6, peak + 8, 1, 0, 0.16)
    // Keep skiers out of the walls on the two sides of the lodge passage.
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i < 4; i++) this.place('pier', 8.1 + i * 4, -16 + row * 4, 1, 0, 2.53)
      for (let i = 0; i < 5; i++) this.place('pier', -10.3 - i * 5, -1 + row * 4.9, 1, 0, 3.15)
    }
    // Model the narrow timber sign above the start with overlapping
    // contacts. A single large sphere would block the adjacent ski line.
    const { x: boardX, s: boardS, width } = lodgeBoard
    const span = width / 7
    for (let i = -3; i <= 3; i++) this.place('pier', boardX + i * span, boardS, 1, 0, span / 2)
    // The outside walls and stair mouths are solid. Keep the open slope clear.
    for (const side of [-1, 1])
      for (let j = -2; j <= 2; j++) {
        this.place('pier', cableX(mid.s) + side * 7.35, mid.s + j * 3.1, 1, 0, 1.9)
        this.place('pier', cableX(mid.s) + j * 3.1, mid.s + side * 5.84, 1, 0, 2.24)
      }
    for (const s of gallery)
      for (const k of [-1, 1]) this.place('pier', this.line(s) + this.branch(s) + k * 13.4, s, 1, 0, 0.68)
    for (const { x, s, scale, angle } of huts) this.place('hut', x, s, scale, angle, 5.3 * scale)
    this.place('pier', -54.8, 945, 1, 0, 2.55)
    for (const side of [-1, 1]) this.place('pier', side * 55, bridge, 1, 0, 7)
    for (let s = 544; s < 618; s += 9) this.place('pier', -74 + sin(s * 0.16) * 3, s, 1, 0, 6.75)
    for (const [i, s] of guns.entries()) {
      const side = i % 2 ? 1 : -1
      this.place('pier', this.line(s) + side * (this.width(s) * 0.88 + 1.5), s, 1, side, 0.69)
    }
    for (let s = 55; s < 3200; s += s < 1060 ? 21 : 32) {
      for (const sign of [-1, 1]) {
        const x = this.line(s) + sign * (this.width(s) * 0.9)
        if (this.branch(s) > 0 && sign > 0) {
          this.place('pole', this.line(s) + this.branch(s) + 12, s, 1, 2, 0)
          continue
        }
        this.place('pole', x, s, 1, sign, 0)
      }
    }
    // Stagger the closest boughs so the view opens towards the valley.
    for (const [x, s, h] of [
      [-8, 14, 6.8],
      [-12, 21, 10],
      [-17, 25, 7.4],
      [7.1, 19, 4.3],
      [19, 23, 8.7],
      [20, 30, 6],
    ]) {
      this.place('fir', x, s, h, rng() * 6, 0.21 + h * 0.022)
    }
    // Windbreaks, courtyard trees and bands of firs growing outside town.
    // The first sixty metres of the runout are deliberately unobstructed.
    const gardens = random(672)
    for (const [x, s, h] of [
      [-32, 3373, 9.1],
      [-34, 3375, 7.4],
      [-31.2, 3370, 4.5],
      [38, 3372, 11.6],
      [39, 3369, 6.6],
      [-11.7, 3384, 6.2],
      [9, 3388, 8.3],
      [15.4, 3386, 5.1],
      [-2, 3405, 8.2],
      [-43, 3365, 12.8],
      [48, 3361, 10],
    ]) {
      this.place('fir', x, s, h, gardens() * 6, 0)
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 75; i++) {
        const x = side * (62 + gardens() * 88)
        const s = 3344 + gardens() * 46 + 12 * sin(x * 0.088)
        this.place('fir', x, s, 5 + gardens() * 15, gardens() * 6, 0)
      }
      for (let i = 0; i < 195; i++) {
        const x = side * (83 + gardens() * 67),
          s = 3210 + gardens() * 137
        if (gardens() > 0.27 + 0.16 * sin(s * 0.12) + 0.22 * sin(0.15 * x))
          this.place('fir', x, s, 6 + gardens() * 12, gardens() * 6, 0)
      }
    }
    for (let row = -690; row < 3970; row += 5.45) {
      const forest = smooth(810, 1320, row) * smooth(2750, 2349, row)
      for (let col = -395; col < 395; col += 5.45) {
        const s = row + rng() * 5.36,
          x = col + rng() * 5.36
        // Keep the existing forest's random sequence south of Roundhouse.
        const cx = s < 0 ? 0 : this.line(s),
          d = abs(x - cx),
          g = abs(x - cx - this.branch(s))
        if (s > -42 && s < 56 && abs(x) < 53) continue
        if (s > 3200 && s < 3460 && abs(x) < mix(61, 150, smooth(3200, 3280, s))) continue
        if (s > 3070 && x < -24 && x > -55 && s < 3280) continue
        if (abs(x - cableX(s)) < 5.9 || (s > 1650 && s < 2230 && g < 13.5)) continue
        if (s > 1840 && s < 1896 && g < 19.5) continue
        if (d < this.width(s) + 1.4 && s < 3455) continue
        if (Math.abs(s - 1680) < 9 && Math.abs(d - 15) < 7) continue
        if (s > 1760 && s < 1806 && d < 25) continue
        if (aspens.some((a) => abs(a - s) < 45) && d < 45 && rng() < 0.78) continue
        if (
          (s > 189 && s < 330 && abs(x) < 88) ||
          (s > 528 && s < 624 && x < -53 && x > -109) ||
          (abs(s - 951) < 34 && x < -45 && x > -83) ||
          (abs(s - lake.s) < 51 && x < -66 && x > -137) ||
          (abs(s - 2548) < 32 && x > 62 && x < 91)
        )
          continue
        const high = smooth(1100, 680, s) * smooth(55, 164, s)
        const patch = noise(0.017 * x + 6, 0.021 * s) * 0.57 + noise(0.008 * x, 0.008 * s - 2) * 0.58
        const meadow = Math.max(
          smooth(165, 33, abs(s - 2438)),
          smooth(97, 50, abs(s - 2800)),
          smooth(137, 43, abs(s - 1150)),
        )
        const tree = clamp(
          (0.54 + forest * 0.33 + patch * 0.85 + 0.12 * sin(0.012 * s) - 0.44 * high - 0.54 * meadow) *
            smooth(392, 203, d),
          0.009,
          0.97,
        )
        const terminal =
          (s > mid.s - 38 && s < mid.s + 49 && x > -2 && x < 44) ||
          (s < 0 && (abs(x - this.line(s)) < 34 || (s < -150 && abs(x) < 50 + 85 * smooth(-150, -315, s))))
        if (rng() > tree) {
          if (d > 34 && d < 146 && rng() < 0.028 + 0.028 * high && s < 3090) {
            const size = 0.55 + (3.15 + 3.04 * high) * rng() ** 2
            const spin = rng() * 6
            if (!terminal) this.place('rock', x, s, size, spin, size * 0.88)
          }
          continue
        }
        const grove = smooth(-0.61, 0.65, noise(x * 0.014, s * 0.016))
        const mature = rng() > 0.19 - forest * 0.064
        // Young trees below the terminal leave sightlines to the fork from both cars.
        const newGrowth =
          s > mid.s && s < 1820 && x > -25 && x < 38
            ? smooth(mid.s, 1700, s) * smooth(1820, 1765, s) * smooth(-25, -5, x) * smooth(38, 19, x)
            : 0
        const size =
          (mature ? 5 + 6.9 * grove + rng() * 9.6 : 1.64 + rng() * 3.3) *
          (1 + forest * 0.36 - 0.48 * high) *
          (0.91 + 0.12 * sin(s * 0.035)) *
          (1 - 0.53 * newGrowth)
        // Leave the approaches to the two huts open. Consume the same
        // seed for each candidate so this clearing stays local.
        const spin = rng() * 6
        if (terminal) continue
        if (s > 2484 && s < 2545 && x > 28 + (s - 2484) * 0.32 && x < 77) continue
        if (s > 895 && s < 956 && x < -10 - (s - 895) * 0.38 && x > -62) continue
        this.place('fir', x, s, size, spin, 0.22 + 0.023 * size)
      }
    }
  }
}
