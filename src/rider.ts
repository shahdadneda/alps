import { winterFace } from './face'
import * as T from 'three'
import { Shape, type Point, vec } from './shape'
import { clamp, mix, smooth } from './maths'
import type { Skier } from './skier'
import type { Mountain } from './mountain'

const ink = 0x142337,
  pants = 0x162c42,
  seam = 0x263f56,
  boot = 0x1c2433,
  red = 0xe22b19,
  coat = 0xfb491b
const orange = 0xff7226,
  wool = 0xffe4ac,
  scarf = 0xffbd32,
  pack = 0x204251
const up = new T.Vector3(0, 1, 0)
function ski() {
  const sh = new Shape(true)
  const curve: Point[] = [
    [-1.04, 0.145, 0.051],
    [-0.97, 0.064, 0.078],
    [-0.84, 0.025, 0.081],
    [-0.66, 0.017, 0.074],
    [-0.26, 0.021, 0.061],
    [0.04, 0.029, 0.058],
    [0.24, 0.02, 0.059],
    [0.56, 0.016, 0.067],
    [0.77, 0.025, 0.069],
    [0.83, 0.05, 0.054],
  ]
  for (let i = 1; i < curve.length; i++) {
    const [z, y, r] = curve[i - 1],
      [Z, Y, R] = curve[i]
    const top = i < 3 || i > 7 ? red : i === 3 || i === 7 ? wool : 0x29414a
    sh.quad([-r, y, z], [-R, Y, Z], [R, Y, Z], [r, y, z], top)
    sh.quad([-r, y - 0.02, z], [r, y - 0.02, z], [R, Y - 0.02, Z], [-R, Y - 0.02, Z], boot)
    for (const k of [-1, 1]) {
      const a: Point = [r * k, y, z],
        b: Point = [R * k, Y, Z]
      sh.tube(a, b, 0.009, 0.009, 0x383448, 5)
    }
  }
  sh.box([0, 0.053, -0.03], [0.118, 0.058, 0.4], boot).box(
    [0, 0.103, 0.137],
    [0.091, 0.095, 0.08],
    0x606477,
  )
  sh.box([0, 0.087, -0.217], [0.123, 0.049, 0.07], red)
  return sh
}
function bootShape(sign: number) {
  const sh = new Shape(true)
  sh.profile(
    [0, 0.111, -0.048],
    [
      [-0.047, 0.077, 0.165],
      [0.035, 0.077, 0.154],
      [0.078, 0.074, 0.084, 0, 0.03],
      [0.205, 0.086, 0.081, 0, 0.006],
    ],
    boot,
  )
  for (const y of [0.166, 0.236, 0.291]) sh.box([0.032 * sign, y, -0.08], [0.114, 0.022, 0.082], 0xe36524)
  sh.box([0, 0.077, -0.021], [0.132, 0.034, 0.339], ink)
  sh.box([0, 0.096, 0.119], [0.087, 0.037, 0.034], seam)
  return sh
}

function jacket() {
  const sh = new Shape(true)
  sh.profile(
    [0, 0, 0],
    [
      [-0.105, 0.22, 0.156],
      [-0.055, 0.242, 0.178],
      [0.06, 0.234, 0.167],
      [0.135, 0.231, 0.146],
      [0.32, 0.266, 0.18],
      [0.454, 0.283, 0.167],
      [0.521, 0.18, 0.116],
    ],
    coat,
    14,
  )
  sh.profile(
    [0, 0, 0],
    [
      [-0.081, 0.24, 0.176],
      [-0.057, 0.247, 0.182],
      [-0.034, 0.24, 0.177],
    ],
    red,
    14,
  )
  // A folded hood, ribbed collar and storm flap
  sh.ball([0, 0.451, 0.076], [0.251, 0.156, 0.176], red, 12)
  sh.profile(
    [0, 0.49, 0.021],
    [
      [-0.016, 0.213, 0.175],
      [0.049, 0.225, 0.197],
      [0.115, 0.187, 0.155],
    ],
    orange,
    13,
  )
  for (const sign of [-1, 1]) {
    sh.tube([sign * 0.162, 0.043, -0.124], [sign * 0.177, 0.478, -0.126], 0.034, 0.038, ink)
    sh.tube([sign * 0.177, 0.478, -0.126], [sign * 0.17, 0.492, 0.105], 0.04, 0.043, ink)
    sh.tube([sign * 0.164, -0.012, 0.113], [sign * 0.178, 0.142, 0.224], 0.024, 0.022, ink)
    sh.box([sign * 0.153, 0.24, 0.198], [0.046, 0.126, 0.078], ink)
  }
  sh.profile(
    [0, 0, 0.19],
    [
      [0.012, 0.109, 0.067],
      [0.054, 0.166, 0.117],
      [0.286, 0.172, 0.117],
      [0.379, 0.152, 0.103],
      [0.409, 0.123, 0.071],
    ],
    pack,
  )
  sh.profile(
    [0, 0, 0.194],
    [
      [0.308, 0.176, 0.12],
      [0.383, 0.155, 0.105],
      [0.411, 0.123, 0.073],
    ],
    0x356273,
  )
  sh.box([0, 0.152, 0.293], [0.235, 0.169, 0.044], 0x224957)
  sh.box([0, 0.225, 0.321], [0.195, 0.012, 0.008], ink)
  sh.box([0.073, 0.203, 0.329], [0.012, 0.043, 0.011], scarf)
  for (const sign of [-1, 1]) {
    sh.box([sign * 0.099, 0.297, 0.301], [0.025, 0.134, 0.018], ink)
    sh.box([sign * 0.099, 0.269, 0.311], [0.032, 0.028, 0.011], 0x91a3a5)
    sh.box([sign * 0.014, 0.353, 0.308], [0.012, 0.051, 0.012], wool, 0, 0, sign * 0.63)
  }
  return sh
}
function head(walking = false) {
  const sh = new Shape(true)
  if (walking) winterFace(sh, 0.089, -0.012, -1, ink)
  else {
    sh.ball([0, 0.093, -0.024], [0.132, 0.159, 0.136], ink, 16, 9)
    // Gold mirror and dark goggle frame
    sh.ball([0, 0.099, -0.116], [0.163, 0.091, 0.092], ink, 14, 6)
    sh.ball([0, 0.107, -0.133], [0.151, 0.069, 0.084], 0xed6722, 14, 6)
    sh.profile(
      [0, 0.105, 0],
      [
        [-0.026, 0.155, 0.153],
        [0.036, 0.153, 0.158],
      ],
      boot,
      16,
    )
    sh.box([0, 0.112, 0.157], [0.076, 0.032, 0.018], 0xd44a25)
  }
  // A striped wool hat with turned-up brim
  sh.profile(
    [0, 0.2, 0],
    [
      [-0.046, 0.151, 0.159],
      [-0.024, 0.173, 0.181],
      [0.064, 0.158, 0.163],
      [0.119, 0.114, 0.116, 0, 0.019],
      [0.156, 0.035, 0.053, 0, 0.029],
    ],
    wool,
    16,
  )
  sh.profile(
    [0, 0.2, 0],
    [
      [-0.04, 0.172, 0.18],
      [0.017, 0.177, 0.181],
    ],
    ink,
    16,
  )
  sh.profile(
    [0, 0.2, 0],
    [
      [0.019, 0.176, 0.18],
      [0.04, 0.17, 0.178],
    ],
    red,
    16,
  )
  sh.ball([0, 0.372, 0.038], [0.067, 0.065, 0.069], red, 10, 5)
  return sh
}
function sleeve() {
  return new Shape(true)
    .profile(
      [0, 0, 0],
      [
        [0, 0.079, 0.085],
        [0.085, 0.106, 0.116],
        [0.19, 0.103, 0.105],
        [0.26, 0.084, 0.09],
        [0.34, 0.088, 0.082],
      ],
      coat,
    )
    .tube([0, 0.114, 0], [0, 0.19, 0], 0.115, 0.115, wool, 10)
    .tube([0, 0.186, 0], [0, 0.208, 0], 0.111, 0.109, red, 10)
    .ball([0, 0, 0], [0.093, 0.106, 0.106], coat)
}
function forearm() {
  return new Shape(true)
    .profile(
      [0, 0, 0],
      [
        [0, 0.09, 0.09],
        [0.075, 0.105, 0.099],
        [0.212, 0.08, 0.079],
        [0.27, 0.073, 0.069],
      ],
      red,
    )
    .ball([0, 0, 0], [0.089, 0.09, 0.087], red)
    .tube([0, 0.217, 0], [0, 0.262, 0], 0.087, 0.079, ink)
}
function pole() {
  return new Shape(true)
    .tube([0, -0.074, 0], [0, 0.139, 0], 0.022, 0.022, boot)
    .tube([0, 0.1, 0], [0, 1.17, 0], 0.011, 0.007, 0x333b4c)
    .tube([0, 0.18, 0], [0, 0.44, 0], 0.012, 0.012, red)
    .tube([0, 0.985, 0], [0, 1.063, 0], 0.009, 0.01, scarf)
    .tube([0, 1.095, 0], [0, 1.109, 0], 0.057, 0.057, ink)
}
const leg = () =>
  new Shape(true)
    .profile(
      [0, 0, 0],
      [
        [0, 0.101, 0.114],
        [0.162, 0.112, 0.127],
        [0.34, 0.095, 0.103],
        [0.46, 0.079, 0.095],
      ],
      pants,
    )
    .ball([0, 0.428, 0], [0.096, 0.102, 0.105], pants)
const cuff = () =>
  new Shape(true)
    .profile(
      [0, 0, 0],
      [
        [0, 0.09, 0.098],
        [0.175, 0.085, 0.096],
        [0.28, 0.101, 0.099],
        [0.316, 0.098, 0.103],
      ],
      seam,
    )
    .tube([0, 0.27, 0], [0, 0.321, 0], 0.111, 0.108, ink, 10)

function limb(obj: T.Object3D, a: T.Vector3, b: T.Vector3, length: number) {
  const d = b.clone().sub(a)
  obj.position.copy(a)
  obj.scale.y = d.length() / length
  obj.quaternion.setFromUnitVectors(up, d.normalize())
}
function side(sign: number, mat: T.Material, root: T.Group) {
  const skiMesh = ski().mesh(mat),
    shoe = bootShape(sign).mesh(mat),
    thigh = leg().mesh(mat),
    shin = cuff().mesh(mat)
  const upper = sleeve().mesh(mat),
    lower = forearm().mesh(mat),
    stick = pole().mesh(mat)
  const glove = new Shape(true)
    .ball([0, 0, 0], [0.074, 0.094, 0.087], ink)
    .ball([-sign * 0.045, 0.021, -0.046], [0.047, 0.053, 0.044], boot)
    .mesh(mat)
  root.add(skiMesh, shoe, thigh, shin, upper, lower, stick, glove)
  return { sign, skiMesh, shoe, thigh, shin, upper, lower, stick, glove }
}
export class Rider extends T.Group {
  private gear: ReturnType<typeof side>[]
  private coat: T.Mesh
  private hips: T.Mesh
  readonly face: T.Mesh
  readonly bare = head(true).geo()
  readonly goggles = head().geo()
  private wrap: T.Mesh
  private tails: T.Mesh[] = []
  constructor(mat: T.Material) {
    super()
    this.gear = [side(-1, mat, this), side(1, mat, this)]
    this.coat = jacket().mesh(mat)
    this.hips = new Shape(true).ball([0, -0.03, 0.01], [0.21, 0.14, 0.165], pants, 12).mesh(mat)
    this.face = new T.Mesh(this.goggles, mat)
    this.face.layers.enable(1)
    this.wrap = new Shape(true)
      .profile(
        [0, 0, 0],
        [
          [-0.058, 0.199, 0.194],
          [0.028, 0.183, 0.175],
          [0.055, 0.163, 0.155],
        ],
        scarf,
        14,
      )
      .mesh(mat)
    this.add(this.hips, this.coat, this.face, this.wrap)
    for (let i = 0; i < 12; i++) {
      const strip = new Shape(true)
        .box([0, 0.05, 0], [0.126, 0.114, 0.017], i === 10 ? red : scarf)
        .mesh(mat)
      this.tails.push(strip)
      this.add(strip)
    }
  }
  pose(p: Skier, m: Mountain, t: number, idle: boolean) {
    const { sin, abs } = Math
    const turning = p.edge * smooth(0, 8, p.speed),
      pressure = abs(turning)
    const speed = clamp(p.speed / 26)
    const air = smooth(0, 0.24, p.air)
    const yaw = -p.heading - p.skid
    this.position.set(p.x, p.y + 0.016, -p.s)
    this.rotation.set(p.pitch, yaw, p.cross, 'YXZ')
    const cadence = sin(t * 2.9)
    const walking = p.walking,
      sit = p.seated
    const brisk = walking ? smooth(2.62, 4.62, p.speed) : 0
    const cycle = (Math.PI * p.gait) / 0.86
    const walk = walking ? smooth(0, 1.9, p.speed) * (1 - sit) : 0
    const gait = walking
      ? sin(cycle) * walk
      : sin(0.39 * p.distance) * 0.72 + sin(0.156 * p.distance) * 0.28
    const absorb = (0.024 * sin(p.distance * 0.83) + 0.05 * gait) * speed
    const glance = idle
      ? -0.42 + 0.27 * sin(t * 0.47) + 0.09 * cadence
      : -turning * 0.26 +
        0.054 * gait +
        (walking ? 0.11 * sin(0.97 * t) * (1 - walk) + sit * 0.23 * sin(0.61 * t) : 0)
    const crouch = clamp(
      p.tuck * 0.78 +
        speed * 0.36 +
        air * 0.59 +
        pressure * 0.29 +
        p.compression * 0.64 +
        p.push * 0.45 +
        absorb,
    )
    const lean = turning * (0.343 + speed * 0.121)
    const pelvis = vec([
      lean * 0.76,
      0.95 - crouch * 0.258 - pressure * 0.061 + cadence * 0.013,
      0.057 + crouch * 0.149,
    ])
    const shoulders = vec([
      lean * 1.19 + 0.014 * gait,
      pelvis.y + 0.475 - crouch * 0.151,
      pelvis.z - 0.169 - crouch * 0.307,
    ])
    if (walking) {
      pelvis.y += -0.022 + 0.024 * walk * Math.cos(cycle * 2)
      pelvis.x += 0.034 * gait
      pelvis.y = mix(pelvis.y, 0.66 + 0.004 * cadence, sit)
      pelvis.z = mix(pelvis.z, 0.014, sit)
      shoulders.y = pelvis.y + 0.491 - sit * 0.021
      shoulders.x += 0.017 * walk * Math.cos(cycle)
      shoulders.z = pelvis.z - 0.057 - 0.055 * brisk - 0.038 * sit
    }
    const spine = shoulders.clone().sub(pelvis)
    this.hips.position.copy(pelvis)
    this.coat.position.copy(pelvis)
    this.coat.quaternion.setFromUnitVectors(up, spine.clone().normalize())
    this.coat.rotateY(turning * 0.21 + 0.034 * cadence + (walking ? -0.123 * gait : 0))
    this.face.geometry = walking || sit ? this.bare : this.goggles
    this.face.position.copy(shoulders).add(vec([0, 0.081, -0.064 - crouch * 0.067]))
    this.face.rotation.set(-p.pitch * 0.49 - 0.015 - crouch * 0.065, glance, -lean * 0.25)
    this.wrap.position.copy(this.face.position)
    let end = this.face.position.clone().add(vec([0.104, 0.01, 0.14]))
    for (let i = 0; i < this.tails.length; i++) {
      const a = (i + 1) / 12,
        k = t * (4 + speed * 15) - a * 5.6
      const next = end
        .clone()
        .add(
          vec([
            0.039 + (0.026 * sin(k) - 0.054 * turning) * a,
            0.022 * sin(k + 0.4) * a + 0.009 * speed - 0.028 * (1 - speed) * a,
            0.066 + 0.024 * speed,
          ]),
        )
      if (walking) {
        // The wool settles against the pack at a standstill.
        const breeze = 0.011 * sin(t * 1.73 - a * 3)
        next.x = end.x + 0.017 + 0.026 * (1 - a) + breeze
        next.y = end.y - 0.062 * smooth(0.08, 0.49, a) + 0.01 * walk * sin(cycle - a * 2)
        next.z = end.z + 0.043 * (1 - a) + 0.012 * walk + breeze * 0.34
      }
      limb(this.tails[i], end, next, 0.1)
      this.tails[i].rotateY(1.35 + a * 0.26 * sin(k))
      end = next
    }
    for (const { sign, thigh, shin, skiMesh, shoe, upper, lower, glove, stick } of this.gear) {
      const outside = turning * sign
      const split = walking ? 0.124 : 0.165 + 0.055 * crouch + 0.11 * p.brake + 0.058 * pressure
      // Flatten the boot's speed over the planted part of each stride.
      // The foot moves back at roughly the body's forward speed.
      const dz = walking
        ? sign * (1 + 0.28 * brisk) * gait * (0.275 + 0.095 * gait * gait + 0.022 * gait ** 4)
        : -outside * 0.164 + sign * (idle ? 0.094 : 0.035 * gait + 0.091 * air)
      const foot = vec([split * sign, 0, dz])
      if (p.grounded) {
        const w = foot.clone().applyQuaternion(this.quaternion).add(this.position)
        const sink = p.powder * (0.036 + 0.016 * pressure + 0.021 * p.landing)
        foot.y = clamp(m.height(w.x, -w.z) + 0.015 - w.y - sink, -0.12, 0.12)
      }
      if (walking) {
        const lift = Math.max(0, -Math.cos(cycle) * sign) * walk
        foot.y = -0.077 + (0.145 + 0.064 * brisk) * lift ** 1.32
        foot.z = mix(foot.z, -0.525 + sign * 0.052, sit)
        foot.x += sit * 0.04 * sign
        // Clip the pair together diagonally on the pack, tips over the shoulder.
        skiMesh.position.copy(pelvis).add(vec([-0.075, 0.226, 0.287 + 0.036 * sign]))
        if (sit) skiMesh.position.lerp(vec([0.89 + 0.074 * sign, 0.773, -0.46]), sit)
        skiMesh.rotation.set((Math.PI / 2) * sign + 0.25 * sit, 0, -0.58 + 0.49 * sit, 'ZXY')
        if (sign < 0) skiMesh.rotateY(Math.PI)
        shoe.position.copy(foot)
        shoe.rotation.set(
          -(0.28 + 0.11 * brisk) * lift + 0.12 * Math.max(0, -sign * gait),
          -0.065 * sign,
          0,
        )
      } else {
        skiMesh.position.copy(foot)
        skiMesh.rotation.set(
          air * (0.105 + sign * 0.055),
          sign * (p.brake * 0.218 + air * 0.087),
          -0.36 * turning,
          'XYZ',
        )
        shoe.position.copy(foot)
        shoe.rotation.copy(skiMesh.rotation)
      }
      const hip = pelvis.clone().add(vec([sign * 0.102, 0, 0]))
      const knee = vec([
        mix(foot.x, hip.x, 0.57) + turning * 0.076,
        foot.y * 0.56 + 0.553 - crouch * 0.103 - outside * 0.048,
        -0.132 - crouch * 0.118 + dz * 0.57,
      ])
      if (walking) {
        knee.z = -0.117 + dz * 0.54 - 0.095 * Math.max(0, -Math.cos(cycle) * sign) * walk
        knee.y += 0.018
        if (sit) knee.lerp(vec([sign * 0.158, 0.615, -0.417]), sit)
      }
      limb(thigh, hip, knee, 0.445)
      limb(shin, knee, foot.clone().add(vec([0, 0.255, -0.03])), 0.318)
      const shoulder = shoulders.clone().add(vec([0.218 * sign, 0, -0.056 * outside]))
      const elbow = shoulder
        .clone()
        .add(
          vec([
            sign * (0.162 + 0.129 * air - 0.081 * p.tuck + 0.03 * speed + 0.066 * pressure),
            -0.261 - crouch * 0.018 + outside * 0.095 + 0.207 * air + sign * 0.027 * gait,
            0.069 + crouch * 0.179 + p.push * 0.068 + outside * 0.067,
          ]),
        )
      const hand = elbow
        .clone()
        .add(
          vec([
            sign * (0.041 - 0.088 * p.tuck + 0.06 * air),
            -0.131 + 0.153 * crouch + outside * 0.083 + 0.025 * cadence,
            -0.225 - 0.074 * pressure + 0.36 * p.push - 0.054 * gait * sign,
          ]),
        )
      if (walking) {
        const swing = sign * gait
        elbow.set(
          shoulder.x + 0.094 * sign,
          shoulder.y - 0.305 + 0.039 * brisk + 0.018 * swing * swing,
          shoulder.z + 0.041 - (0.137 + 0.042 * brisk) * swing,
        )
        hand.set(
          elbow.x + 0.023 * sign,
          elbow.y - 0.234 + 0.073 * brisk + 0.06 * Math.max(0, swing),
          elbow.z - 0.121 - 0.068 * brisk - 0.1 * swing,
        )
      }
      if (sit) {
        elbow.lerp(vec([sign * 0.303, 0.854, -0.174]), sit)
        hand.lerp(vec([sign * 0.133, 0.781 + cadence * 0.006, -0.418]), sit)
      }
      limb(upper, shoulder, elbow, 0.34)
      limb(lower, elbow, hand, 0.259)
      glove.position.copy(hand)
      if (walking) {
        const anchor = pelvis.clone().add(vec([-0.487 + 0.042 * sign, -0.261, 0.357]))
        if (sit) anchor.lerp(vec([0.668 + 0.075 * sign, 1.136, -0.353]), sit)
        limb(
          stick,
          anchor,
          anchor.clone().add(vec([mix(0.58, -0.072, sit), mix(0.85, -0.988, sit), -0.25 * sit])),
          1,
        )
        continue
      }
      const tip = hand
        .clone()
        .add(
          vec([
            sign * (0.132 + 0.23 * air + 0.145 * pressure),
            -0.987 + speed * 0.466 + air * 0.42 + outside * 0.31,
            0.42 + speed * 0.67 + p.push * 0.66 + sign * 0.072 * gait,
          ]).normalize(),
        )
      limb(stick, hand, tip, 1)
    }
  }
}
