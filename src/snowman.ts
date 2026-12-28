import * as T from 'three'
import type { Day } from './day'
import type { Light } from './light'
import { Shape } from './shape'
import { snowman } from './stroll'
import { mix, smooth, random } from './maths'
import { timber, steel, snow } from './lodge'

// This little pile by the ski shop remembers its progress between laps.
export class Snowman extends T.Group {
  private middle: T.Mesh
  private head: T.Mesh
  private finish: T.Mesh
  private hat: T.Mesh
  constructor(l: Light) {
    super()
    this.position.set(snowman.x, 0, snowman.z)
    this.rotation.y = -0.61
    const a = new Shape(true),
      b = new Shape(true),
      c = new Shape(true),
      d = new Shape(true)
    const rng = random(7),
      scarf = 0xd9381f,
      coal = 0x232b37
    a.ball([0, 0.431, 0], [0.715, 0.689, 0.7], snow, 18, 12)
    for (let j = 0; j < 31; j++) {
      const x = rng() * 3.6 - 1.8,
        z = rng() - 0.74,
        r = 0.135 + rng() * 0.31
      a.ball([x, 0.022, z], [r * 1.33, r * 0.61, r], 0xe4eef9, 9)
    }
    // Small shovel and a pair of tucked-away mittens.
    a.box([1.49, 0.24, -0.24], [0.34, 0.368, 0.075], 0x2982ac, 0.19)
    a.tube([1.49, 0.239, -0.24], [1.56, 1.34, -0.018], 0.041, 0.038, timber)
    a.box([1.56, 1.34, -0.018], [0.302, 0.064, 0.079], steel)
    b.ball([0, 0, 0], [0.557, 0.526, 0.548], snow, 18, 12)
    for (const k of [-1, 1]) {
      b.tube([k * 0.441, 0.09, 0], [k * 1.067, 0.32, 0.068], 0.051, 0.029, timber)
      b.tube([k * 0.865, 0.235, 0.054], [k * 0.881, 0.468, 0.084], 0.03, 0.02, timber)
    }
    for (const y of [-0.22, 0, 0.22]) b.ball([0, y, 0.535 - y * y], [0.057, 0.058, 0.043], coal)
    c.ball([0, 0, 0], [0.411, 0.396, 0.396], snow, 18, 12)
    for (const k of [-1, 1]) c.ball([k * 0.146, 0.09, 0.363], [0.043, 0.054, 0.043], coal, 9)
    for (let j = -2; j <= 2; j++)
      c.ball([j * 0.083, -0.138 + 0.015 * j * j, 0.37 - 0.01 * j * j], [0.023, 0.023, 0.024], coal, 7, 4)
    c.tube([0, -0.004, 0.373], [0.079, 0.014, 0.679], 0.061, 0.012, 0xf58115, 9)
    d.profile(
      [0, 0, 0],
      [
        [0, 0.415, 0.416],
        [0.15, 0.411, 0.428],
        [0.22, 0.356, 0.377],
      ],
      scarf,
      18,
    )
    d.box([-0.206, -0.195, 0.445], [0.201, 0.564, 0.086], scarf, -0.29, 0, -0.072)
    for (const y of [-0.4, -0.317])
      d.box([-0.22, y, 0.457 - y * 0.29], [0.208, 0.032, 0.022], 0xffc345, -0.29)
    this.middle = b.mesh(l.prop)
    this.head = c.mesh(l.prop)
    this.finish = d.mesh(l.prop)
    this.hat = new Shape(true)
      .tube([0, 0, 0], [0, 0.346, 0], 0.35, 0.302, 0xbb3321, 16)
      .tube([0, 0.02, 0], [0, 0.064, 0], 0.381, 0.381, scarf, 18)
      .tube([0, 0.147, 0], [0, 0.182, 0], 0.337, 0.332, 0xffbe33, 18)
      .ball([0, 0.346, 0], [0.304, 0.069, 0.302], snow, 16)
      .mesh(l.prop)
    this.finish.position.y = 1.63
    this.add(a.mesh(l.prop), this.hat, this.middle, this.head, this.finish)
  }
  update(day: Day) {
    const move = (stage: number) =>
      day.snowmanStage < stage ? 0 : day.snowmanStage > stage ? 1 : smooth(0, 0.86, day.buildTime)
    const u = move(1),
      v = move(2),
      w = move(3)
    this.middle.position.set(-1.21 * (1 - u), mix(0.319, 1.32, u) + 0.47 * Math.sin(u * Math.PI), 0)
    this.middle.rotation.z = (1 - u) * 1.92
    this.head.position.set(
      1.05 * (1 - v),
      mix(0.22, 2.04, v) + 0.48 * Math.sin(v * Math.PI),
      0.21 * (1 - v),
    )
    this.head.rotation.z = (v - 1) * 2.7
    this.hat.position.set(
      -1.56 * (1 - w),
      mix(0.137, 2.269, w) + 0.69 * Math.sin(w * Math.PI),
      0.29 * (1 - w),
    )
    this.hat.rotation.z = mix(0.74, -0.141, w)
    this.finish.visible = w > 0.4
    this.finish.scale.setScalar(smooth(0.4, 0.9, w))
  }
}
