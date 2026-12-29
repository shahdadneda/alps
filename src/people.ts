import { PoseBatch } from './pose-batch'
import { winterFace } from './face'
import * as T from 'three'
import type { Day } from './day'
import type { Light } from './light'
import type { Whistler } from './whistler'
import { floor, dock, cableX, mid } from './whistler'
import { Shape, color, type Tint } from './shape'
import { clamp, mix, smooth } from './maths'
import { monument } from './stroll'
import { steel, snow } from './lodge'

class Person extends T.Group {
  private cameraPhone?: T.Mesh
  private limbs: T.Object3D[] = []
  private bundle?: T.Object3D
  coverage = 1
  constructor(l: Light, jacket: Tint, hat: Tint, skis = false, apron = false, template?: Person) {
    super()
    if (template) {
      // Instances animate the same joints, but own no render geometry.
      for (const part of template.children) {
        const joint = new T.Object3D()
        joint.position.copy(part.position)
        if (part === template.bundle) this.bundle = joint
        else if (this.children.length) this.limbs.push(joint)
        this.add(joint)
      }
      return
    }
    const coat = new Shape(true)
    coat.profile(
      [0, 0.86, 0],
      [
        [0, 0.233, 0.179],
        [0.08, 0.244, 0.188],
        [0.37, 0.205, 0.17],
        [0.49, 0.245, 0.17],
        [0.59, 0.171, 0.127],
      ],
      jacket,
    )
    // A hood, cinched hem, cap and a narrow pack strap give each coat
    // a readable silhouette from the ski run.
    coat.ball([0, 1.323, -0.105], [0.244, 0.163, 0.158], jacket, 10, 5)
    coat.profile(
      [0, 0.919, 0],
      [
        [0, 0.244, 0.193],
        [0.032, 0.249, 0.196],
      ],
      steel,
    )
    coat.ball([0, 1.827, 0], [0.068, 0.065, 0.068], hat, 7, 4)
    coat.tube([-0.17, 1.065, 0.121], [-0.108, 1.125, 0.168], 0.013, 0.013, steel, 5)
    coat.tube([0.17, 1.065, 0.121], [0.108, 1.125, 0.168], 0.013, 0.013, steel, 5)
    if (skis) coat.ball([0, 1.534, 0], [0.156, 0.181, 0.161], 0xd29369)
    coat.ball([0, 1.666, 0], [0.181, 0.141, 0.184], hat)
    coat.profile(
      [0, 1.605, 0],
      [
        [0, 0.175, 0.179],
        [0.068, 0.182, 0.187],
      ],
      hat,
    )
    if (skis) {
      coat.box([0, 1.529, 0.128], [0.287, 0.082, 0.106], steel)
      coat.box([0, 1.547, 0.188], [0.237, 0.028, 0.027], 0x96babb)
    } else {
      winterFace(coat, 1.537)
      coat.tube([0, 1.62, 0], [0, 1.637, 0], 0.185, 0.186, jacket, 14)
      coat.tube([0, 1.39, 0], [0, 1.421, 0], 0.189, 0.188, 0xf5dfba, 12)
      coat.box([-0.074, 1.283, 0.182], [0.097, 0.252, 0.032], hat, 0, 0, -0.15)
      coat.box([-0.089, 1.192, 0.203], [0.099, 0.03, 0.014], 0xf6e7cc, 0, 0, -0.15)
    }
    coat.profile(
      [0, 1.386, 0],
      [
        [0, 0.172, 0.175],
        [0.077, 0.178, 0.178],
      ],
      hat,
    )
    coat.box([0, 1.141, 0.181], [0.026, 0.43, 0.029], snow)
    if (apron) coat.box([0, 0.993, 0.199], [0.391, 0.61, 0.041], 0x2d5b4f)
    this.add(coat.mesh(l.prop))
    for (const k of [-1, 1]) {
      const arm = new Shape(true)
        .ball([0, 0, 0], [0.098, 0.09, 0.099], jacket, 9, 5)
        .ball([k * 0.068, -0.299, 0.073], [0.094, 0.088, 0.096], jacket, 8, 4)
        .tube([0, 0, 0], [k * 0.068, -0.299, 0.073], 0.097, 0.093, jacket)
        .tube([k * 0.068, -0.299, 0.073], [k * 0.05, -0.522, 0.168], 0.095, 0.066, jacket)
        .tube([k * 0.018, -0.071, 0.017], [k * 0.027, -0.111, 0.027], 0.1, 0.098, hat, 7)
        .ball([k * 0.05, -0.529, 0.169], [0.077, 0.091, 0.08], steel, 6, 4)
        .mesh(l.prop)
      arm.position.set(k * 0.211, 1.327, 0)
      const leg = new Shape(true)
        .tube([0, 0, 0], [0, -0.414, 0.074], 0.121, 0.103, steel)
        .tube([0, -0.414, 0.074], [0, -0.824, 0], 0.111, 0.089, steel)
        .ball([0, -0.847, 0.04], [0.093, 0.095, 0.152], 0x172432, 10, 5)
        .box([0, -0.918, 0.042], [0.15, 0.051, 0.28], 0x162632)
        .tube([0, -0.744, 0.017], [0, -0.805, 0.014], 0.098, 0.094, 0x213040, 8)
      if (skis) leg.box([0, -0.92, 0.051], [0.119, 0.031, 1.64], hat)
      const foot = leg.mesh(l.prop)
      foot.position.set(k * 0.116, 0.95, 0)
      this.limbs.push(arm, foot)
      this.add(arm, foot)
    }
  }
  carrySkis(l: Light, paint: Tint) {
    // Bases together, bindings facing out. The hand grips the waist
    // between the toe and heel pieces. Bent shovels point forwards.
    const a = new Shape(true)
    for (const side of [-1, 1]) {
      const x = side * 0.019
      a.box([x, 0, 0], [0.033, 0.126, 1.72], paint)
      a.box([x, 0.023, 0.928], [0.033, 0.13, 0.157], paint, -0.33)
      a.box([x, 0.065, 1.027], [0.033, 0.122, 0.071], paint, -0.71)
      a.box([x, 0.019, -0.89], [0.033, 0.128, 0.084], paint, 0.39)
      for (const z of [-0.736, 0.616, 0.689]) a.box([x, 0, z], [0.035, 0.128, 0.044], snow)
      for (const z of [-0.238, 0.219]) {
        a.box([x + side * 0.032, 0, z], [0.04, 0.088, 0.191], 0x182739)
        a.box([x + side * 0.063, 0, z], [0.042, 0.084, 0.087], 0x525e68)
        a.box([x + side * 0.086, 0.013, z], [0.015, 0.051, 0.041], 0xe9e4d1)
      }
      a.tube([x, -0.078, -0.604], [x, -0.078, 0.628], 0.012, 0.011, 0x9cafbf, 6)
      a.tube([x, -0.078, 0.51], [x, -0.078, 0.658], 0.023, 0.024, steel, 6)
      a.tube([x, -0.078, -0.49], [x, -0.078, -0.47], 0.041, 0.044, steel, 6)
    }
    this.bundle = a.mesh(l.prop)
    this.add(this.bundle)
  }
  bringCamera(l: Light) {
    const phone = new Shape(true)
    phone.box([0, 0, 0], [0.247, 0.142, 0.031], 0x1d232d)
    phone.box([0, 0, -0.018], [0.226, 0.119, 0.007], 0x90d8ed)
    phone.box([-0.076, 0.027, 0.02], [0.064, 0.062, 0.018], 0x44515d)
    phone.ball([-0.084, 0.034, 0.034], [0.018, 0.018, 0.012], 0x111f32, 8, 4)
    this.cameraPhone = phone.mesh(l.prop)
    this.add(this.cameraPhone)
  }
  photograph(amount: number, shutter: number) {
    const phone = this.cameraPhone!
    phone.visible = amount > 0.04
    if (!phone.visible) return
    for (const [i, arm] of [this.limbs[0], this.limbs[2]].entries()) {
      arm.rotation.order = 'YXZ'
      arm.rotation.x = mix(arm.rotation.x, -1.561 + shutter * 0.041, amount)
      arm.rotation.y = (i === 0 ? 1 : -1) * 0.278 * amount
      arm.rotation.z *= 1 - amount
    }
    const angle = amount * 1.561 - shutter * 0.041
    phone.position.set(
      0,
      1.33 - 0.53 * Math.cos(angle) + 0.166 * Math.sin(angle),
      0.18 + 0.36 * Math.sin(angle),
    )
    phone.rotation.x = angle - 1.561
  }
  act(x: number, y: number, z: number, angle: number, walk = 0, wave = 0, carry = 0) {
    this.position.set(x, y - 0.097 * walk * walk, z)
    this.rotation.y = angle
    for (let i = 0; i < 2; i++) {
      const arm = this.limbs[i * 2]
      arm.rotation.y = 0
      arm.rotation.x = (i ? -0.5 : 0.5) * walk - carry * 1.03
      arm.rotation.z = i ? wave * 2.59 : 0.072
      this.limbs[i * 2 + 1].rotation.x = (i ? 1 : -1) * walk * 0.475
    }
    if (this.bundle) {
      const arm = this.limbs[2]
      arm.rotation.x = -0.17 - 0.096 * walk
      arm.rotation.z = 0.235
      this.bundle.position.set(0.402, 0.864 + 0.031 * walk, 0.218 + 0.049 * walk)
      this.bundle.rotation.x = -0.151 - 0.061 * walk
    }
  }
}
// Paused pairs regroup at the sides of the bigger bowls. Their skis run
// across the fall line. They have no influence on the player's steering.
export class Lookouts extends T.Group {
  private groups: { s: number; person: Person; x: number; y: number; angle: number }[] = []
  constructor(m: Whistler, l: Light) {
    super()
    const colours = [0xe95823, 0x154e79, 0x276955, 0xd9a414, 0x9e374c, 0x534a88]
    for (const [i, [s, offset]] of [
      [27, -11.8],
      [295, 16.9],
      [721, 17.2],
      [942, -17.7],
      [1355, -17.3],
      [1692, 17.06],
      [1970, -15.04],
      [2338, -18.3],
      [2530, 17.2],
      [2975, -15.7],
    ].entries()) {
      const centre = m.line(s) + offset
      const angle = offset < 0 ? 1.41 : -1.67
      for (let j = 0; j < (i % 3 === 1 ? 3 : 2); j++) {
        const x = centre + (j - 1) * 2.13,
          at = s + 0.46 * Math.sin(i * 2 + j * 4)
        const skier = new Person(l, colours[(i + j * 3) % 6], [0xffca68, 0xa4c9e2, 0xeeb298][j], true)
        skier.scale.setScalar(0.88 + 0.064 * ((i + j) % 3))
        const facing = angle + (j === 0 && i % 3 !== 0 ? Math.PI : 0)
        const dx = 0.5 * Math.sin(facing),
          ds = -0.5 * Math.cos(facing)
        const pitch = Math.atan(m.height(x + dx, at + ds) - m.height(x - dx, at - ds))
        skier.rotation.order = 'YXZ'
        skier.rotation.x = -pitch
        this.groups.push({
          s: at,
          person: skier,
          x,
          y: m.height(x, at),
          angle: facing,
        })
        this.add(skier)
      }
    }
    // A pair of guests at the steps, clear of through skiers and the cable.
    for (const side of [-1, 1]) {
      const person = new Person(l, side < 0 ? 0x247683 : 0xffac3e, 0xffe4b1, true)
      const x = cableX(mid.s) - 5.85 + side * 0.74
      const s = mid.s - 12.25 + side * 0.65
      this.groups.push({ s, person, x, y: m.height(x, s), angle: -side * 1.82 })
      this.add(person)
    }
  }
  update(s: number, t: number) {
    for (const [i, group] of this.groups.entries()) {
      const { s: at, x, y, angle } = group
      const person = group.person
      person.visible = Math.abs(s - at) < 195
      if (!person.visible) continue
      const wave =
        i % 4 === 0
          ? smooth(21, 5, at - s) * smooth(-15, -4, at - s) * (0.73 + 0.104 * Math.sin(6.38 * t))
          : 0
      person.act(
        x,
        y,
        -at,
        angle + 0.025 * Math.sin(t * 1.71 + i),
        0,
        wave,
        0.33 + 0.161 * Math.sin(t * 0.98 + i),
      )
    }
  }
}

// The crossing over Expressway is short. Let two real lines diverge
// under the cabin so a rider can recognize the right turn at ski level.
export class Carvers extends T.Group {
  private skiers: Person[] = []
  private trails: T.Mesh[] = []
  constructor(
    l: Light,
    private m: Whistler,
  ) {
    super()
    for (let k = 0; k < 2; k++) {
      const guest = new Person(l, k ? 0x1c7297 : 0xa33138, 0xf8c654, true)
      this.skiers.push(guest)
      this.add(guest)
      const tracks = new Shape(true)
      for (let s = 1670; s < 1880; s++) {
        for (const off of [-0.195, 0.195]) {
          const at = (s: number, side: number): [number, number, number] => {
            const x = this.path(k, s) + off + side * 0.122
            return [x, m.height(x, s) + 0.044, -s]
          }
          tracks.quad(at(s, -1), at(s, 1), at(s + 1, 1), at(s + 1, -1), 0x91adc7)
        }
      }
      const ribbon = tracks.mesh(
        new T.MeshBasicMaterial({
          color: 0x547da7,
          transparent: true,
          opacity: 0.41,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetUnits: -2,
        }),
        false,
      )
      this.trails.push(ribbon)
      this.add(ribbon)
    }
  }
  private path(k: number, s: number) {
    return this.m.line(s) + (k ? this.m.branch(s) + 4 : -4) + Math.sin(0.092 * s + 2 * k) * 3.68
  }
  update(day: Day) {
    this.visible = day.phase === 'ride' && day.clock >= day.trip.crossing && day.clock < day.trip.approach
    if (!this.visible) return
    this.skiers.forEach((guest, k) => {
      const s = 1731 + 14.5 * k + (day.clock - day.trip.crossing) * 16.8
      const x = this.path(k, s)
      const turn = Math.atan((this.path(k, s + 1) - this.path(k, s - 1)) * 0.5)
      guest.act(x, this.m.height(x, s), -s, Math.PI - turn, 0, 0, 0.66)
      guest.rotation.set(0.295, Math.PI - turn, -0.17 * Math.sin(0.092 * s + 2 * k), 'YXZ')
      const i = Math.floor(s) - 1670
      this.trails[k].geometry.setDrawRange(Math.max(0, i - 70) * 12, Math.min(70, i) * 12)
    })
  }
}

// Friends taking turns in front of the rings. Link the gesture to the
// actual approach and framing of the phone, with no full-screen flash.
export function pictureTime(t: number, group: number) {
  const clock = (t + group * 27 + 10) % 54
  const pose = smooth(16.8, 17.68, clock) * smooth(23.7, 22.91, clock)
  return { clock, pose }
}
class Photographs extends T.Group {
  private parties: Person[][] = []
  private poses: PoseBatch
  constructor(l: Light) {
    super()
    for (const coats of [
      [0x296892, 0xd0422e, 0xf1a124],
      [0x94445e, 0x138375],
    ]) {
      const group = coats.map((color, i) => new Person(l, color, [0xffbe4c, 0xf8e3c9, 0x783e55][i]))
      group[0].bringCamera(l)
      if (group[2]) group[2].scale.setScalar(0.88)
      this.add(...group)
      this.parties.push(group)
    }
    this.poses = new PoseBatch(this, this.parties.flat(), l.prop)
  }
  update(day: Day, t: number) {
    for (let group = 0; group < this.parties.length; group++) {
      const { clock, pose } = pictureTime(t, group)
      const party = this.parties[group],
        direction = group ? 1 : -1
      const aimX = monument.x + direction * 1.1
      const subjectZ = dock - monument.s - 2
      for (let i = 0; i < party.length; i++) {
        const person = party[i],
          photo = i === 0
        const q = clock - i * 0.44
        const depart = photo ? 24.51 : 25.08
        const arrive = photo ? 14.66 : 15.8
        const travel = smooth(1, arrive, q) * smooth(depart + 15.7, depart, q)
        const startX = group ? -14.7 + i * 1.14 : -26.5 + i * 1.37
        const startZ = 5.7 + 1.42 * Math.sin(i * 4 + group)
        const destX = photo ? aimX : monument.x + (group ? -0.28 : (i - 1.5) * 1.43)
        const endZ = subjectZ - (photo ? 6.4 : i * 0.17)
        const arc = photo ? direction * 1.93 : (i - 1.42) * 1.61
        let x = mix(startX, destX, travel) + arc * Math.sin(travel * Math.PI)
        const z = mix(startZ, endZ, travel)
        const dx = x - day.player.x
        x += (dx > 0 ? 1 : -1) * 0.86 * smooth(1.42, 0.04, Math.hypot(dx, dock - z - day.player.s))
        const path = Math.atan2(destX - startX + arc * Math.PI * Math.cos(travel * Math.PI), endZ - startZ)
        const aim = photo ? Math.atan2(monument.x - aimX, 6.4) : Math.atan2(aimX - destX, -6.4)
        const blend = (a: number, b: number, w: number) =>
          a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * w
        const toward = blend(path, aim, smooth(arrive - 0.42, arrive + 0.76, q))
        const back = blend(toward, path + Math.PI, smooth(depart - 1, depart + 0.37, q))
        const yaw = blend(
          back,
          photo ? 1.22 : -1.82,
          1 - smooth(-0.76, 1.59, q) * smooth(depart + 16.7, depart + 15.3, q),
        )
        const gait = Math.sin(125 * travel + i) * 0.78 * smooth(0, 0.16, travel) * smooth(1, 0.83, travel)
        person.act(x, 0, z, yaw, gait, photo ? 0 : pose * (0.85 + 0.11 * Math.sin(t * 6 + i)), 0)
        if (photo) {
          const snap = Math.max(0, 1 - 7 * Math.min(Math.abs(q - 19.28), Math.abs(q - 21.51)))
          person.photograph(smooth(16.3, 17.4, q) * smooth(23.36, 22.7, q), snap)
        }
      }
    }
    this.poses.sync()
  }
}

// One draw per moving part and outfit type, independent of crowd size.
// The light and eye see different subsets. Only the colour pass needs dyes.
class VisitorBatch extends T.Group {
  private template: Person
  private guests: { rig: Person; coat: T.Color; hat: T.Color; gear: T.Color }[] = []
  private parts: T.InstancedMesh[][] = []
  private hats: T.InstancedBufferAttribute
  private equipment: T.InstancedBufferAttribute
  private coats: T.InstancedBufferAttribute
  private bounds = new T.Sphere(new T.Vector3(), 1.58)
  constructor(
    private light: Light,
    skis: boolean,
    capacity: number,
    carrier = false,
  ) {
    super()
    this.template = new Person(light, [-1, 0, 0], [0, -1, 0], skis)
    if (carrier) this.template.carrySkis(light, [0, 0, -1])
    this.hats = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(
      T.DynamicDrawUsage,
    )
    this.equipment = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(
      T.DynamicDrawUsage,
    )
    this.coats = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(
      T.DynamicDrawUsage,
    )
    for (const layer of [0, 1]) {
      const parts = this.template.children.map((part) => {
        const shape = (part as T.Mesh).geometry
        const mesh = new T.InstancedMesh(shape, light.crowd, capacity)
        if (layer === 0) {
          shape.setAttribute('wool', this.hats)
          shape.setAttribute('equipment', this.equipment)
          mesh.instanceColor = this.coats
        }
        mesh.layers.set(layer)
        mesh.frustumCulled = false
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
        return mesh
      })
      this.add(...parts)
      this.parts.push(parts)
    }
  }
  guest(jacket: number, hat: number, gear = 0) {
    const rig = new Person(this.light, jacket, hat, false, false, this.template)
    this.guests.push({
      rig,
      coat: new T.Color(...color(jacket)),
      hat: new T.Color(...color(hat)),
      gear: new T.Color(...color(gear)),
    })
    return rig
  }
  update(passes: readonly T.Frustum[]) {
    for (const parts of this.parts) for (const part of parts) part.count = 0
    for (const { rig, coat, hat, gear } of this.guests) {
      if (!rig.visible) continue
      const { x, y, z } = rig.position
      this.bounds.center.set(x, y + floor + 0.91, z - dock)
      let ready = false
      for (let i = 0; i < passes.length; i++) {
        if ((i === 0 && rig.coverage === 0) || !passes[i].intersectsSphere(this.bounds)) continue
        if (!ready) rig.updateMatrixWorld(true)
        ready = true
        const parts = this.parts[i]
        const n = parts[0].count
        if (i === 0) {
          this.coats.setXYZ(n, coat.r, coat.g, coat.b)
          this.hats.setXYZW(n, hat.r, hat.g, hat.b, rig.coverage)
          this.equipment.setXYZ(n, gear.r, gear.g, gear.b)
        }
        for (let j = 0; j < parts.length; j++)
          parts[j].setMatrixAt(parts[j].count++, rig.children[j].matrixWorld)
      }
    }
    this.equipment.needsUpdate = this.hats.needsUpdate = this.coats.needsUpdate = true
    for (const parts of this.parts)
      for (const part of parts) part.instanceMatrix.needsUpdate = part.count > 0
  }
}

export class People extends T.Group {
  private batches: VisitorBatch[]
  private photos: Photographs
  private visitors: Person[] = []
  get walkers() {
    return this.visitors
  }
  constructor(
    l: Light,
    private m: Whistler,
  ) {
    super()
    this.photos = new Photographs(l)
    this.add(this.photos)
    const clothes = [
      0x3a778e, 0x2b7781, 0x766991, 0x608087, 0x874156, 0x126781, 0x396b86, 0xb28939, 0xa44850, 0x437b68,
      0x575899, 0x575171, 0x2a7388, 0x5b8176, 0x724153, 0x58859c, 0xc25529, 0x19776d, 0x284d7e, 0x764571,
      0xb23834, 0x166a85, 0xdca143, 0x405478, 0x3d8266, 0x82414d, 0xcf6031, 0x265c6e, 0xe0922c, 0x645174,
      0x287d87, 0xa6412d,
    ]
    this.batches = [
      new VisitorBatch(l, false, clothes.length),
      new VisitorBatch(l, true, clothes.length),
      new VisitorBatch(l, false, clothes.length, true),
    ]
    this.add(...this.batches)
    const carriers = new Map([
      [13, 0xe2551e],
      [16, 0x1a406a],
      [30, 0xfa5b24],
      [31, 0x297e97],
    ])
    clothes.forEach((jacket, i) => {
      const hat = [0xe4bf67, 0xf9e7d3, 0x83b3c0, 0x393b5b][i % 4]
      const skis = (i >= 5 && i <= 10) || (i >= 20 && i <= 23)
      const gear = carriers.get(i)
      const individual = i === 4
      const person = individual
        ? new Person(l, jacket, hat, false, true)
        : this.batches[gear !== undefined ? 2 : +skis].guest(jacket, hat, gear)
      if ((i >= 7 && i <= 10) || i === 21 || i === 22) person.scale.setScalar(0.75)
      else if (i >= 16) person.scale.setScalar(0.89 + (i % 4) * 0.048)
      if (individual) this.add(person)
      this.visitors.push(person)
    })
    const fence = new Shape(true)
    let prev: [number, number, number] | undefined
    for (let i = 0; i <= 11; i++) {
      const s = 3180 + i * 9,
        x = -31,
        y = m.height(x, s) - floor
      const point: [number, number, number] = [x, y + 0.96, dock - s]
      fence.box([x, y + 0.62, dock - s], [0.144, 1.38, 0.141], 0xbf3825)
      if (prev) fence.tube(prev, point, 0.034, 0.034, 0xe44f24)
      prev = point
    }
    this.add(fence.mesh(l.prop))
  }
  update(day: Day, t: number, passes: readonly T.Frustum[], camera: T.PerspectiveCamera) {
    const v = this.visitors,
      sin = Math.sin
    this.photos.update(day, t)
    const boarding = day.phase === 'ride' && day.trip.lane === -1 ? day.clock : 1.8
    const up = smooth(0, 0.68, boarding),
      away = smooth(0.98, 2.35, boarding)
    const wave = away * (0.84 + 0.143 * sin(t * 4))
    v[0].act(
      21.96 + 0.747 * up - away * 1.46,
      1.3,
      6.01 + 0.71 * up - 0.23 * away,
      1.33 - away * 0.7,
      (1 - away) * Math.sin(6.2 * boarding) * 0.58,
      wave,
      (1 - away) * (1.22 + 0.147 * Math.sin(5 * boarding)),
    )
    const pair = 0.5 + 0.5 * sin(t * 0.28)
    v[1].act(-10 + pair * 2, 0, 0.5, Math.PI - 0.54 * pair, 0, 0.42 + 0.26 * sin(1.9 * t))
    v[2].act(-8.61, 0.01, 1.17, -2.56 + 0.27 * pair, 0, 0, 0.5)
    const q = (t % 24) / 24,
      d = smooth(0.04, 0.44, q) * smooth(0.98, 0.57, q)
    v[3].act(
      -0.78 + 2.29 * d,
      0,
      -10.07 + 5.37 * d,
      q < 0.47 ? 0.74 : 3.89,
      d > 0.02 && d < 0.99 ? sin(t * 6.4) : 0,
      0,
      0.71,
    )
    const u = day.phase === 'cafe' ? day.clock : 0
    const progress = smooth(0, 2.7, u) * smooth(7.5, 4.07, u)
    v[4].act(
      -25.09 + 3.43 * progress,
      0.227,
      0.65,
      1.61 + Math.PI * smooth(3.46, 4.12, u),
      progress > 0.034 && progress < 0.99 ? sin(u * 6.33) : 0,
      0,
      smooth(3.7, 3.15, u),
    )
    // A visitor carves from the finish to the rack, returning out of frame.
    const k = (day.phase === 'cafe' ? day.clock + 2.6 : t) % 24
    const incoming = smooth(0.8, 13.6, k)
    const z = 112 * (1 - incoming) ** 1.54 + 2.69
    const x = -14 - 1 * incoming + 4.2 * sin(12 * incoming) * (1 - incoming)
    const at = dock - z
    v[5].act(
      x,
      this.m.height(x, at) - floor,
      z,
      Math.PI + 0.34 * Math.cos(incoming * 12) + smooth(10, 15, k) * 1.35,
      0,
      0,
      0.5,
    )
    for (let i = 6; i <= 10; i++) {
      const n = (t * 4.4 - i * 6 + 457) % 92
      const s = 3174 + n,
        x = -41 + 3 * sin(n * 0.117)
      v[i].act(x, this.m.height(x, s) - floor, dock - s, Math.PI - 0.39 * Math.cos(n * 0.117), 0, 0, 0.6)
    }
    // Two lanes along the Stroll, joined by round turns by the bear
    // and bakery. Even spacing keeps skis clear of oncoming guests.
    const radius = 0.815,
      leg = 22.54,
      half = leg + Math.PI * radius
    for (let j = 11; j <= 15; j++) {
      const along = (1.49 * t + ((j - 11) * 2 * half) / 5) % (2 * half)
      const side = along < half ? 1 : -1
      const u = along % half,
        angle = Math.max(0, (u - leg) / radius)
      const z = (side > 0 ? -27 : -27 + leg) + side * (Math.min(u, leg) + radius * sin(angle))
      const bend = smooth(8, 17, -z)
      const centre = 3.045 - 0.72 * bend
      let x = centre + side * radius * Math.cos(angle)
      const room = smooth(1.95, 0.26, Math.hypot(x - day.player.x, dock - z - day.player.s))
      x += side * (0.61 - 0.385 * bend) * room * Math.cos(angle)
      const facing = (side > 0 ? 0 : Math.PI) - angle + 0.112 * sin(bend * Math.PI)
      v[j].act(x, 0.083, z, facing, 0.658 * sin(t * 6.65 + j))
    }
    // Keep the centre of the approach clear. A pair heads past the racks,
    // others wait on the lift steps, chat by the terrace, or cross the square.
    for (let j = 0; j < 2; j++) {
      const cycle = t * 0.193 + j * 0.132
      const rate = Math.cos(cycle)
      const x = 3 + 10.9 * sin(cycle)
      const z = 4.28 + j * 1.16 + 0.37 * sin(cycle * 2.14 + j)
      const dx = x - day.player.x
      const sidestep = 0.83 * smooth(1.89, 0.12, Math.hypot(dx, dock - z - day.player.s))
      v[16 + j].act(
        x,
        0,
        z + sidestep * (j ? 1 : -1),
        Math.PI * 0.5 * Math.tanh(rate * 7),
        sin(t * 7.6 + j) * 0.7 * rate,
        0,
        0.1,
      )
      v[18 + j].act(
        13.38 + j * 1.21,
        0,
        3.61 + j * 0.53,
        (j ? -1.82 : 1.128) + 0.14 * sin(t * 1.12 + j),
        0,
        0,
        j ? 0.47 + 0.17 * sin(t * 1.03) : 0.13,
      )
      v[24 + j].act(
        -18.22 - j * 1.28,
        0,
        3.76 + j * 0.47,
        j ? 1.88 : -1.17,
        0,
        0,
        0.49 + 0.15 * sin(t * 1.28 + j),
      )
      v[26 + j].act(20.53 + j * 1.21, 1.3, 4.5 + 0.87 * j, j ? -2.24 : 0.95, 0, 0, 0.33 + 0.13 * sin(t + j))
      const w = t * 0.25 + j * 0.28
      v[28 + j].act(
        -7.4 + j * 1.03,
        0,
        3.7 + 1.12 * sin(w),
        j ? -1.1 : 1.4,
        0,
        j ? 0.41 + 0.12 * sin(t * 1.26) : 0,
        0.23,
      )
    }
    // Cross between the rack and the lift in separate lanes. Cycle
    // distance drives the gait so boots slow naturally before turning.
    for (let j = 0; j < 2; j++) {
      const phase = t * (0.119 + j * 0.013) + j * 2.2 + 0.54
      const rate = Math.cos(phase),
        stride = 13.85 * sin(phase)
      const x = 1.06 + stride
      const z = 7.64 + j * 1.85 + 0.35 * sin(phase * 2.05 + j)
      const gap = z - dock + day.player.s
      const dodge = (j ? 1 : -1) * smooth(2.41, 0.15, Math.hypot(x - day.player.x, gap))
      v[30 + j].act(
        x,
        0,
        z + dodge,
        Math.PI * 0.5 * Math.tanh(rate * 10),
        sin(stride * 4.36 + j) * 0.76 * rate,
      )
    }
    // A ski lesson regroups by the gondola. The slowest child catches
    // up at the bottom, then the instructor turns around to face the line.
    for (let j = 0; j < 4; j++) {
      const u = (t + 44 - j * 2.39) % 44
      const glide = smooth(1.22, 18, u)
      const z = 138 * (1 - glide) ** 1.32 + 10.95 + 1.25 * j
      const x = 17.7 + 1.25 * j + Math.sin(15 * glide + j * 0.32) * (1 - glide) * 3.8
      const turn = j === 0 ? smooth(18.1, 20.2, u) : 0
      const pupil = v[20 + j]
      pupil.visible = u < 41.9
      const exit = smooth(31.6, 41.8, u)
      pupil.act(
        x + (26 - x) * exit,
        this.m.height(x, dock - z) - floor + 1.29 * smooth(0.15, 0.66, exit),
        mix(z, 1.6, exit),
        Math.PI + 0.17 * Math.cos(glide * 15) + turn * (1 - exit) * 3.57 - 0.65 * exit,
        0,
        turn * (1 - exit) * (0.72 + 0.12 * sin(t * 3)),
        0.51,
      )
    }
    // Measure a whole person against the sight line. One opacity for
    // hands, skis and clothing avoids cutting holes through passing guests.
    const eye = camera.position,
      p = day.player
    const dx = p.x - eye.x,
      dz = -p.s - eye.z
    const inverse = 1 / Math.max(0.001, dx * dx + dz * dz)
    for (const guest of v) {
      guest.coverage = 1
      if (!camera.userData.subject) continue
      const { x, y, z } = guest.position
      const X = x - eye.x,
        Z = z - dock - eye.z
      const f = clamp((dx * X + dz * Z) * inverse)
      const dy = mix(eye.y, p.y + 0.94, f) - floor - y
      const distance = Math.hypot(X - f * dx, Z - f * dz, Math.max(0, dy - 1.88, -dy))
      guest.coverage =
        smooth(0.37, 0.71, distance) *
        smooth(0.53, 1.19, Math.hypot(X, Z, Math.max(0, eye.y - floor - y - 1.88)))
    }
    for (const batch of this.batches) batch.update(passes)
  }
}
