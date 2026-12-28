import * as T from 'three'
import { PoseBatch } from './pose-batch'
import type { Light } from './light'
import { Shape, type Point, vec } from './shape'
import { fire } from './stroll'
import { smooth, mix } from './maths'
import { steel } from './lodge'

// A curl of steam drifting out of each mug. Keep the points upright when
// a guest tilts a cup, using just the translation of the model matrix.
export function steam() {
  const phase = Float32Array.from({ length: 54 }, (_, i) => (i % 3 === 0 ? i / 54 : 0))
  return new T.Points(
    new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(phase, 3)),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { time: { value: 0 } },
      vertexShader: `uniform float time; varying float alpha;
      void main(){
        float t=fract(position.x+time*.56);
        vec3 p=vec3(sin(7.*t+time*3.)*.03+t*t*.035,.155+t*.32,.018*cos(6.*t-time));
        gl_Position=projectionMatrix*viewMatrix*vec4(modelMatrix[3].xyz+p,1.);
        gl_PointSize=(16.+t*39.)/max(.32,gl_Position.w);
        alpha=(1.-t)*.15;
      }`,
      fragmentShader: `varying float alpha;void main(){gl_FragColor=vec4(1.,.982,.971,alpha*(1.-smoothstep(.04,.5,length(gl_PointCoord-.5))));}`,
    }),
  )
}
export function mug(l: Light, colour = 0xc83a22) {
  const a = new Shape(true)
  a.profile(
    [0, 0, 0],
    [
      [0.023, 0.057, 0.057],
      [0.04, 0.072, 0.072],
      [0.149, 0.087, 0.087],
    ],
    colour,
    20,
  )
  a.tube([0, 0.139, 0], [0, 0.151, 0], 0.087, 0.089, 0xfff3dc, 24)
  a.tube([0, 0.15, 0], [0, 0.152, 0], 0.081, 0.081, 0x5d301d, 24)
  for (const [x, z] of [
    [0.007, 0.023],
    [0.034, -0.01],
    [-0.023, -0.014],
  ])
    a.box([x, 0.16, z], [0.033, 0.02, 0.029], 0xffefd4, 0.1, x * 12, 0.11)
  for (let i = 0; i < 10; i++) {
    const p = (j: number): Point => [
      0.072 + 0.058 * Math.sin(j * 0.314),
      0.086 + 0.042 * Math.cos(j * 0.314),
      0,
    ]
    a.tube(p(i), p(i + 1), 0.011, 0.011, colour, 6)
  }
  return a.mesh(l.prop)
}

const up = new T.Vector3(0, 1, 0)
function sleeve(mesh: T.Mesh, a: T.Vector3, b: T.Vector3) {
  const axis = b.clone().sub(a)
  mesh.position.copy(a)
  mesh.scale.y = axis.length() / 0.29
  mesh.quaternion.setFromUnitVectors(up, axis.normalize())
}

// Local origin at the seat. A sip has a reach, a pause, a tilt and a
// return. The mitts and sleeves follow the actual cup and its handle.
export class Guest extends T.Group {
  private arms: T.Mesh[] = []
  private hood: T.Mesh
  private cup: T.Mesh
  private curl = steam()
  constructor(
    l: Light,
    coat: number,
    wool: number,
    skin: number,
    private phase: number,
    private terrace = true,
  ) {
    super()
    const a = new Shape(true),
      h = new Shape(true)
    const woolDark = 0x293547
    a.ball([0, 0.116, 0], [0.212, 0.122, 0.15], steel, 12)
    for (const k of [-1, 1]) {
      const foot: Point = [k * 0.151, terrace ? -0.24 : -0.427, 0.417]
      const knee: Point = [0.143 * k, 0.125, 0.353]
      a.tube([k * 0.102, 0.118, 0], knee, 0.119, 0.099, steel)
      a.ball(knee, [0.1, 0.105, 0.106], steel)
      a.tube(knee, foot, 0.096, 0.085, steel)
      a.ball([foot[0], foot[1] - 0.013, 0.478], [0.094, 0.083, 0.167], 0x272535)
      a.box([foot[0], foot[1] - 0.079, 0.487], [0.16, 0.03, 0.25], 0x181823)
      const arm = new Shape(true)
      arm.tube([0, 0, 0], [0, 0.29, 0], 0.104, 0.084, coat)
      arm.ball([0, 0, 0], [0.101, 0.101, 0.101], coat)
      arm.tube([0, 0.075, 0], [0, 0.112, 0], 0.105, 0.101, wool)
      const fore = new Shape(true)
      fore.tube([0, 0, 0], [0, 0.29, 0], 0.084, 0.062, coat)
      fore.ball([0, 0, 0], [0.082, 0.084, 0.082], coat)
      fore.ball([0, 0.29, 0], [0.064, 0.068, 0.081], woolDark)
      this.arms.push(arm.mesh(l.prop), fore.mesh(l.prop))
    }
    a.profile(
      [0, 0.069, 0],
      [
        [0, 0.22, 0.162],
        [0.08, 0.218, 0.154],
        [0.24, 0.211, 0.162],
        [0.411, 0.241, 0.165, 0, 0.038],
        [0.5, 0.156, 0.12, 0, 0.048],
      ],
      coat,
      14,
    )
    for (const y of [0.21, 0.303, 0.393, 0.48])
      a.tube([-0.158, y, 0.147], [0.158, y, 0.147], 0.009, 0.009, coat, 5)
    a.tube([0, 0.133, 0.158], [0, 0.545, 0.192], 0.009, 0.011, woolDark, 6)
    a.ball([0, 0.491, -0.056], [0.252, 0.155, 0.16], coat)
    a.profile(
      [0, 0.541, 0.056],
      [
        [0, 0.195, 0.173],
        [0.067, 0.202, 0.173],
        [0.104, 0.171, 0.152],
      ],
      wool,
      14,
    )
    h.ball([0, 0.125, 0], [0.145, 0.181, 0.154], skin, 14)
    for (const k of [-1, 1]) {
      h.ball([k * 0.058, 0.12, 0.14], [0.011, 0.014, 0.01], 0x3d251f, 6, 4)
      h.ball([k * 0.148, 0.12, -0.018], [0.028, 0.061, 0.046], woolDark, 7)
    }
    h.ball([0, 0.084, 0.151], [0.023, 0.022, 0.021], skin)
    h.ball([0, 0.05, 0.14], [0.024, 0.005, 0.006], 0x8d4337, 7)
    h.ball([0, 0.238, -0.017], [0.17, 0.172, 0.18], wool, 12)
    h.tube([0, 0.164, -0.012], [0, 0.232, -0.012], 0.178, 0.172, wool, 14)
    h.tube([0, 0.179, -0.012], [0, 0.198, -0.012], 0.179, 0.178, coat, 14)
    h.ball([0, 0.401, -0.041], [0.068, 0.064, 0.064], wool, 9)
    this.hood = h.mesh(l.prop)
    this.cup = mug(l, phase % 2 ? 0xb12e23 : 0x277571)
    this.cup.add(this.curl)
    this.add(a.mesh(l.prop), this.hood, this.cup, ...this.arms)
  }
  update(t: number) {
    const clock = t + this.phase
    const u = clock % (9.6 + (this.phase % 4))
    const sip = smooth(0.1, 1.27, u) * smooth(3.66, 2.45, u)
    const tilt = smooth(1.19, 1.79, u) * smooth(2.62, 2.24, u)
    const idle = Math.sin(clock * 2.07) * (1 - sip)
    this.hood.position.set(0, 0.59 + 0.006 * idle, 0.066)
    this.hood.rotation.set(
      0.141 - 0.23 * tilt + 0.053 * idle,
      (1 - sip) * 0.28 * Math.sin(0.93 * clock),
      -0.06 * idle,
    )
    const hand = this.cup.position
    hand.set(
      mix(0.051 + 0.019 * idle, 0, sip),
      mix(this.terrace ? 0.397 : 0.338, 0.555 + 0.043 * tilt, sip) + 0.004 * idle,
      mix(this.terrace ? 0.489 : 0.351, 0.292, sip),
    )
    this.cup.rotation.x = -0.47 * tilt
    this.curl.material.uniforms.time.value = clock
    for (const [i, k] of [-1, 1].entries()) {
      const shoulder = vec([0.2 * k, 0.482, 0.035])
      const wrist = hand.clone().add(vec([k * 0.104, 0.089, -0.023 * tilt]))
      const elbow = vec([
        k * (0.294 - 0.043 * sip),
        mix(0.225, 0.346, sip),
        mix(this.terrace ? 0.24 : 0.125, 0.195, sip),
      ])
      sleeve(this.arms[2 * i], shoulder, elbow)
      sleeve(this.arms[2 * i + 1], elbow, wrist)
    }
  }
}
export function tableSeat(x: number, k: number): [number, number, number] {
  const angle = x === -20.8 ? 0 : x < -21 ? 1.02 : -1.01
  return [
    x + Math.sin(angle) * k * 0.96,
    0.17 + Math.cos(angle) * k * 0.96,
    angle + (k === 1 ? Math.PI : 0),
  ]
}
export class Terrace extends T.Group {
  private guests: Guest[] = []
  private poses: PoseBatch
  constructor(l: Light) {
    super()
    // Space at the middle table remains free for the player and server.
    for (const [x, z, yaw, coat, hat, skin, phase] of [
      [...tableSeat(-27, -1), 0x235668, 0xefe0ac, 0xa86248, 1],
      [...tableSeat(-27, 1), 0xd06429, 0x552e41, 0xeead7b, 5],
      [...tableSeat(-14, -1), 0xbc3830, 0xffca5c, 0xe6a070, 4],
      [...tableSeat(-14, 1), 0x256473, 0xf3dfbf, 0x9e593b, 9],
      [fire.x - 2.24, fire.z, Math.PI / 2, 0xb55433, 0xf1dfb7, 0xda9168, 2],
      [fire.x - 0.48, fire.z - 2.28, 0.29, 0x385a82, 0xf1ab43, 0x99573f, 6],
    ]) {
      const guest = new Guest(l, coat, hat, skin, phase, z > -2)
      guest.position.set(x, 0.567, z)
      guest.rotation.y = yaw
      this.guests.push(guest)
      this.add(guest)
    }
    this.poses = new PoseBatch(this, this.guests, l.prop)
  }
  update(t: number) {
    for (const guest of this.guests) guest.update(t)
    this.poses.sync()
  }
}
