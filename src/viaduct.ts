import * as T from 'three'
import { Shape, type Point } from './shape'
import type { Rail } from './mountain'
import { random } from './maths'

// A single skyline crossing over the middle basin. Each arch has its
// own barrel, projecting ring of voussoirs and snow-covered coping.
function arches() {
  const sh = new Shape(),
    rng = random(877)
  const stone = 0x988983,
    sill = 0x726765,
    shade = 0x73696a,
    ice = 0xf0f3fa
  for (let k = -3; k <= 3; k++) {
    const center = k * 44
    const ring = (i: number, r: number, z: number): Point => {
      const theta = (Math.PI * i) / 25
      return [center + r * Math.cos(theta), 5.1 + r * 0.91 * Math.sin(theta), z]
    }
    for (let i = 0; i < 25; i++) {
      const a = ring(i, 20, 3.07),
        b = ring(i + 1, 20, 3.07),
        c = ring(i + 1, 20, -3.07),
        d = ring(i, 20, -3.07)
      sh.quad(a, b, c, d, shade)
      for (const side of [1, -1]) {
        const z = side * 3
        const r = side === 1 ? i : i + 1,
          R = side === 1 ? i + 1 : i
        const p = ring(r, 20, z),
          q = ring(R, 20, z)
        sh.quad(p, [p[0], 25.75, z], [q[0], 25.75, z], q, stone)
        const outside = i === 12 ? 21.73 : 21.2
        const paint = [0xb2a49a, 0xc6b3a1, 0xb9ac9f, 0xaea4a1][Math.floor(rng() * 4)]
        sh.quad(
          ring(r, 20, z * 1.03),
          ring(r, outside, z * 1.03),
          ring(R, outside, z * 1.03),
          ring(R, 20, z * 1.03),
          paint,
        )
      }
    }
    for (const side of [-1, 1]) {
      sh.box([center + side * 21, 15.4, 0], [2, 20.7, 6], stone)
    }
  }
  for (let x = -154; x <= 154; x += 44) {
    sh.box([x, -2.4, 0], [4.06, 15.1, 6.05], stone)
    sh.box([x, 5.02, 0], [4.66, 0.72, 6.57], sill)
    sh.box([x, 5.43, 0], [4.76, 0.19, 6.67], ice)
    for (const sign of [-1, 1]) {
      sh.box([x, 15.5, sign * 3.11], [1.79, 20.37, 0.42], 0x978783)
      sh.box([x, 24.6, sign * 3.15], [2.3, 1.47, 0.61], sill)
      sh.box([x, 23.71, sign * 3.15], [1.97, 0.28, 0.52], 0xc3b5a3)
    }
  }
  sh.box([0, 25.52, 0], [320, 0.66, 6.75], sill)
  sh.box([0, 25.92, 0], [321, 0.29, 6.86], ice)
  for (const k of [-1, 1]) {
    sh.box([0, 26.18, k * 0.84], [320, 0.26, 0.146], 0x394355)
    sh.box([0, 27.06, k * 3.06], [320, 0.102, 0.105], 0x404557)
    for (let x = -160; x < 161; x += 3) sh.box([x, 26.52, k * 3.06], [0.092, 1.12, 0.1], 0x474958)
  }
  return sh
}

function carriage(engine: boolean) {
  const sh = new Shape(),
    red = 0xe3311b,
    ice = 0xfcfaf3,
    dark = 0x212d45
  sh.box([0, 0.48, 0], [15.23, 0.71, 2.49], dark)
  sh.box([0, 1.93, 0], [15, 2.6, 2.91], red)
  sh.box([0, 1.59, 0], [15.05, 0.26, 2.93], ice)
  sh.box([0, 3.31, 0], [14.94, 0.21, 2.85], 0x626574)
  sh.box([0, 3.49, 0], [14.64, 0.15, 2.68], ice)
  for (const k of [-1, 1]) {
    for (let x = -5; x < 6; x += 2) {
      sh.box([x, 2.36, k * 1.47], [1.8, 1.04, 0.087], dark)
      sh.box([x, 2.56, k * 1.519], [1.69, 0.43, 0.02], 0x6d8a9d)
    }
    sh.box([k * 6.61, 1.91, 0], [1.27, 2.45, 2.993], 0xb92c1c)
    sh.box([k * 6.61, 2.33, 0], [0.89, 1.02, 3.01], dark)
    sh.box([k * 7.57, 1.49, 0], [0.39, 2.31, 1.85], dark)
    if (engine) {
      sh.box([7.62, 1.83, 0], [0.51, 2.68, 2.92], red)
      sh.box([7.87, 2.48, 0], [0.07, 1.15, 2.65], dark)
      sh.box([7.91, 1.47, k * 0.99], [0.11, 0.23, 0.45], [2.2, 1.92, 1.15])
    }
  }
  return sh
}

export class Viaduct extends T.Group {
  private train = new T.Group()
  private moved = 0
  private at: number
  constructor(rail: Rail, material: T.Material) {
    super()
    this.at = rail.s
    this.position.set(rail.x, rail.y, -rail.s)
    this.add(arches().mesh(material), this.train)
    const wagon = carriage(false).geo()
    for (let i = 0; i < 5; i++) {
      const car = new T.Mesh(i === 0 ? carriage(true).geo() : wagon, material)
      car.position.set(-15.63 * i, 26.22, 0)
      car.layers.enable(1)
      this.train.add(car)
    }
  }
  get center() {
    return this.position.x + this.train.position.x - 31.3
  }
  tick(s: number, dt: number) {
    const remaining = this.at - s
    this.visible = remaining < 870 && remaining > -135
    if (remaining > 305) this.moved = 0
    else this.moved += dt
    this.train.position.x = ((this.moved * 14.3) % 420) - 160
    for (const car of this.train.children)
      car.visible = Math.abs(car.position.x + this.train.position.x) < 167
  }
}
