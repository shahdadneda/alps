import * as T from 'three'
import { Shape, type Point, type Tint } from './shape'
import { red, sign } from './signs'
import { random } from './maths'
import type { Light } from './light'
import { cableX, lodgeLift, lodgeBoard, peakLift, peak, type Whistler } from './whistler'

export const snow = 0xf1f6f8,
  timber = 0x54382d,
  wood = 0xa76c44,
  cedar = 0x87513b,
  steel = 0x243747,
  pane = 0x497287
export const glow: Point = [2.29, 1.43, 0.68]
export function roof(
  a: Shape,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  rise: number,
  colour: Tint = timber,
) {
  const angle = Math.atan2(rise, w / 2)
  for (const k of [-1, 1]) {
    const X = x + k * w * 0.25,
      h = y + rise / 2
    a.box([X, h, z], [Math.hypot(w * 0.5, rise) + 0.19, 0.32, d], colour, 0, 0, -k * angle)
    a.box([X, h + 0.295, z], [Math.hypot(w * 0.5, rise) + 0.18, 0.34, d + 0.06], snow, 0, 0, -k * angle)
    a.tri(
      [x - k * w * 0.48, y - 0.25, z + k * (d / 2 - 0.75)],
      [x + k * w * 0.48, y - 0.25, z + k * (d / 2 - 0.75)],
      [x, y + rise - 0.01, z + k * (d / 2 - 0.75)],
      wood,
    )
  }
}
// Drifted edges sweep over the eaves in one continuous curl. Use the
// same timber and snow profile on the hill and on the little map shelter.
export function chaletRoof(
  a: Shape,
  y: number,
  z: number,
  width: number,
  depth: number,
  rise: number,
  fascia: Tint = timber,
) {
  const half = width * 0.5,
    front = z + depth * 0.5,
    back = z - depth * 0.5
  const scale = Math.min(1, width / 5)
  const fromRidge = (x: number) => y + rise * (1 - Math.abs(x) / half)
  const slope = Math.atan2(rise, half)
  const rng = random(Math.round(157 * width))
  for (const side of [-1, 1]) {
    const mid: Point = [side * half * 0.5, y + rise * 0.5, z]
    const len = Math.hypot(half, rise)
    a.box(mid, [len + 0.12 * scale, 0.245 * scale, depth], fascia, 0, 0, -side * slope)
    a.box(
      [mid[0], mid[1] + 0.31 * scale, z],
      [len + 0.15 * scale, 0.414 * scale, depth + 0.06],
      snow,
      0,
      0,
      -side * slope,
    )
    for (const edge of [back, front]) {
      const sign = edge === front ? 1 : -1
      a.box(
        [mid[0], mid[1] - 0.1 * scale, edge],
        [len + 0.11 * scale, 0.22 * scale, 0.14 * scale],
        wood,
        0,
        0,
        -side * slope,
      )
      a.box(
        [mid[0], mid[1] + 0.017 * scale, edge + 0.041 * sign * scale],
        [len + 0.115 * scale, 0.061 * scale, 0.106 * scale],
        timber,
        0,
        0,
        -side * slope,
      )
      const steps = Math.ceil(half / 0.31)
      let rim: Point[] = []
      for (let j = 0; j <= steps; j++) {
        const x = (side * half * j) / steps,
          h = fromRidge(x)
        const fluff = 0.95 + 0.15 * Math.sin(x * 2) + 0.055 * Math.cos(x * 6.2) + 0.095 * rng()
        const radius = scale * fluff
        const ring: Point[] = []
        for (let k = 0; k < 9; k++) {
          const t = (k * Math.PI * 2) / 9
          ring.push([
            x,
            h + 0.305 * scale + Math.cos(t) * 0.298 * radius,
            edge - Math.sin(t) * 0.242 * radius * side,
          ])
        }
        if (j) a.band(rim, ring, snow)
        if (j === steps)
          a.ball([x, h + 0.285 * scale, edge], [0.19 * scale, 0.27 * scale, 0.233 * scale], snow, 8, 4)
        rim = ring
        if (j > steps * 0.6 && rng() > 0.48 && width > 5) {
          const d = edge + sign * 0.138
          a.tube(
            [x, h + 0.113, d],
            [x - 0.008, h - 0.18 - 0.44 * rng(), d + 0.012],
            0.045,
            0.003,
            0xc3dfed,
            5,
          )
        }
      }
    }
    const x = half * side
    a.tube(
      [x, y + 0.305 * scale, back],
      [x, y + 0.305 * scale, front],
      0.253 * scale,
      0.265 * scale,
      snow,
      12,
    )
    for (let j = 1; j <= 4; j++) {
      const dx = x * j * 0.213
      a.tube(
        [dx, fromRidge(dx) - 0.215 * scale, back],
        [dx, fromRidge(dx) - 0.215 * scale, front + 0.065 * scale],
        0.134 * scale,
        0.141 * scale,
        fascia,
        7,
      )
    }
    a.tri(
      [-half * side * 0.89, y - 0.16 * scale, z + side * depth * 0.418],
      [half * side * 0.89, y - 0.16 * scale, z + side * depth * 0.418],
      [0, y + rise - 0.01, z + side * depth * 0.418],
      wood,
    )
  }
  a.tube(
    [0, y + rise + 0.305 * scale, back],
    [0, y + rise + 0.305 * scale, front],
    0.253 * scale,
    0.274 * scale,
    snow,
    10,
  )
}

export function lantern(a: Shape, x: number, y: number, z: number, size = 1) {
  const at = (h: number): Point => [x, y + h * size, z]
  a.tube(at(0.1), at(0.43), 0.021 * size, 0.021 * size, steel, 6)
  a.tube(at(-0.185), at(-0.125), 0.118 * size, 0.153 * size, steel, 8)
  a.tube(at(-0.129), at(0.119), 0.123 * size, 0.139 * size, glow, 8)
  a.ball(at(0), [0.125 * size, 0.131 * size, 0.125 * size], glow, 8, 4)
  a.tube(at(0.109), at(0.223), 0.194 * size, 0.052 * size, steel, 8)
  for (const k of [-1, 1])
    a.box([x + k * 0.128 * size, y, z], [0.023 * size, 0.26 * size, 0.073 * size], steel)
}

export function lights(a: Shape, from: Point, to: Point, sag: number, n: number) {
  let prev = from
  for (let j = 1; j <= n; j++) {
    const t = j / n
    const p: Point = from.map((val, i) => val + (to[i] - val) * t) as Point
    p[1] -= 4 * sag * t * (1 - t)
    a.tube(prev, p, 0.018, 0.018, steel, 4)
    a.tube(p, [p[0], p[1] - 0.091, p[2]], 0.032, 0.03, steel, 5)
    a.ball([p[0], p[1] - 0.147, p[2]], [0.063, 0.082, 0.063], [3.4, 1.98, 0.89], 6, 3)
    prev = p
  }
}
// Timber trusses, inset shop windows and the snow lip of a cantilevered roof.
function windowBay(a: Shape, x: number, y: number, z: number, w: number, h: number, warm: boolean) {
  a.box([x, y, z], [w + 0.22, h + 0.18, 0.2], timber)
  a.box([x, y, z + 0.115], [w, h, 0.064], warm ? glow : pane)
  a.box([x, y, z + 0.16], [0.085, h, 0.07], steel)
  a.box([x, y + 0.235 * h, z + 0.16], [w, 0.064, 0.07], steel)
  a.box([x, y - h * 0.5, z + 0.12], [w + 0.37, 0.126, 0.36], snow)
}
export function lodge(
  l: Light,
  name: string,
  n: number,
  floors: number,
  wash: number,
  trim: number,
  seed: number,
) {
  const root = new T.Group()
  const a = new Shape(),
    w = n * 3.15,
    height = floors * 2.85 + 3.92,
    d = 10
  const rng = random(seed)
  a.box([0, height / 2 - 1.05, -d / 2], [w, height + 2, d], wash)
  a.box([0, 1.65, -d / 2], [w + 0.16, 4, d + 0.15], cedar)
  for (let i = 0; i <= n; i++) {
    const x = -w / 2 + i * 3.15
    a.box([x, height / 2, 0.12], [0.25, height, 0.32], trim)
    a.box([x, 1.92, 1.58], [0.32, 4.12, 0.38], wood)
    a.box([x, 0.56, 1.58], [0.58, 1.24, 0.66], 0x6a6c73)
    a.box([x, 1.18, 1.58], [0.64, 0.14, 0.73], snow)
    if (i === n) continue
    const X = x + 1.575
    for (const k of [-1, 1]) {
      a.tube([X + k * 1.53, 2.6, 1.58], [X + k * 0.39, 3.84, 1.58], 0.14, 0.14, timber, 5)
    }
    windowBay(a, X, 1.52, 0.14, 2.62, 2.51, i % 4 !== 0)
    a.box([X, 0.6, 0.36], [2.75, 0.7, 0.27], trim)
    if (name && i !== Math.floor(n / 2)) {
      // Recessed display ledge and a pendant picked out against the glass.
      a.box([X, 0.977, 0.377], [2.64, 0.067, 0.297], wood)
      const lampX = X + (i % 2 ? 0.56 : -0.58)
      a.tube([lampX, 2.112, 0.371], [lampX, 2.716, 0.371], 0.016, 0.016, steel, 5)
      a.tube([lampX, 1.891, 0.371], [lampX, 2.151, 0.371], 0.24, 0.072, timber, 9)
      a.ball([lampX, 1.898, 0.373], [0.156, 0.069, 0.083], glow, 8, 3)
      if (name === 'BAKERY') {
        for (let j = 0; j < 5; j++) {
          const dx = X + (j - 2) * 0.456
          a.ball([dx, 1.093, 0.38], [0.232, 0.128, 0.11], j % 2 ? wood : cedar, 8, 4)
          if (!(j % 2)) a.ball([dx, 1.216, 0.385], [0.147, 0.089, 0.078], 0xefb666, 7, 3)
        }
      } else {
        for (const side of [-1, 1]) {
          const u = X + 0.749 * side
          a.tube([u, 1.013, 0.373], [u, 1.211, 0.373], 0.11, 0.159, 0x7d3726, 8)
          for (let j = 0; j < 3; j++) {
            const h = 1.212 + 0.144 * j
            a.tube([u, h, 0.392], [u, h + 0.306, 0.392], 0.233 - 0.049 * j, 0.017, 0x21433f, 7)
          }
        }
      }
    }
    if (i === Math.floor(n / 2))
      a.box([X, 1.18, 0.44], [1.31, 2.5, 0.17], steel).box([X, 1.47, 0.53], [0.98, 1.59, 0.065], pane)
    for (let j = 0; j < floors; j++) {
      const y = j * 2.85 + 5.43
      windowBay(a, X, y, 0.098, 1.69, 1.8, rng() > 0.49)
      if (j === 0 || i % 3 !== 0) {
        a.box([X, y - 1.19, 0.62], [3.19, 0.17, 1.46], trim)
        for (let k = 0; k < 8; k++) a.box([x + 0.17 + k * 0.39, y - 0.69, 1.27], [0.12, 0.95, 0.12], timber)
        a.box([X, y - 0.19, 1.27], [3.21, 0.16, 0.25], trim)
        a.box([X, y - 0.06, 1.27], [3.2, 0.13, 0.26], snow)
      }
    }
  }
  for (const k of [-1, 1]) {
    for (let j = 0; j < floors + 1; j++)
      for (let i = 0; i < 3; i++) {
        const y = j * 2.93 + 2.03,
          z = -1.91 - i * 3.12
        a.box([k * (w / 2 + 0.113), y, z], [0.16, 2, 1.86], trim)
        a.box([k * (w / 2 + 0.207), y, z], [0.044, 1.78, 1.6], rng() > 0.53 ? glow : pane)
        a.box([k * (w / 2 + 0.248), y, z], [0.063, 1.78, 0.07], trim)
      }
  }
  a.box([0, 3.81, 0.96], [w + 0.74, 0.37, 2.92], trim, 0.17)
  a.box([0, 4.06, 0.96], [w + 0.82, 0.26, 3.01], snow, 0.17)
  a.box([0, 3.34, 2.3], [w + 0.49, 0.79, 0.33], trim)
  // Snow-catching half timber, under-eave shadows, a pair of dormers
  // and a clock on the bakery gable give the Stroll a readable silhouette.
  const ridge = w * 0.205
  a.box([0, height - 0.11, 1.97], [w + 0.41, 0.38, 0.28], trim)
  a.box([0, height + ridge * 0.45, 2.36], [0.32, ridge + 0.06, 0.41], trim)
  for (const side of [-1, 1]) {
    a.tube([0, height + ridge - 0.19, 2.33], [side * w * 0.48, height, 2.33], 0.18, 0.18, trim, 5)
    a.tube(
      [side * w * 0.21, height + ridge * 0.53, 2.34],
      [side * w * 0.075, height, 2.34],
      0.129,
      0.129,
      trim,
      5,
    )
    if (n > 5) {
      const px = side * w * 0.29
      a.box([px, height + 0.43, -2], [3.03, 3.01, 6.54], wash)
      windowBay(a, px, height + 0.87, 1.36, 1.7, 1.48, side > 0)
      roof(a, px, height + 1.93, -1.91, 3.81, 7.77, 1.4, trim)
    }
  }
  if (name === 'BAKERY') {
    for (const [z, r, c] of [
      [2.6, 1.27, trim],
      [2.79, 1.13, 0xfadd9e],
      [2.89, 1.04, 0xfff5de],
    ] as const)
      a.tube([0, height + 0.84, z - 0.19], [0, height + 0.84, z], r, r, c, 32)
    for (let k = 0; k < 12; k++) {
      const angle = (k * Math.PI) / 6
      a.box(
        [0.898 * Math.sin(angle), height + 0.84 + 0.898 * Math.cos(angle), 2.92],
        [0.046, 0.128, 0.046],
        steel,
        0,
        0,
        -angle,
      )
    }
    a.tube([0, height + 0.84, 2.95], [0.55, height + 1.11, 2.95], 0.062, 0.044, steel)
    a.tube([0, height + 0.84, 2.95], [-0.57, height + 1.38, 2.95], 0.052, 0.033, steel)
  }
  a.box([0, height - 0.28, 0.19], [w, 0.35, 0.54], timber)
  if (floors === 1 || name === 'CEDAR  CAFÉ') {
    chaletRoof(a, height, -4, w + 2, 14.2, w * 0.205, trim)
    // Wrap the cedar wall around the corner visible from the ski track.
    for (const side of [-1, 1]) {
      for (let j = 0; j < 15; j++)
        a.box(
          [side * (w * 0.5 + 0.012), 0.214 + j * 0.234, -5],
          [0.097, 0.222, 9.96],
          j % 3 === 0 ? 0x965237 : 0x8a5336,
        )
      for (let j = 0; j < 4; j++) {
        const z = -0.34 - j * 3.1
        a.box([side * (w * 0.5 + 0.096), height * 0.5, z], [0.266, height, 0.263], trim)
        if (j < 3) {
          a.tube(
            [side * (w * 0.5 + 0.115), 3.101, z],
            [side * (w * 0.5 + 0.115), 3.946, z - 0.775],
            0.126,
            0.111,
            wood,
            6,
          )
          a.box([side * (w * 0.5 + 0.128), 3.918, z - 1.55], [0.31, 0.28, 3.136], trim)
          a.box([side * (w * 0.5 + 0.223), 4.061, z - 1.55], [0.493, 0.122, 3.126], snow)
        }
      }
    }
    for (let j = 0; j <= n; j += 2) lantern(a, -w / 2 + 3.15 * j, 2.391, 1.882, 0.96)
  } else roof(a, 0, height, -4, w + 2, 14.2, w * 0.205, trim)
  for (let k = -1; k <= 1; k += 2) {
    a.box([k * w * 0.31, height + 1.23, -1.7], [1.02, 5.67, 1.29], 0x716b66)
    a.box([k * w * 0.31, height + 4.13, -1.7], [1.49, 0.31, 1.82], snow)
  }
  if (name) {
    sign(root, name, 0, 3.36, 2.478, Math.min(name.length * 0.65, w * 0.92), 0.74, '')
    lights(a, [-w / 2, 2.98, 2.52], [w / 2, 2.98, 2.52], 0.49, n * 7)
  }
  root.add(a.mesh(l.prop))
  return root
}
export function terminal(light: Light, upper: boolean, name = 'ROUNDHOUSE') {
  const group = new T.Group(),
    a = new Shape()
  // Two open tracks share a loading canopy. Faces look out along the cable.
  for (const k of [-1, 1]) {
    a.box([k * 6.72, 3.16, -3.6], [2.8, 7.5, 14.1], cedar)
    a.box([k * 6.72, 0.55, -3.5], [3.08, 1.32, 14.69], 0x6a727b)
    for (let i = 0; i < 4; i++) a.box([k * 6.72, 4.0 + i * 0.63, 3.55], [2.16, 0.49, 0.18], pane)
    a.box([k * 5.05, 3.74, 3.47], [0.38, 7.6, 0.82], wood)
    a.box([k * 2.45, 5.36, -4], [0.66, 0.73, 15.7], steel)
    a.box([k * 4.23, 0.15, -3], [1.21, 0.29, 13], steel)
    for (let i = 0; i <= 9; i++)
      a.tube(
        [k * 2.45 - 0.53, 5.05, 3 - i * 1.43],
        [k * 2.45 + 0.53, 5.05, 3 - i * 1.43],
        0.33,
        0.33,
        steel,
      )
    a.box([k * 6.68, 2.45, 3.52], [1.79, 0.31, 0.25], glow)
    for (let j = 0; j < 4; j++) {
      a.box([k * 8.12, 3.7, -8 + j * 3], [0.19, 3.87, 2.5], pane)
      a.box([k * 8.28, 3.7, -8 + j * 3], [0.22, 0.14, 2.46], steel)
    }
  }
  for (const k of [-1, 1]) {
    const X = k * 6.66
    for (let j = 0; j < 7; j++) a.box([X, 1.03 + j * 0.276, 3.65], [2.55, 0.073, 0.09], 0x64463c)
    a.box([X, 1.64, 3.75], [1.28, 1.25, 0.131], timber)
    a.box([X, 1.64, 3.83], [1.06, 1.17, 0.05], pane)
    a.box([X, 1.01, 3.9], [1.56, 0.111, 0.51], snow)
    a.box([k * 4.84, 2.78, 3.78], [0.158, 5.63, 0.384], 0xb63420)
    a.box([k * 4.84, 0.71, 3.78], [0.46, 1.48, 0.55], 0xf2b23c)
    a.box([k * 8.51, 5.95, -3.6], [0.31, 1.82, 14.8], 0xa63524)
    sign(group, 'GONDOLA', k * 8.72, 5.96, -3.38, 11.81, 1.66, '', '#fff9df', k * Math.PI * 0.5)
  }
  lights(a, [-5, 5.6, 4.07], [5, 5.6, 4.07], 0.305, 20)
  a.box([0, 6.83, -3.86], [16.51, 2.68, 15], steel)
  if (upper && name === 'ROUNDHOUSE') {
    // The peak line enters from the back of the lodge station.
    a.box([0, 6.49, -11.49], [16.89, 1.55, 0.42], 0xb43820)
    sign(group, 'ROUNDHOUSE', 0, 6.49, -11.71, 15.95, 1.42, red, '#fff8e9', Math.PI)
    lights(a, [-5, 5.58, -11.61], [5, 5.58, -11.61], 0.305, 20)
    for (const side of [-1, 1]) {
      a.box([side * 5.05, 2.69, -10.64], [0.37, 5.73, 0.45], timber)
      a.box([side * 6.68, 3.46, -10.72], [2.27, 2.97, 0.17], glow)
      a.box([side * 6.68, 3.46, -10.87], [0.17, 3.1, 0.14], steel)
      a.box([side * 6.68, 3.45, -10.87], [2.28, 0.13, 0.14], steel)
      a.box([side * 6.68, 1.97, -10.86], [2.35, 0.16, 0.39], snow)
    }
  } else a.box([0, 3, -10.48], [16.74, 6, 0.45], timber)
  for (let j = 0; j < 12; j++) a.box([-7.49 + j * 1.365, 7.64, 3.67], [1.24, 1.05, 0.15], pane)
  a.box([0, 6.43, 3.81], [16.86, 1.46, 0.4], 0xaf291e)
  chaletRoof(a, 8.04, -3.34, 19.6, 17.44, 3.64)
  // Amber loading windows, timber end grain and a metal sill facing the queue.
  for (const side of [-1, 1]) {
    const face = side * 8.37
    for (let j = 0; j < 4; j++) {
      const z = -8 + j * 3
      a.box([face, 3.63, z], [0.072, 3.414, 2.21], j === 0 ? pane : glow)
      a.box([side * 8.442, 3.61, z], [0.084, 3.58, 0.112], steel)
      a.box([side * 8.442, 3.95, z], [0.084, 0.092, 2.313], steel)
      a.box([side * 8.452, 1.83, z], [0.39, 0.187, 2.641], wood)
      a.box([side * 8.524, 1.936, z], [0.338, 0.085, 2.622], snow)
      a.box([side * 8.214, 3.67, z + 1.49], [0.425, 6.889, 0.294], timber)
    }
    for (let j = 0; j < 6; j++) a.box([side * 8.146, 1.28 + j * 0.106, -3.55], [0.162, 0.087, 14.173], wood)
    for (const z of [-6.5, -0.5, 2.5]) lantern(a, side * 8.651, 4.55, z, 1.11)
    lantern(a, side * 6.687, 2.839, 3.953, 1.21)
    a.box([side * 6.69, 3.241, 3.918], [2.986, 0.197, 0.791], timber)
    a.box([side * 6.69, 3.361, 3.918], [3.076, 0.131, 0.797], snow)
  }
  for (const k of [-1, 1]) a.tube([k * 9.2, 8.02, 4.65], [0, 11.51, 4.65], 0.22, 0.22, timber)
  a.box([0, 8.23, 4.65], [18.51, 0.26, 0.3], timber)
  a.box([0, 9.59, 4.65], [0.28, 2.81, 0.34], timber)
  for (const k of [-1, 1]) a.tube([0, 8.29, 4.62], [k * 4.6, 9.82, 4.62], 0.13, 0.13, timber)
  sign(group, upper ? 'WHISTLER  •  ' + name : 'WHISTLER VILLAGE GONDOLA', 0, 6.45, 4.024, 15.8, 1.37, red)
  group.add(a.mesh(light.prop))
  return group
}

// A small beacon and bright cross-country trail boards distinguish the
// windward end of the lift from the lodge further down the ridge.
export function summitRidge(l: Light, m: Whistler) {
  const g = new T.Group(),
    a = new Shape()
  const station = terminal(l, true, 'SUMMIT')
  station.position.set(cableX(peakLift), m.height(0, peak), -peakLift)
  station.rotation.y = Math.PI
  const x = 7.4,
    s = peak + 12.7,
    y = m.height(x, s)
  for (const side of [-1, 1]) a.box([x + side * 1.45, y + 1.41, -s], [0.21, 3.54, 0.25], timber)
  a.box([x, y + 2.13, -s], [4.15, 1.52, 0.24], steel)
  a.box([x, y + 2.98, -s], [4.22, 0.2, 0.38], snow)
  sign(g, 'SUMMIT', x, y + 2.4, -s + 0.128, 3.76, 0.78, '')
  sign(g, '2,000 m', x, y + 1.76, -s + 0.129, 2.67, 0.55, '')
  // A windsock on the exposed shoulder above a snow fence.
  const X = -11.6,
    S = peak + 8,
    Y = m.height(X, S)
  a.tube([X, Y - 0.3, -S], [X, Y + 6.75, -S], 0.09, 0.065, steel)
  a.ball([X, Y + 6.8, -S], [0.115, 0.115, 0.115], glow)
  for (let i = 0; i < 5; i++) {
    const at = (n: number): Point => [X - n * 0.65, Y + 6.21 - n * n * 0.034, -S + 0.22 * n]
    a.tube(at(i), at(i + 1), 0.42 - i * 0.049, 0.42 - (i + 1) * 0.049, i % 2 ? snow : 0xe33c1d, 14)
  }
  for (const side of [-1, 1]) {
    const at = (j: number, h: number): Point => {
      const s = peak + 11 + 2.7 * j,
        x = side * (14 + 0.42 * j)
      return [x, m.height(x, s) + h, -s]
    }
    for (let j = 0; j < 12; j++) {
      a.tube(at(j, -0.28), at(j, 1.36), 0.088, 0.08, timber, 7)
      if (j < 11) {
        for (const h of [0.49, 1, 1.067])
          a.tube(at(j, h), at(j + 1, h), 0.071, 0.071, h > 1 ? snow : cedar, 6)
      }
    }
  }
  g.add(station, a.mesh(l.prop))
  return g
}

export function roundhouse(l: Light, m: Whistler) {
  const g = new T.Group()
  const lodgeTop = lodge(l, 'ROUNDHOUSE LODGE', 7, 1, 0x94503a, 0x463733, 77)
  lodgeTop.position.set(-19, -1, -8)
  lodgeTop.rotation.y = 0.38
  const station = terminal(l, true)
  station.position.set(cableX(lodgeLift), 0, -lodgeLift)
  station.rotation.y = Math.PI
  const a = new Shape()
  // Broad timber deck, stairs, railings and the cut stone abutment.
  a.box([-20, -2.38, -7], [26, 3.04, 18], 0x737677)
  a.box([-20, -0.91, -7], [26.3, 0.21, 18.2], snow)
  for (let i = 0; i < 13; i++) {
    const z = 1 - i * 1.38
    a.box([-7.26, -0.31, z], [0.124, 1.14, 0.16], timber)
  }
  a.box([-7.26, 0.28, -7.25], [0.18, 0.18, 17.27], timber)
  a.box([-7.26, 0.41, -7.25], [0.21, 0.11, 17.27], snow)
  for (let i = 0; i < 10; i++) a.box([-20, -3.73 + i * 0.25, -18 + i * 0.23], [11, 0.37, 0.5], cedar)
  sign(lodgeTop, 'ROUNDHOUSE LODGE', 11.32, 3.515, -4.96, 8.04, 0.89, '#20474a', '#fff9e8', Math.PI * 0.5)
  // Leave room on the uphill lane for the outside ski baskets.
  const { x, s, width } = lodgeBoard,
    y = m.height(x, s)
  for (const i of [-1, 1]) a.box([x + i * width * 0.337, y + 0.75, -s], [0.18, 2.39, 0.17], timber)
  a.box([x, y + 1.98, -s], [width - 0.14, 1.25, 0.21], steel)
  a.box([x, y + 2.66, -s], [width, 0.14, 0.34], snow)
  sign(g, 'VILLAGE  ↓', x, y + 1.98, -s - 0.116, width - 0.47, 0.716, '', '#fffbe9', Math.PI)
  sign(g, 'ROUNDHOUSE', x, y + 2.19, -s + 0.116, width - 0.42, 0.608, '')
  sign(g, '1,850 m', x, y + 1.65, -s + 0.118, 2, 0.424, '')
  g.add(lodgeTop, station, a.mesh(l.prop))
  return g
}
