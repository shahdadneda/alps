import * as T from 'three'
import type { Light } from './light'
import type { Day } from './day'
import { Shape, type Point } from './shape'
import { sign, navy, panel, Cartography } from './signs'
import { bear } from './stroll'
import { rings } from './rings'
import {
  lodge,
  snow,
  steel,
  timber,
  wood,
  glow,
  roof,
  chaletRoof,
  lantern,
  lights,
  terminal,
} from './lodge'
import { cableX, dock, floor, type Whistler } from './whistler'
import { smooth, random, mix, clamp } from './maths'
import { Snowman } from './snowman'
import { Contact } from './contact'
import { Terrace, mug, steam, tableSeat } from './terrace'
import { Hearth } from './hearth'
import { People } from './people'

// A carved cedar bear watches the slope from the far bend of the Stroll.
// The seat and lights enclose the end of the walk without a painted boundary.
function square(a: Shape, root: T.Group) {
  const { x, z } = bear
  for (const k of [-1, 1]) {
    const X = x + k * 3.46
    a.box([X, 0.07, z], [3.4, 0.28, 2.38], 0x8b837c)
    // A low slatted back leaves shoulders visible from the rear orbit.
    for (let i = 0; i < 4; i++)
      a.box([X, 0.765 + i * 0.149, z - 0.233 - 0.027 * i], [2.67, 0.125, 0.12], wood, -0.18)
    for (let i = 0; i < 5; i++) a.box([X, 0.67, z - 0.19 + i * 0.15], [2.67, 0.121, 0.134], wood)
    for (const d of [-1, 1]) {
      a.box([X + d * 1.04, 0.44, z], [0.14, 0.66, 0.72], steel)
      a.box([X + d * 1.04, 0.885, z - 0.337], [0.104, 0.828, 0.13], steel, -0.18)
    }
    a.box([X, 0.749, z - 0.041], [2.62, 0.061, 0.25], snow)
    a.box([X, 1.313, z - 0.337], [2.73, 0.094, 0.21], snow)
    a.box([X + k * 1.81, 2.81, z], [0.19, 5.9, 0.19], timber)
    a.box([X + k * 1.81, 5.79, z], [0.38, 0.16, 0.38], snow)
  }
  lights(a, [x - 5.27, 5.5, z], [x + 5.27, 5.5, z], 0.71, 25)
  const stone = 0x69777e,
    hide = 0x663e2d,
    chest = 0x995a34,
    nose = 0x231b19
  a.profile(
    [x, 0, z],
    [
      [0.01, 1.95, 1.68],
      [0.42, 1.82, 1.56],
      [0.56, 1.7, 1.51],
    ],
    stone,
    10,
  )
  a.profile(
    [x, 0, z],
    [
      [0.55, 1.73, 1.53],
      [0.67, 1.61, 1.44],
    ],
    snow,
    10,
  )
  a.box([x, 0.337, z + 1.58], [1.81, 0.412, 0.12], timber)
  sign(root, 'W H I S T L E R', x, 0.333, z + 1.653, 1.74, 0.36, '', '#ffe3a9')
  a.profile(
    [x, 0, z],
    [
      [0.64, 0.82, 0.61],
      [1.21, 1, 0.77],
      [2.22, 0.77, 0.58],
      [2.66, 0.51, 0.44],
    ],
    hide,
    12,
  )
  a.ball([x, 1.62, z + 0.34], [0.73, 0.96, 0.59], chest)
  a.ball([x, 3.08, z + 0.07], [0.918, 0.86, 0.83], hide, 13, 7)
  for (const k of [-1, 1]) {
    a.ball([x + 0.644 * k, 3.64, z + 0.05], [0.275, 0.294, 0.22], hide)
    a.ball([x + 0.645 * k, 3.64, z + 0.242], [0.18, 0.189, 0.067], chest)
    a.ball([x + 0.302 * k, 3.24, z + 0.811], [0.081, 0.084, 0.051], nose)
    a.ball([x + 0.306 * k, 3.26, z + 0.86], [0.022, 0.022, 0.012], snow, 6, 3)
    a.ball([x + 0.81 * k, 1.04, z + 0.65], [0.488, 0.519, 0.66], hide)
    a.ball([x + 0.81 * k, 1.038, z + 1.12], [0.326, 0.31, 0.245], chest)
    a.tube([x + 0.57 * k, 2.3, z + 0.11], [x + 0.38 * k, 1.45, z + 0.94], 0.297, 0.238, hide)
    a.ball([x + 0.38 * k, 1.45, z + 0.94], [0.238, 0.212, 0.227], hide)
  }
  a.ball([x, 3.04, z + 0.86], [0.483, 0.372, 0.392], 0xbb794d)
  a.ball([x, 3.217, z + 1.17], [0.245, 0.164, 0.188], nose, 9, 4)
  a.ball([x, 3.86, z + 0.01], [0.63, 0.145, 0.56], snow, 9, 4)
  a.profile(
    [x, 2.38, z + 0.092],
    [
      [0, 0.812, 0.727],
      [0.14, 0.86, 0.752],
      [0.315, 0.758, 0.689],
    ],
    0xd5361c,
  )
  a.box([x - 0.47, 2.27, z + 0.778], [0.282, 0.64, 0.18], 0xe64616, -0.45, 0, -0.21)
  a.box([x - 0.51, 2.096, z + 0.866], [0.295, 0.086, 0.19], 0xffb643, -0.45, 0, -0.21)
}

function skis(a: Shape, x: number, z: number, n: number) {
  for (const k of [-1, 1]) {
    a.box([x + 1.7 * k, 0.52, z], [0.18, 1.19, 0.3], timber)
    a.box([x + 1.7 * k, 0.08, z], [0.195, 0.15, 1.17], timber)
  }
  a.box([x, 1.12, z], [3.87, 0.24, 0.21], wood)
  a.box([x, 1.26, z], [3.97, 0.08, 0.24], snow)
  for (let i = 0; i < n; i++)
    for (const k of [-1, 1]) {
      const X = x - 1.33 + i * 0.52 + k * 0.072,
        h = 1.65 + 0.097 * (i % 3)
      const ink = [0x277db8, 0xe3b141, 0xf04c26, 0x233849, 0x579e80][i % 5]
      a.box([X, h * 0.5, z + 0.28], [0.124, h, 0.053], ink, -0.19)
      a.box([X, h - 0.07, z + 0.116], [0.129, 0.15, 0.06], snow, -0.19)
      a.box([X, 0.88, z + 0.19], [0.132, 0.11, 0.15], steel)
    }
}
function parasol(a: Shape, x: number, z: number) {
  a.tube([x, 0, z], [x, 3.2, z], 0.054, 0.043, wood)
  const radius = 2.12
  const v = (i: number, dy = 0): Point => [
    x + radius * Math.cos((i * Math.PI) / 6),
    2.57 + dy,
    z + radius * Math.sin((i * Math.PI) / 6),
  ]
  for (let i = 0; i < 12; i++) {
    const c = i % 2 ? 0xf6d596 : 0xc63827
    a.tri(v(i), [x, 3.28, z], v(i + 1), c)
    a.tri(v(i + 1), [x, 3.28, z], v(i), c)
    a.quad(v(i, -0.17), v(i), v(i + 1), v(i + 1, -0.17), c)
    a.tube(v(i), [x, 3.21, z], 0.024, 0.024, wood, 5)
  }
}
function table(a: Shape, x: number, z: number) {
  a.tube([x, 0.12, z], [x, 0.87, z], 0.082, 0.068, steel)
  a.tube([x, 0.83, z], [x, 0.94, z], 0.727, 0.727, 0x995835, 24)
  for (let i = -5; i <= 5; i++) {
    const dx = i * 0.126
    a.box([x + dx, 0.942, z], [0.12, 0.038, Math.sqrt(0.515 - dx * dx) * 2], i % 2 ? 0xb27247 : 0xca8a53)
  }
  for (const k of [-1, 1]) {
    const [X, Z, yaw] = tableSeat(x, k)
    const at = (u: number, y: number, w: number): Point => [
      X + Math.cos(yaw) * u + Math.sin(yaw) * w,
      y,
      Z + Math.cos(yaw) * w - Math.sin(yaw) * u,
    ]
    a.box(at(0, 0.52, 0), [0.51, 0.093, 0.53], wood, 0, yaw)
    for (let i = 0; i < 4; i++) a.box(at(0, 0.67 + 0.142 * i, -0.224), [0.51, 0.118, 0.083], wood, 0, yaw)
    for (const side of [-1, 1]) {
      a.box(at(side * 0.2, 0.29, 0), [0.066, 0.49, 0.32], steel, 0, yaw)
      a.box(at(side * 0.2, 0.842, -0.265), [0.053, 0.64, 0.039], steel, 0, yaw)
    }
  }
}
// Village-local coordinates. Positive Z looks back up Lower Olympic.
export class Village extends T.Group {
  private people: People
  private terrace: Terrace
  private hearth: Hearth
  private contact = new Contact()
  private snowman: Snowman
  private saucer: T.Mesh
  private hand: T.Mesh
  private cup: T.Mesh
  private steam: T.Points<T.BufferGeometry, T.ShaderMaterial>
  private detail = new T.Group()
  private boardCoverage = { value: 1 }
  private yourSkis: T.Mesh
  constructor(l: Light, m: Whistler, map: Cartography) {
    super()
    this.position.set(0, floor, -dock)
    const a = new Shape(),
      near = new Shape(true),
      rng = random(17)
    square(near, this.detail)
    this.add(rings(l))
    const gondola = terminal(l, false)
    gondola.position.x = cableX(dock)
    this.add(gondola)
    // Boarding and arrival platforms, each on the door side of its cabin.
    for (const side of [-1, 1]) {
      const booth = cableX(dock) + side * 2.45
      const platform = booth + side * 1.46
      a.box([platform, 0.59, 4.64], [6.48, 1.2, 5.7], 0x5b6970)
      a.box([platform, 1.22, 4.64], [6.55, 0.141, 5.74], 0x849099)
      a.box([platform, 1.29, 7.33], [6.51, 0.041, 0.24], 0xf6bc28)
      for (let j = 0; j < 7; j++) {
        const x = booth + side * (4.81 + j * 0.34),
          h = 1.19 - j * 0.173
        a.box([x, h * 0.5, 5.91], [0.38, h, 3.16], 0x6a7476)
        a.box([x, h + 0.015, 5.91], [0.39, 0.051, 3.16], j === 0 ? 0xffb625 : snow)
      }
      for (const k of [-1, 1]) {
        const z = 5.91 + 1.535 * k
        a.tube([booth + side * 4.72, 2.24, z], [booth + side * 7.09, 1.029, z], 0.041, 0.041, steel)
        for (let j = 0; j < 3; j++) {
          const x = booth + side * (4.75 + j * 1.1)
          a.tube([x, 0, z], [x, 2.26 - j * 0.55, z], 0.045, 0.045, steel)
        }
      }
    }
    const fronts: [string, number, number, number, number, number, number, number][] = [
      ['CEDAR  CAFÉ', -21, -6.3, 0.105, 6, 2, 0xe6cd9a, 0x286152],
      ['BAKERY', -6.66, -14, 0.17, 4, 2, 0xb76447, 0x63352c],
      ['MOUNTAIN  SPORTS', 14, -18, -0.145, 6, 3, 0xc3b69c, 0x314453],
      ['FIR LODGE', -38, 2, 0.83, 6, 4, 0xb66a50, 0x415240],
      ['SKI SCHOOL', 44, 2, -0.86, 6, 3, 0xffd793, 0x793027],
      ['', -24, -27, -0.2, 7, 4, 0xb0b3a5, 0x414038],
      ['', -2, -39, 0.32, 7, 4, 0xceaf89, 0x37554c],
      ['', 22, -39, -0.27, 6, 4, 0xf3daa7, 0x834731],
      ['', 45, -27, -0.16, 7, 4, 0xa45335, 0x504535],
      ['', -55, 18, 1.27, 8, 3, 0xd4b088, 0x364856],
      ['', 62, 31, -1.06, 7, 4, 0xbd9d8a, 0x465754],
    ]
    for (const [name, x, z, angle, n, h, c, d] of fronts) {
      const block = lodge(l, name, n, h, c, d, Math.round(rng() * 500))
      block.position.set(x, 0, z)
      block.rotation.y = angle
      this.add(block)
    }
    // Stepped roof lines are visible through the last gap in the trees.
    for (let i = 0; i < 31; i++) {
      const x = (i % 2 ? 1 : -1) * (63 + (Math.floor(i / 2) % 5) * 19 + rng() * 5),
        z = -20 - Math.floor(i / 10) * 26 - rng() * 11,
        h = 8 + rng() * 12
      const stone = [0x996051, 0xafa891, 0x996f58, 0xdab983, 0x7e7a76][i % 5]
      a.box([x, h * 0.5 - 0.58, z], [15, h + 1, 14], stone)
      roof(a, x, h, z, 16.36, 16, 3 + rng() * 3.4)
      a.box([x - 4, h + 1.3, z + 2], [1.1, 5.34, 1.2], timber)
      a.box([x - 4, h + 4, z + 2], [1.3, 0.3, 1.36], snow)
      for (let j = 2; j < h; j += 3.6) {
        for (let k = 0; k < 4; k++) {
          const dx = -5.13 + k * 3.4
          a.box([x + dx, j, z + 7.11], [1.86, 1.68, 0.23], rng() > 0.49 ? steel : glow)
          a.box([x + 7.55, j, z + dx], [0.18, 1.73, 1.68], rng() > 0.71 ? glow : steel)
          a.box([x - 7.55, j, z + dx], [0.18, 1.73, 1.68], rng() > 0.81 ? glow : steel)
        }
        a.box([x, j - 1.08, z + 7.41], [15.3, 0.43, 1.23], timber)
        a.box([x, j - 0.84, z + 7.41], [15.4, 0.15, 1.3], snow)
      }
    }
    // A bend behind the bakery keeps the end of the Stroll out of view.
    a.box([0.66, 0.035, -16.9], [6.48, 0.085, 28.5], 0xb5aaa1, 0, 0.196)
    for (const side of [-1, 1]) {
      a.box([0.66 + side * 3.24, 0.045, -16.9 - side * 0.632], [0.14, 0.11, 28.52], 0x8b8885, 0, 0.196)
    }
    for (let i = 0; i < 175; i++) {
      const z = -3.7 - rng() * 25.37
      a.box(
        [3 + (z + 5) * 0.2 + (rng() - 0.5) * 5.58, 0.077, z],
        [0.39, 0.022, 0.24],
        i % 2 ? 0xa79a90 : 0xe2d8ca,
        0,
        0.17,
      )
    }
    for (const [x, z] of [
      [-32, 11],
      [-10, -4],
      [8, -4],
      [15, 1],
      [37, 1],
      [4, -19],
      [-1, -23],
      [-6.6, -31],
    ]) {
      a.tube([x, 0, z], [x, 4.78, z], 0.103, 0.075, steel)
      for (const side of [-1, 1]) {
        a.tube([x, 4.69, z], [x + side * 0.61, 4.41, z], 0.063, 0.06, steel)
        a.profile(
          [x + side * 0.61, 4.24, z],
          [
            [0, 0.33, 0.33],
            [0.27, 0.13, 0.13],
          ],
          steel,
          8,
        )
        a.ball([x + side * 0.61, 4.16, z], [0.194, 0.155, 0.194], glow)
      }
      a.box([x + 0.54, 3, z], [1, 1.62, 0.089], x < 0 ? 0xa8311e : 0x295647)
      a.tri([x + 0.16, 2.8, z + 0.051], [x + 0.84, 2.8, z + 0.051], [x + 0.51, 3.44, z + 0.051], snow)
    }
    for (const [x, z, X, Z] of [
      [-32, 11, -10, -4],
      [-10, -4, 8, -4],
      [8, -4, 15, 1],
      [8, -4, 4, -19],
      [4, -19, -6.6, -31],
    ]) {
      lights(near, [x, 4.61, z], [X, 4.61, Z], 0.84, 24)
    }
    a.box([-21, 0.06, -1], [19, 0.27, 6.3], timber)
    for (let j = 0; j < 37; j++)
      a.box([-30 + j * 0.498, 0.208, -1], [0.478, 0.054, 6.32], j % 3 ? 0x9e7054 : 0x946348)
    for (const x of [-27, -20.8, -14]) {
      table(near, x, 0.17)
      if (x !== -20.8) {
        parasol(near, x, -0.03)
        // Table lantern and saucer on the outer side of each umbrella.
        const X = x + (x < -21 ? 0.318 : -0.318)
        near.tube([X, 0.956, 0.347], [X, 1.012, 0.347], 0.115, 0.108, steel, 10)
        near.tube([X, 1.012, 0.347], [X, 1.26, 0.347], 0.084, 0.084, glow, 10)
        near.tube([X, 1.26, 0.347], [X, 1.34, 0.347], 0.121, 0.037, timber)
        near.ball([X, 1.125, 0.347], [0.086, 0.106, 0.086], glow)
      }
    }
    for (const x of [-31, -10, 10]) skis(near, x, -1, 6)
    skis(near, -17, 1, 4)
    const rack = new Shape()
    for (const k of [-1, 1]) rack.box([-15.9 + k * 0.075, 0.91, 1.27], [0.128, 1.79, 0.07], 0xf43920, -0.18)
    this.yourSkis = rack.mesh(l.prop)
    this.detail.add(this.yourSkis)
    const board = new Shape(),
      trailSign = new T.Group()
    trailSign.userData.coverage = this.boardCoverage
    // A single folded trail map, framed in cedar, visible from either approach.
    for (const side of [-1, 1]) {
      board.box([side * 1.19, 1.69, 0], [0.21, 3.53, 0.32], wood)
      board.box([side * 1.19, 0.257, 0], [0.255, 0.514, 0.37], steel)
      board.box([0, 1.94, 0.161 * side], [2.174, 2.745, 0.061], 0x193c44)
      panel(trailSign, map.map, 0, 1.94, 0.197 * side, 2.059, 2.594, side < 0 ? Math.PI : 0)
      for (const k of [-1, 1]) {
        board.box([0, 1.94 + 1.379 * k, side * 0.146], [2.248, 0.095, 0.14], wood)
        for (const h of [-1, 1])
          board.ball([k * 1.19, 1.94 + h * 1.3, 0.171 * side], [0.035, 0.035, 0.014], steel, 6, 3)
      }
    }
    board.box([0, 1.94, 0], [2.25, 2.84, 0.31], timber)
    chaletRoof(board, 3.53, 0, 3.19, 1.43, 0.655)
    for (const side of [-1, 1]) {
      board.box([0, 3.44, 0.533 * side], [2.86, 0.116, 0.145], timber)
      board.box([0, 0.552, 0.216 * side], [2.236, 0.072, 0.287], wood)
      board.ball([0, 0.599, 0.289 * side], [1.064, 0.037, 0.134], snow, 12, 3)
      for (const k of [-1, 1]) {
        board.tube([1.19 * k, 3.159, 0.161 * side], [1.19 * k, 3.49, 0.605 * side], 0.058, 0.052, wood, 6)
        lantern(board, 1.195 * k, 3.19, 0.517 * side, 0.607)
        board.tube(
          [0.882 * k, 3.509, 0.591 * side],
          [0.092 * k, 3.951, 0.591 * side],
          0.055,
          0.055,
          timber,
          6,
        )
      }
      board.box([0, 3.713, 0.628 * side], [0.084, 0.583, 0.079], timber)
    }
    trailSign.add(board.mesh(l.fadingProp(this.boardCoverage)))
    this.add(trailSign, a.mesh(l.prop))
    for (const side of [-1, 1]) {
      near.box([3.03 + side * 2.39, 2.12, -11.24], [0.23, 4.28, 0.29], timber)
      near.box([3.03 + side * 2.39, 0.74, -11.24], [0.42, 1.48, 0.44], steel)
    }
    near.box([3.03, 4.31, -11.14], [5.82, 0.19, 0.59], timber)
    near.box([3.03, 4.43, -11.14], [5.96, 0.14, 0.64], snow)
    this.detail.add(near.mesh(l.prop))
    sign(this.detail, 'VILLAGE STROLL', 3.03, 3.89, -11, 5.26, 0.69, navy)
    this.cup = mug(l)
    this.detail.add(this.cup)
    this.steam = steam()
    this.saucer = new Shape(true)
      .profile(
        [0, 0, 0],
        [
          [0.004, 0.115, 0.115],
          [0.016, 0.133, 0.133],
          [0.021, 0.127, 0.127],
        ],
        0xf4f0da,
        24,
      )
      .mesh(l.prop)
    const glove = new Shape(true)
    glove.ball([0.135, 0.075, 0.009], [0.068, 0.065, 0.069], 0x1d2936)
    glove.ball([0.092, 0.103, 0.036], [0.05, 0.035, 0.037], 0x2b3541)
    glove.tube([0.159, 0.059, 0.02], [0.258, -0.113, -0.158], 0.069, 0.094, 0xfa4d21)
    glove.tube([0.166, 0.042, 0.001], [0.19, -0.005, -0.046], 0.074, 0.082, steel)
    this.hand = glove.mesh(l.prop)
    this.cup.add(this.hand)
    this.snowman = new Snowman(l)
    this.detail.add(this.snowman)
    this.terrace = new Terrace(l)
    this.hearth = new Hearth(l)
    this.detail.add(this.saucer, this.terrace, this.hearth)
    panel(this.detail, map.map, -20.49, 0.969, 0.26, 0.58, 0.72, -2.75, -Math.PI / 2)
    this.detail.add(this.steam)
    this.people = new People(l, m)
    this.detail.add(this.people, this.contact)
    this.add(this.detail)
  }
  // The paper and timber should clear the lens together.
  // Use the finite sight line so reading the board from either side stays possible.
  private boardOpacity(day: Day, camera: T.PerspectiveCamera) {
    const p = day.player,
      target = dock - p.s
    if (!camera.userData.subject || Math.abs(target) > 14) return 1
    const eye = camera.position,
      z = eye.z + dock
    const t = Math.abs(z - target) > 1e-5 ? clamp(z / (z - target)) : 0
    return Math.max(
      smooth(1.25, 2.17, Math.abs(mix(eye.x, p.x, t))),
      smooth(0.3, 0.77, Math.abs(mix(z, target, t))),
      smooth(3.53, 4.84, mix(eye.y, p.y + 0.92, t) - floor),
    )
  }
  update(day: Day, t: number, focus: number, camera: T.PerspectiveCamera, passes: readonly T.Frustum[]) {
    this.visible = focus > 2510
    this.boardCoverage.value = this.boardOpacity(day, camera)
    this.detail.visible = focus > 3070
    if (!this.detail.visible) return
    this.snowman.update(day)
    this.people.update(day, t, passes, camera)
    this.contact.visible = focus > 3290
    if (this.contact.visible) this.contact.update(day, this.people)
    this.terrace.visible = focus > 3295
    this.hearth.visible = focus > 3260
    if (this.terrace.visible) this.terrace.update(t)
    if (this.hearth.visible) this.hearth.update(t)
    this.yourSkis.visible = day.phase === 'cafe'
    this.saucer.visible = this.cup.visible = this.steam.visible = day.phase === 'cafe'
    if (this.cup.visible) {
      const u = smooth(0, 2.7, day.clock),
        down = smooth(2.46, 3.24, day.clock)
      this.saucer.position.set(-24.45 + 3.41 * u, 1.24 - 0.273 * down, 0.19 + 0.13 * u)
      const sip = day.sip
      this.cup.position.copy(this.saucer.position)
      this.cup.position.y = mix(this.saucer.position.y, 1.323, sip) + 0.051 * Math.sin(sip * Math.PI)
      this.cup.position.x += 0.049 * sip + 0.095 * Math.sin(sip * Math.PI)
      this.cup.position.z -= 0.696 * sip
      this.cup.rotation.x = -0.33 * smooth(0.68, 1, sip)
      this.hand.visible = sip > 0
      this.hand.position.z = -0.52 * smooth(0.21, 0, sip)
      this.steam.position.copy(this.cup.position)
      this.steam.material.uniforms.time.value = t
    }
  }
}
