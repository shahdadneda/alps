import * as T from 'three'
import { mobile } from './display'
import { type Point, Shape, shade } from './shape'
import {
  cableX,
  aspens,
  mid,
  bridge,
  gates,
  gallery,
  guns,
  huts,
  lake,
  lips,
  type Whistler,
} from './whistler'
import { mix, random } from './maths'
import { lights, chaletRoof, lantern, wood, cedar, timber, steel, pane, glow, snow } from './lodge'
import { sign, moss } from './signs'
import type { Light } from './light'
import { midstation } from './midstation'

const red = 0xe13c20,
  canary = 0xffb020,
  cable = 0x2c3d4a,
  blue = 0x116b9e
const { sin, cos, abs } = Math

// Fractured volcanic outcrops. Each stack leans away from the skiable face.
// Finer rim geometry gives the snow cap a soft lip above bare stone.
function bluff(a: Shape, x: number, y: number, z: number, r: number, h: number, seed: number) {
  const rng = random(seed),
    n = 14
  const sides = Array.from({ length: n }, (_, j) => {
    const angle = (j * 2 * Math.PI) / n + 0.21 * rng()
    return [cos(angle) * (0.75 + 0.44 * rng()), sin(angle) * (0.75 + 0.44 * rng()), rng() - 0.5]
  })
  const ring = (k: number, width: number): Point[] =>
    sides.map(([u, v, j]) => [
      x + r * (width * u + Math.sign(x) * 0.21 * k),
      y + h * k + r * (0.22 * j + 0.14 * v),
      z + r * width * v,
    ])
  const stone = [0x485266, 0x5b6879, 0x414b60, 0x727b87, 0x353f55][seed % 5]
  // A negative blue attribute tags exposed stone for the rock shader.
  let bottom = ring(-0.52, 1.16)
  for (const [k, w, b] of [
    [0.23, 1.075, 0.79],
    [0.38, 1, 0.91],
    [0.45, 0.98, 1.23],
    [0.63, 0.96, 0.77],
    [0.84, 0.93, 0.84],
    [0.95, 0.79, 1.2],
    [0.98, 0.825, 0],
    [1, 0.69, 0],
    [1.015, 0.49, 0],
  ]) {
    const top = ring(k, w)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const paint = shade(stone, b * (0.79 + 0.34 * rng()))
      paint[2] *= -1
      a.quad(bottom[i], top[i], top[j], bottom[j], b ? paint : snow)
    }
    bottom = top
  }
  a.cap(bottom, true, snow)
}

function crossing(a: Shape, m: Whistler) {
  const y = m.height(0, bridge)
  const deck = (x: number) => y + 9.25 + 0.0039 * x * x
  const suspension = (x: number) => y + 11.1 + 0.0081 * x * x
  const rng = random(8)
  for (const k of [-1, 1]) {
    for (let j = 0; j < 20; j++) {
      const x = (55 + rng() * 25) * k,
        z = -bridge + (rng() - 0.5) * 57
      bluff(a, x, Math.min(m.height(x, -z), y + 8), z, 4 + 9 * rng(), 8 + rng() * 19, j * 12 + 7)
    }
    const x = k * 52
    for (const side of [-1, 1]) {
      const z = -bridge + 1.6 * side
      a.box([x, deck(x) + 5.47, z], [0.51, 16.86, 0.48], red)
      a.box([x, deck(x) + 14, z], [0.65, 0.25, 0.6], snow)
      a.tube([x, suspension(x), z], [x + 18 * k, y + 20, z], 0.146, 0.146, cable)
      a.tube([x, suspension(x) - 1, z], [x + 15 * k, y + 19, z], 0.086, 0.086, steel)
    }
    a.box([x, deck(x) + 12, -bridge], [0.55, 0.87, 3.8], red)
    for (let j = 0; j < 2; j++)
      for (const dir of [-1, 1])
        a.tube(
          [x, deck(x) + 4 + j * 4, -bridge - 1.42 * dir],
          [x, deck(x) + 8 + j * 4, -bridge + 1.42 * dir],
          0.103,
          0.103,
          red,
        )
  }
  for (let i = -26; i < 26; i++) {
    const x = i * 2,
      X = x + 2,
      slope = Math.atan2(deck(X) - deck(x), 2),
      mid = deck(x + 1)
    a.box([x + 1, mid, -bridge], [2.35, 0.37, 2.85], steel, 0, 0, slope)
    a.box([x + 1, mid + 0.22, -bridge], [2.32, 0.12, 2.88], snow, 0, 0, slope)
    for (const k of [-1, 1]) {
      const z = -bridge + k * 1.33
      a.tube([x, deck(x) + 0.28, z], [x, suspension(x), z], 0.044, 0.044, steel, 5)
      a.tube([x, suspension(x), z], [X, suspension(X), z], 0.095, 0.095, cable, 6)
      for (const rail of [0.63, 1.05, 1.59])
        a.tube([x, deck(x) + rail, z], [X, deck(X) + rail, z], 0.038, 0.038, rail > 1 ? red : steel, 5)
      a.tube([x, deck(x) + 0.22, z], [X, deck(X) + 1.59, z], 0.027, 0.027, cable, 4)
    }
  }
}

function waterfall(a: Shape, m: Whistler) {
  const rng = random(31)
  for (let i = 0; i < 32; i++) {
    const s = 536 + 88 * rng(),
      x = -78 - rng() * 12
    const y = m.height(x, s)
    bluff(a, x, y, -s, 6 + 10 * rng(), 7 + 33 * rng(), 37 * i)
  }
  // Attach overlapping veils of hanging ice to the overhang. Broken
  // sections reveal rock behind them and a windblown skirt of snow below.
  for (let i = 0; i < 47; i++) {
    const s = 549 + i * 1.13,
      x = -67.5 + 3.2 * sin(s * 0.14)
    const y = m.height(x, s),
      height = 19 + 3.8 * sin(s * 0.19) + 3.3 * cos(s * 0.09) + rng() * 1.2
    const top = y + height,
      rim = top - 1.21,
      base = y - 2
    if (i === 14 || i === 36) continue
    a.profile(
      [x, 0, -s],
      [
        [y - 4, 5.3, 1.61, -4],
        [rim - 4, 4, 1.72, -2.2],
        [rim - 0.15, 6.1, 1.5, -2.09],
      ],
      0x424f62,
      7,
    )
    a.ball([x - 0.85, top - 1.21, -s], [5.48, 1.48, 2.16], snow, 8, 4)
    for (let j = 0; j < 5; j++) {
      const X = x + 2.3 + rng() * 1.8,
        Z = -s + rng() * 1.5
      const fall = i < 5 || i > 39 || j === 3 || i % 13 === 0 ? rng() * 0.52 + 0.13 : rng() * 0.4 + 0.62
      const low = mix(rim, base, fall)
      const ice = [0x82bccd, 0xb5e5ec, 0x5396aa, 0xa0d0da, 0xd4ebf4][j]
      const r = 0.23 + rng() * 0.52
      a.profile(
        [X, 0, Z],
        [
          [low, 0.028, 0.05, rng() * 0.46],
          [mix(low, rim, 0.53), r * 0.6, r * 0.7],
          [rim, r, r, -0.42],
          [top - 0.52, r * 0.51, r * 0.64, -1.07],
        ],
        ice,
        6,
      )
    }
    if (i % 2 === 0)
      a.ball([x + 3.23, y - 0.14, -s], [4.18 + rng() * 2.4, 3.1 + rng() * 2.22, 4.4], snow, 8, 4)
  }
}

function tarn(a: Shape, m: Whistler) {
  const { x, s, y } = lake,
    rng = random(956)
  const ring: Point[] = []
  for (let i = 0; i < 54; i++) {
    const u = (i * Math.PI) / 27
    ring.push([x + cos(u) * 27, y, -s + sin(u) * 18.5])
  }
  a.cap(ring, true, 0x7bb8c9)
  for (let i = 0; i < 49; i++) {
    const u = rng() * 6.28,
      r = rng() * 0.9
    const X = x + 22 * cos(u) * r,
      z = -s + 15 * sin(u) * r
    a.box(
      [X, y + 0.012 + i * 0.00025, z],
      [1.2 + rng() * 6, 0.014, 0.045 + rng() * 0.19],
      i % 3 === 0 ? 0xb3d6de : 0x91c5cd,
      0,
      0.18,
    )
  }
  for (let i = 0; i < 28; i++) {
    const angle = i * 0.224,
      X = x + 26 * cos(angle),
      z = -s + 17.48 * sin(angle)
    const Y = m.height(X, -z)
    a.ball(
      [X, Y + 0.14, z],
      [2.05 + rng() * 2.1, 0.63 + rng() * 0.72, 2.33 + rng()],
      i % 5 ? snow : 0x617385,
      7,
      3,
    )
  }
  for (let i = 0; i < 18; i++) {
    const X = x - rng() * 29 - 15,
      Z = -s + (rng() - 0.5) * 68
    bluff(a, X, m.height(X, -Z), Z, 5 + rng() * 5, 6 + rng() * 16, 315 + i)
  }
  // Snow-covered timber jetty and an orange life ring.
  for (let i = 0; i < 18; i++) {
    const X = x + 26 - i * 0.53
    a.box([X, y + 0.48, -s - 4], [0.504, 0.18, 3.7], wood)
    if (i % 6 === 0)
      for (const k of [-1, 1]) {
        a.tube([X, y - 0.82, -s - 4 + k * 1.69], [X, y + 1.51, -s - 4 + k * 1.69], 0.134, 0.12, timber)
        a.ball([X, y + 1.52, -s - 4 + k * 1.69], [0.16, 0.12, 0.16], snow, 6, 3)
      }
  }
  const pt = (i: number): Point => [
    x + 23.2,
    y + 1.2 + 0.5 * sin((i * Math.PI) / 8),
    -s - 2.34 + 0.5 * cos((i * Math.PI) / 8),
  ]
  for (let i = 0; i < 16; i++) a.tube(pt(i), pt(i + 1), 0.13, 0.13, i % 4 ? red : snow)
}

// Timber huts share a footprint and chimney placement with the mountain's
// collision and particle models. A deck and pennants distinguish the lower lodge.
function hut(root: T.Group, m: Whistler, l: Light, site: (typeof huts)[number]) {
  const { x, s, scale, angle, name } = site
  const group = new T.Group(),
    a = new Shape(),
    patrol = name === 'PATROL'
  group.position.set(x, m.height(x, s), -s)
  group.rotation.y = angle
  group.scale.setScalar(scale)
  // Stone footings, lapped siding and a deep porch. Keep the timber
  // separate from the snow line so the hut has a base on the hillside.
  const randomBoard = random(patrol ? 34 : 21)
  a.box([0, -1, 0], [9, 3.2, 6.6], 0x5a5653)
  a.box([0, 2.1, 0], [8.6, 3.9, 6.3], timber)
  for (let j = 0; j < 15; j++) {
    const h = 0.526 + j * 0.248,
      plank = shade(patrol ? 0xb4432c : 0x975839, 0.84 + 0.29 * randomBoard())
    a.box([0, h, 3.174], [8.68, 0.244, 0.114], plank, -0.092)
    for (const k of [-1, 1]) a.box([k * 4.324, h, 0], [0.128, 0.241, 6.43], plank, 0, 0, k * 0.089)
  }
  for (let j = 0; j < 11; j++) {
    const w = 9.08 - j * 0.814
    a.box([0, 3.75 + j * 0.224, 4.873], [w, 0.217, 0.113], shade(cedar, 0.82 + 0.35 * randomBoard()))
  }
  for (const k of [-1, 1]) {
    const x = k * 2.6
    a.box([k * 4.21, 2.05, 3.22], [0.29, 4.13, 0.34], timber)
    a.box([x, 2.07, 3.275], [2.27, 1.88, 0.153], timber)
    a.box([x, 2.07, 3.354], [2.085, 1.684, 0.064], 0xfce6bb)
    for (const side of [-1, 1]) {
      const dx = x + 0.489 * side
      a.box([dx, 2.07, 3.395], [0.91, 1.48, 0.057], glow)
      a.box([dx, 1.67, 3.429], [0.052, 0.682, 0.054], wood)
      a.box([dx, 2.32, 3.436], [0.938, 0.076, 0.056], timber)
      a.box([x + 1.258 * side, 2.07, 3.296], [0.312, 1.81, 0.121], patrol ? timber : 0x26564e)
      for (let j = 0; j < 7; j++)
        a.box(
          [x + 1.258 * side, 1.443 + j * 0.199, 3.373],
          [0.268, 0.097, 0.084],
          patrol ? cedar : 0x417065,
          0.36,
        )
    }
    a.box([x, 1.13, 3.437], [2.42, 0.148, 0.47], timber)
    a.ball([x, 1.23, 3.51], [1.134, 0.094, 0.178], snow, 12, 4)
    for (let j = -1; j <= 1; j++) {
      const z = j * 1.926
      a.box([k * 4.411, 2.09, z], [0.149, 1.743, 1.381], timber)
      a.box([k * 4.487, 2.09, z], [0.064, 1.465, 1.176], j === -1 ? pane : glow)
      a.box([k * 4.542, 2.09, z], [0.068, 1.52, 0.082], timber)
      a.box([k * 4.542, 2.286, z], [0.068, 0.079, 1.23], timber)
      a.box([k * 4.537, 1.254, z], [0.304, 0.156, 1.468], snow)
    }
    const post = k * 4.073
    a.tube([post, 0.28, 4.945], [post, 4.018, 4.945], 0.207, 0.171, wood, 10)
    for (const level of [0.74, 2.94, 3.57])
      a.tube([post, level, 4.945], [post, level + 0.112, 4.945], 0.22, 0.213, steel, 10)
    a.tube([post, 2.725, 4.945], [k * 3.026, 3.843, 4.945], 0.123, 0.134, timber, 5)
    a.tube([post, 3.84, 5.018], [0, 6.043, 5.018], 0.14, 0.14, timber, 5)
    a.tube([post, 3.821, 5.011], [k * 2.13, 4.87, 5.011], 0.101, 0.101, wood, 5)
    a.box([k * 3.099, 1.37, 5.86], [2.732, 0.127, 0.193], timber)
    a.ball([k * 3.099, 1.47, 5.86], [1.41, 0.099, 0.16], snow, 12, 4)
    for (let j = 0; j < 6; j++) {
      const dx = k * (1.819 + j * 0.501)
      a.tube([dx, 0.38, 5.86], [dx, 1.38, 5.86], 0.062, 0.062, wood, 6)
    }
    lantern(a, k * 3.436, 3.21, 5.196, 1.2)
  }
  a.box([0, 3.788, 5.01], [8.746, 0.283, 0.376], timber)
  a.box([0, 1.622, 3.294], [1.566, 2.475, 0.179], timber)
  a.box([0, 1.593, 3.402], [1.32, 2.306, 0.087], patrol ? 0x893028 : 0x20504d)
  a.box([0, 2.048, 3.454], [1.033, 1.178, 0.06], glow)
  for (const k of [-1, 1]) a.box([k * 0.17, 2.048, 3.501], [0.052, 1.209, 0.04], timber)
  a.box([0, 2.06, 3.507], [1.09, 0.064, 0.04], timber)
  a.ball([0.47, 1.276, 3.534], [0.066, 0.066, 0.081], 0xd39244, 8, 4)
  a.box([0, 0.13, 4.31], [9.14, 0.51, 3.6], wood)
  for (let j = 0; j < 4; j++) {
    a.box([0, 0.306 - j * 0.158, 6.31 + j * 0.318], [3.25, 0.177, 0.427], timber)
    a.box([0, 0.401 - j * 0.158, 6.321 + j * 0.318], [3.273, 0.042, 0.432], snow)
  }
  a.box([0, 0.421, 4.36], [9.27, 0.08, 3.57], snow)
  chaletRoof(a, 3.68, 0.71, 10.33, 9.86, 2.67, steel)
  a.box([-2, 4.96, -0.9], [0.864, 3.13, 0.947], 0x625d59)
  for (let j = 0; j < 6; j++)
    for (const side of [-1, 1]) {
      const stone = shade(0x938578, 0.82 + 0.27 * randomBoard())
      a.box([-2 + 0.22 * side, 5.399 + j * 0.211, -0.9], [0.426, 0.197, 0.977], stone)
    }
  a.box([-2, 6.597, -0.9], [1.1, 0.164, 1.139], snow)
  a.tube([-2, 6.653, -0.9], [-2, 7.058, -0.9], 0.239, 0.199, steel, 10)
  a.tube([-2, 7.033, -0.9], [-2, 7.13, -0.9], 0.36, 0.349, timber, 10)
  a.ball([-2, 7.141, -0.9], [0.358, 0.095, 0.355], snow, 10, 4)
  if (!patrol) {
    a.tube([0, 4.862, 4.9], [0, 4.862, 5.054], 0.717, 0.717, timber, 24)
    a.tube([0, 4.862, 5.049], [0, 4.862, 5.07], 0.578, 0.578, glow, 24)
    for (let j = 0; j < 4; j++)
      a.box([0, 4.862, 5.081], [0.055, 1.214, 0.059], timber, 0, 0, (j * Math.PI) / 4)
  }
  a.box([0, 3.29, 5.17], [patrol ? 3.74 : 5.41, 0.83, 0.15], timber)
  sign(group, name, 0, 3.28, 5.259, patrol ? 3.62 : 5.29, 0.71, patrol ? '#ad3323' : moss)
  if (patrol) {
    a.box([0, 4.85, 4.91], [1.59, 1.59, 0.067], 0xb92a1e)
    for (const k of [0, 1]) a.box([0, 4.85, 4.965], k ? [1.28, 0.38, 0.05] : [0.38, 1.28, 0.05], snow)
    // Wind sock and avalanche rescue sled.
    a.tube([4.14, -1, 4.8], [4.14, 8.66, 4.8], 0.077, 0.059, steel)
    for (let i = 0; i < 6; i++) {
      a.tube(
        [4.3 + i * 0.49, 8.23 - i * 0.115, 4.8],
        [4.8 + i * 0.49, 8.115 - i * 0.115, 4.8],
        0.47 - i * 0.042,
        0.428 - i * 0.042,
        i % 2 ? snow : red,
      )
    }
    a.box([3.42, 1.99, 4.66], [0.89, 3.2, 0.32], canary, 0.21)
    a.box([3.42, 2.04, 4.88], [0.54, 1.86, 0.18], red, 0.21)
  } else {
    lights(a, [-4.17, 2.96, 5.24], [4.17, 2.96, 5.24], 0.37, 21)
    for (const k of [-1, 1]) {
      const X = k * 2.58
      a.tube([X, 0.4, 5.21], [X, 2.99, 5.21], 0.042, 0.042, steel)
      a.tube([X, 1.03, 5.21], [X, 1.16, 5.21], 0.71, 0.71, wood)
      const top: Point = [X, 3.21, 5.21]
      const tip = (i: number): Point => [X + 1.57 * cos(i * 0.524), 2.71, 5.21 + 1.57 * sin(i * 0.524)]
      for (let i = 0; i < 12; i++) a.tri(top, tip(i + 1), tip(i), i % 2 ? canary : snow)
      for (const j of [-1, 1]) a.box([X + j * 0.94, 0.68, 5.18], [0.38, 0.44, 1.48], timber)
    }
  }
  group.add(a.mesh(l.prop))
  root.add(group)
}

function snowcat(a: Shape, m: Whistler) {
  const x = -54.8,
    s = 945,
    y = m.height(x, s)
  for (const k of [-1, 1]) {
    const X = x + k * 1.66
    a.box([X, y + 0.46, -s], [1.32, 0.9, 4.62], steel)
    for (let j = 0; j < 14; j++) {
      const z = -s - 2.1 + j * 0.322
      a.box([X, y + 0.94, z], [1.48, 0.153, 0.19], 0x313a42)
      if (j % 3 === 0) a.tube([X - 0.69, y + 0.48, z], [X + 0.69, y + 0.48, z], 0.43, 0.43, 0x1e2938, 10)
    }
    a.box([x + k * 1.48, y + 2.1, -s + 0.7], [0.13, 1.23, 1.55], pane)
    a.box([x + k * 1.07, y + 1.54, -s + 1.86], [0.64, 0.23, 0.13], glow)
    a.box([x + k * 0.81, y + 0.81, -s + 2.6], [0.33, 0.28, 1.5], red)
  }
  a.box([x, y + 1.08, -s], [3.3, 1.05, 3.8], red)
  a.box([x, y + 2.04, -s + 0.62], [2.96, 1.38, 2.19], 0x1b4355)
  for (const k of [-1, 0, 1]) a.box([x + k * 1.48, y + 2.13, -s + 1.75], [0.11, 1.34, 0.14], red)
  a.box([x, y + 2.79, -s + 0.62], [3.31, 0.31, 2.5], red)
  a.box([x, y + 3, -s + 0.62], [3.35, 0.14, 2.52], snow)
  a.tube([x + 0.82, y + 3, -s], [x + 0.82, y + 3.38, -s], 0.18, 0.143, canary)
  a.box([x, y + 0.51, -s + 3.33], [5.68, 1.08, 0.38], 0xb33724, 0.19)
  a.box([x, y + 0.074, -s + 3.66], [5.78, 0.16, 0.49], steel)
  for (let j = 0; j < 9; j++)
    a.box([x - 2.46 + j * 0.616, y + 0.07, -s + 3.93], [0.32, 0.17, 0.44], 0x687780)
}

function cannon(a: Shape, m: Whistler, s: number, side: number) {
  const x = m.line(s) + side * (m.width(s) * 0.88 + 1.5),
    y = m.height(x, s)
  a.tube([x, y - 0.4, -s], [x, y + 2.26, -s], 0.157, 0.157, steel)
  a.tube([x, y - 0.26, -s], [x, y + 1.5, -s], 0.38, 0.39, canary)
  a.box([x, y + 1.97, -s], [1.59, 0.16, 1.01], steel)
  for (const k of [-1, 1]) a.box([x + k * 0.72, y + 2.29, -s], [0.137, 1.01, 0.13], steel)
  const p = (t: number): Point => [x - side * t * 0.58, y + 2.85 + t * 0.37, -s + t * 0.73]
  a.tube(p(-0.72), p(0.77), 0.66, 0.61, canary, 12)
  a.tube(p(0.75), p(0.97), 0.652, 0.667, steel, 12)
  a.tube(p(0.98), p(1), 0.51, 0.51, 0x142436, 12)
  a.tube(p(1.01), p(1.088), 0.14, 0.137, canary, 9)
}

function deciduous(a: Shape, m: Whistler, section: number) {
  const rng = random(section),
    side = section % 3 === 0 ? 1 : -1
  for (let j = 0; j < 34; j++) {
    const s = section + (rng() - 0.5) * 78,
      x = m.line(s) + side * (m.width(s) + 2 + rng() * 21) + (side > 0 ? m.branch(s) : 0)
    if (abs(x - cableX(s)) < 4) continue
    const y = m.height(x, s),
      h = 4 + rng() * 14,
      lean = rng() * 2 - 1
    const pt = (t: number): Point => [x + lean * t, y + h * t, -s + 0.52 * sin(3 * t)]
    const bark = rng() > 0.2 ? 0xbdb7ab : 0x746960
    a.tube(pt(-0.09), pt(0.59), h * 0.013, 0.081, bark, 6)
    a.tube(pt(0.59), pt(1), 0.082, 0.018, bark, 6)
    for (let k = 0; k < 13; k++) {
      const [X, Y, Z] = pt(0.28 + 0.048 * k)
      const u = k * 2.37,
        R = h * (0.058 + rng() * 0.12) * (1 - 0.032 * k),
        dx = cos(u) * R,
        dz = sin(u) * R
      // Consume the same random samples so the trunks stay in place.
      if (mobile && k % 2) continue
      const v: Point = [X + dx * 0.73, Y + 0.42 * R, Z + dz * 0.73]
      a.tube([X, Y, Z], v, 0.079, 0.05, bark, 4)
      a.tube([X, Y + 0.065, Z], [v[0], v[1] + 0.058, v[2]], 0.081, 0.04, snow, 4)
      a.tube(v, [X + dx, Y + R, Z + dz], 0.046, 0.009, 0x695f5b, 4)
      if (!mobile) a.tube(v, [v[0] - 0.22 * dz, Y + 0.78 * R, v[2] + 0.22 * dx], 0.036, 0.009, 0x8a8076, 4)
    }
  }
}

// Open-sided cedar snow shed along the narrower fork. Build each bent at
// trail grade so light stripes fall across the moving skier through the gaps.
function snowShed(a: Shape, m: Whistler) {
  const rng = random(312)
  const frame = (i: number, dx: number, h: number, fore = 0): Point => {
    const s = gallery[i],
      x = m.line(s) + m.branch(s)
    return [x + dx, m.height(x, s) + h, -s + fore]
  }
  for (const [i, s] of gallery.entries()) {
    const v = (x: number, y: number, z = 0) => frame(i, x, y, z)
    const outer = i === 0 || i === gallery.length - 1
    const z = i === 0 ? 0.51 : -0.51
    for (const k of [-1, 1]) {
      const x = 13.4 * k
      a.box(v(x, 3.2), [0.92, 9.7, 0.86], cedar)
      a.box(v(x, 0.1), [1.24, 3.48, 1.31], 0x66727b)
      a.box(v(x, 1.85), [1.34, 0.27, 1.43], snow)
      a.box(v(x, 5.38), [1, 0.4, 0.97], steel)
      a.box(v(11.08 * k, 5.87), [0.72, 6.12, 0.63], wood, 0, 0, k * 0.93)
      a.box(v(7.55 * k, 9.49), [15.7, 0.61, 0.92], wood, 0, 0, -0.207 * k)
      a.box(v(5.5 * k, 8.54), [0.42, 2.1, 0.55], cedar)
      a.box(v(x, 4.79), [0.976, 0.108, 0.942], steel)
      a.tube(v(k * 8.24, 8.277, 0.43), v(k * 10.82, 8.406, 0.43), 0.094, 0.094, timber, 6)
      lantern(a, ...v(k * 8.52, 7.793, 0.446), 1.38)
      if (outer) {
        // Snow and icicles on the portal.
        for (let u = 0.3; u < 15.7; u += 0.31 + 0.61 * rng()) {
          const y = 11.53 - u * 0.21
          a.tube(
            v(k * u, y - 0.24, z),
            v(k * u, y - 0.39 - rng() * 0.98, z),
            0.08 + rng() * 0.065,
            0.012,
            0xb7dfef,
            6,
          )
          a.ball(v(k * u, y + 0.04, z), [0.57, 0.28 + rng() * 0.16, 0.32], snow, 7, 4)
        }
      }
      if (i) {
        const prev = (x: number, y: number) => frame(i - 1, x, y)
        for (const [h, col] of [
          [0, cedar],
          [0.51, snow],
        ] as const) {
          const b = v(0, 11.17 + h),
            c = v(15.83 * k, 7.85 + h)
          const B = prev(0, 11.17 + h),
            C = prev(15.83 * k, 7.85 + h)
          if (k > 0 === h > 0) a.quad(B, C, c, b, col)
          else a.quad(b, c, C, B, col)
        }
        a.tube(v(x, 7.46), prev(x, 7.46), 0.41, 0.41, timber)
        a.tube(v(k * 15.82, 8.02), prev(k * 15.82, 8.02), 0.42, 0.42, snow)
        for (const u of [3, 6, 9, 12])
          a.tube(v(k * u, 11 - u * 0.21), prev(k * u, 11 - u * 0.21), 0.16, 0.16, timber)
        a.tube(v(x, 2.14), prev(x, 7.1), 0.28, 0.28, cedar, 6)
        a.tube(v(x, 7.1), prev(x, 2.14), 0.28, 0.28, cedar, 6)
      }
      a.box(v(12.68 * k, 4.79, 0.17), [0.45, 0.74, 0.41], glow)
      a.box(v(12.68 * k, 5.22, 0.17), [0.72, 0.18, 0.66], steel)
      a.box(v(12.68 * k, 4.36, 0.17), [0.58, 0.13, 0.55], steel)
    }
    a.box(v(0, 7.76), [28, 0.68, 0.8], timber)
    a.box(v(0, 9.22), [0.63, 3.9, 0.66], wood)
    lights(a, v(-13.15, 7.5, z), v(13.15, 7.5, z), 0.91, 34)
    if (s === gallery[0]) {
      for (const k of [-1, 1]) {
        a.box(v(k * 12.76, 2.56, 0.67), [1.23, 4.28, 0.78], blue)
        a.box(v(k * 12.76, 4.31, 0.67), [1.24, 0.23, 0.8], snow)
      }
    }
  }
}

// Fabric panels are paired so that the opening reads at skiing speed.
// Little spots of sprayed dye connect the bases across the snow.
function gate(a: Shape, m: Whistler, g: (typeof gates)[number]) {
  const { s, half, i } = g,
    x = m.line(s) + g.offset
  const fabric = i % 2 ? 0x1273be : 0xed3528
  for (const k of [-1, 1]) {
    const post = x + half * k,
      y = m.height(post, s)
    for (const side of [0, 1.44]) {
      const X = post + k * side
      a.tube([X, m.height(X, s) - 0.42, -s], [X, y + 2.65, -s], 0.055, 0.046, fabric)
      a.tube([X, y + 2.55, -s], [X, y + 2.7, -s], 0.057, 0.052, snow)
      a.tube([X, y + 0.38, -s], [X, y + 0.56, -s], 0.058, 0.054, snow)
    }
    const mid = post + 0.72 * k
    a.box([mid, y + 1.835, -s], [1.46, 1.07, 0.045], fabric)
    a.box([mid, y + 1.42, -s], [1.46, 0.07, 0.054], snow)
    a.tri(
      [mid - 0.46, y + 1.66, -s + 0.032],
      [mid + 0.46, y + 1.66, -s + 0.032],
      [mid + 0.05, y + 2.15, -s + 0.032],
      snow,
    )
    a.tri(
      [mid - 0.57, y + 1.66, -s + 0.034],
      [mid, y + 1.66, -s + 0.034],
      [mid - 0.31, y + 1.93, -s + 0.034],
      snow,
    )
    for (let j = 0; j < 5; j++) {
      const X = post - k * (j + 0.55) * (half / 5)
      const v = (u: number, d: number): Point => [X + u, m.height(X + u, s + d) + 0.049, -s - d]
      a.quad(v(-0.36, -0.16), v(0.36, -0.16), v(0.36, 0.16), v(-0.36, 0.16), 0x81b0cc)
    }
  }
}
function jumpLine(a: Shape, m: Whistler, s: number, lateral: number) {
  const at = (u: number, t: number): Point => {
    const x = m.line(s) + lateral + u
    return [x, m.height(x, s + t) + 0.067, -s - t]
  }
  for (let j = -10; j < 10; j++) {
    const x = j * 0.51
    a.quad(at(x, -0.54), at(x + 0.51, -0.54), at(x + 0.51, 0), at(x, 0), 0x519aca)
  }
  for (const k of [-1, 1]) {
    const x = m.line(s) + lateral + 5.37 * k,
      y = m.height(x, s)
    // A recurved pennant and double chevron distinguish the takeoff
    // from the open gates. Ease the fabric into the wind near the tip.
    const to = (u: number, h: number, front = 0): Point => [
      x + k * (u + 0.015 * h * h),
      y + h,
      -s - 0.161 * u * u + front,
    ]
    const panel = (u: number, h: number, v: number, H: number, c: number) => {
      const p = to(0, h),
        q = to(u, h),
        r = to(v, H),
        w = to(0, H)
      a.quad(p, q, r, w, c).quad(w, r, q, p, c)
    }
    a.tube(to(0, -0.78), to(0, 2), 0.052, 0.047, blue)
    a.tube(to(0, 2), to(0, 3.24), 0.047, 0.035, blue)
    panel(0.83, 0.79, 0.83, 1.02, blue)
    panel(0.83, 1.02, 0.83, 2.66, canary)
    panel(0.83, 2.66, 0.75, 2.94, canary)
    panel(0.75, 2.94, 0.5, 3.13, canary)
    panel(0.5, 3.13, 0, 3.24, canary)
    for (const h of [1.47, 1.91]) {
      for (const side of [-1, 1]) {
        const u = 0.42 + side * 0.31
        const p = to(u, h, 0.045),
          q = to(0.42, h + 0.226, 0.045),
          r = to(0.42, h + 0.418, 0.045),
          w = to(u, h + 0.192, 0.045)
        if (side * k > 0) a.quad(w, r, q, p, snow)
        else a.quad(p, q, r, w, snow)
      }
    }
    // Landing markers remain on the run as it bends away below the lip.
    for (const t of [10, 20, 30]) {
      const X = m.line(s + t) + lateral + k * 5.04,
        Y = m.height(X, s + t)
      const z = -s - t
      a.tube([X, Y - 0.19, z], [X, Y + 0.51, z], 0.064, 0.057, blue, 6)
      for (let i = 0; i < t / 10; i++)
        a.tube([X, Y + 0.451 - i * 0.108, z], [X, Y + 0.52 - i * 0.108, z], 0.067, 0.066, canary, 6)
    }
  }
}

// Batch by sight line, so an entire cluster needs just one colour draw.
export class Landmarks extends T.Group {
  private clusters: { root: T.Group; s: number; reach: number }[] = []
  constructor(m: Whistler, l: Light) {
    super()
    const add = (s: number, reach: number, fn: (a: Shape, g: T.Group) => void) => {
      const a = new Shape(),
        root = new T.Group()
      fn(a, root)
      if (a.vertices.length) root.add(a.mesh(l.prop))
      this.add(root)
      this.clusters.push({ root, s, reach })
    }
    add(bridge, 590, (a) => crossing(a, m))
    add(578, 420, (a) => waterfall(a, m))
    add(mid.s, 410, midstation)
    add(1868, 340, (a) => snowShed(a, m))
    add(lake.s, 470, (a) => tarn(a, m))
    for (const site of huts)
      add(site.s, 315, (a, g) => {
        hut(g, m, l, site)
        if (site.s === 956) snowcat(a, m)
      })
    for (const section of aspens) add(section, 260, (a) => deciduous(a, m, section))
    for (const g of gates) add(g.s, 245, (a) => gate(a, m, g))
    for (let i = 0; i < 7; i++) {
      add(250 + 500 * i, 456, (a) => {
        for (const [j, s] of guns.entries()) if (Math.floor(s / 500) === i) cannon(a, m, s, j % 2 ? 1 : -1)
        for (const [s, x] of lips) if (Math.floor(s / 500) === i) jumpLine(a, m, s, x)
      })
    }
  }
  focus(s: number) {
    for (const item of this.clusters) item.root.visible = abs(s - item.s) < item.reach
  }
}
