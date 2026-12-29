import * as T from 'three'
import { Shape, type Point } from './shape'
import { mix, smooth, clamp } from './maths'
import { type Whistler, cableX, dock, lodgeLift, floor, mid, peakLift, peak } from './whistler'
import type { Light } from './light'
import type { Day } from './day'
import { fromMidstation } from './lift'
import { cabin, ridingCabin } from './cabin'
const steel = 0x263947,
  white = 0xfbf7e6

// The two supports beside Midstation descend to the terminal. Past
// the fork the longer spans climb back above the canopy.
function towerHeight(s: number) {
  if (s === 1506) return 34
  if (s === 1725) return 27
  if (s === 194 || s === 385) return 38
  if (s < 100) return 29
  return s > 1500 && s < 2230 ? 56 : 22
}

export class Gondola extends T.Group {
  private spans: Point[] = []
  private cars: T.InstancedMesh[] = []
  private bounds = new T.Sphere(new T.Vector3(), 2.86)
  private doors: T.Group[]
  private occupied = new T.Group()
  private skis: T.Mesh
  readonly cabinPosition = new T.Vector3()
  private pose = new T.Matrix4()
  constructor(m: Whistler, l: Light) {
    super()
    // The two sheave banks hold each cable level through the open station.
    const atMid = (s: number) => Math.abs(s - mid.s) === mid.halfLength
    const lodgeBack = lodgeLift - 12
    const atLodge = (s: number) => s === lodgeBack || s === lodgeLift
    const anchor = (s: number) => atMid(s) || s === peakLift || atLodge(s) || s === dock
    const route = [
      peakLift,
      lodgeBack,
      lodgeLift,
      ...m.towers,
      mid.s - mid.halfLength,
      mid.s + mid.halfLength,
      dock,
    ].sort((a, b) => a - b)
    this.spans = route.map((s) => {
      if (atMid(s)) return [s, mid.level + mid.cableHeight, 0]
      if (s === peakLift) return [s, m.height(0, peak) + 5.1, 0]
      if (atLodge(s)) return [s, 5.1, 0]
      if (s === dock) return [s, floor + 4.64, 0]
      return [s, m.height(cableX(s), s) + towerHeight(s), 0]
    })
    // Lift the endpoints of spans over convex rolls, preserving station platforms.
    for (let j = 1; j < this.spans.length; j++) {
      const a = this.spans[j - 1],
        b = this.spans[j]
      const span = b[0] - a[0]
      if (anchor(a[0]) && anchor(b[0])) continue
      a[2] = Math.min(6, span * 0.019)
      for (let s = a[0] + 4; s < b[0]; s += 6) {
        const deficit =
          m.height(cableX(s), s) +
          Math.min(
            8,
            4 +
              Math.min(
                dock - s,
                s - peakLift,
                Math.abs(s - lodgeLift),
                Math.abs(s - lodgeBack),
                Math.abs(s - mid.s) - mid.halfLength,
              ) *
                0.083,
          ) -
          this.at(s)
        if (deficit > 0) {
          if (!anchor(a[0])) a[1] += deficit
          if (!anchor(b[0])) b[1] += deficit
        }
      }
    }
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1],
        s = route[i],
        x = cableX(s),
        y = this.at(s)
      const sh = new Shape()
      for (const k of [-1, 1]) {
        let prev: Point = [cableX(a) + k * 2.45, this.at(a), -a]
        for (let j = 1; j <= 16; j++) {
          const z = mix(a, s, j / 16)
          const p: Point = [cableX(z) + k * 2.45, this.at(z), -z]
          sh.tube(prev, p, 0.042, 0.042, steel, 5)
          prev = p
        }
      }
      if (!anchor(s)) {
        const base = m.height(x, s)
        sh.tube([x, base - 0.6, -s], [x, y - 0.18, -s], 0.62, 0.36, 0x465962, 10)
        sh.tube([x, base - 0.37, -s], [x, base + 2.34, -s], 0.797, 0.771, 0xf6a829)
        sh.box([x, y, -s], [6.14, 0.44, 1.1], steel)
        sh.box([x, y + 0.28, -s], [6.18, 0.123, 1.13], 0xeef4ff)
        for (const k of [-1, 1]) {
          sh.tube([x, y - 2.89, -s], [x + k * 2.24, y, -s], 0.16, 0.155, steel)
          sh.box([x + k * 2.45, y + 0.04, -s], [0.69, 0.25, 3.8], 0x4d5a60)
          for (let j = -2; j <= 2; j++) {
            const X = x + k * 2.45
            sh.tube(
              [X - 0.23, y - 0.16, -s + j * 0.72],
              [X + 0.23, y - 0.16, -s + j * 0.72],
              0.233,
              0.233,
              steel,
            )
          }
        }
      }
      this.add(sh.mesh(l.prop))
    }
    const shell = cabin().shell
    for (const layer of [0, 1]) {
      const fleet = new T.InstancedMesh(shell, l.cabin, 64)
      fleet.layers.set(layer)
      fleet.frustumCulled = false
      fleet.instanceMatrix.setUsage(T.DynamicDrawUsage)
      this.cars.push(fleet)
      this.add(fleet)
    }
    this.doors = ridingCabin(l, this.occupied)
    const pair = new Shape()
    for (const k of [-1, 1]) {
      const z = k * 0.111
      pair.box([0, 0, z], [0.059, 1.975, 0.158], 0xec3c1c)
      pair.box([-0.012, 0.561, z], [0.059, 0.201, 0.16], white)
      pair.box([-0.013, -0.1, z], [0.059, 0.21, 0.16], steel)
      pair.box([-0.044, 0.997, z], [0.062, 0.145, 0.147], 0xe83b20, 0, 0, 0.41)
      pair.box([-0.096, -0.01, z], [0.112, 0.167, 0.111], steel)
      pair.box([-0.09, -0.34, z], [0.135, 0.124, 0.115], steel)
    }
    this.skis = pair.mesh(l.prop)
    this.occupied.add(this.skis)
    this.add(this.occupied)
  }
  at(s: number) {
    let i = 1
    while (i < this.spans.length - 1 && s > this.spans[i][0]) i++
    const a = this.spans[i - 1],
      b = this.spans[i],
      u = clamp((s - a[0]) / (b[0] - a[0]))
    return mix(a[1], b[1], u) - 4 * a[2] * u * (1 - u)
  }
  tick(day: Day, time: number, focus: number, passes: readonly T.Frustum[]) {
    const ride = day.phase === 'ride',
      t = day.clock,
      trip = day.trip
    this.occupied.visible = ride
    if (ride) {
      this.cabinPosition.set(cableX(focus) + trip.lane * 2.45, this.at(focus), -focus)
      this.occupied.position.copy(this.cabinPosition)
      const down = trip.lane === 1
      this.occupied.rotation.set(0, down ? Math.PI : 0, Math.sin(time * 2.08) * 0.017)
      // The pair comes up and over the lip, then settles in the basket.
      const loading = down || trip.fromMidstation ? 0 : 1 - smooth(0.02, 0.65, t),
        drop = down || trip.fromMidstation ? 0 : 1 - smooth(0.36, 0.94, t)
      this.skis.position.set(-1.53 - 0.94 * loading, -2.41 + 0.71 * drop, 0.54 - 0.8 * loading)
      this.skis.rotation.z = 0.044 + 0.39 * loading
      const doorTime = down || trip.destination === 'midstation' ? Math.min(t, trip.duration - t) : t
      const gap = 0.62 * (1 - smooth(0.63, 1.37, doorTime))
      for (const [i, d] of this.doors.entries()) {
        d.position.set(-1.373, -2.351, (i * 2 - 1) * (0.366 + gap * 0.822))
        d.scale.z = 1 - gap * 0.49
      }
    }
    const span = dock - peakLift,
      count = 56
    // Both platforms have a car at the doors while the player chooses.
    // The fleet leaves with the occupied car, keeping the two lanes in sync.
    const boarding = day.phase === 'station' || (ride && trip.fromMidstation && t < trip.approach)
    const lead = boarding ? fromMidstation.village.position(ride ? t : 0) - mid.s : 0
    for (const fleet of this.cars) fleet.count = 0
    for (const k of [-1, 1]) {
      for (let i = 0; i < count; i++) {
        const z = boarding
          ? mid.s + k * lead + ((i - Math.floor(count / 2)) * span) / count
          : peakLift + ((time * 5.64 * k + span * 100 + (i * span) / count + (k === 1 ? 26 : 51)) % span)
        if (Math.abs(z - focus) > 750 || (ride && k === trip.lane && Math.abs(z - focus) < 35)) continue
        const x = cableX(z) + k * 2.45,
          y = this.at(z)
        this.bounds.center.set(x, y - 1.97, -z)
        this.pose.makeRotationZ(0.019 * Math.cos(i + time * 1.7))
        this.pose.setPosition(x, y, -z)
        for (let j = 0; j < passes.length; j++) {
          if (!passes[j].intersectsSphere(this.bounds)) continue
          const fleet = this.cars[j]
          fleet.setMatrixAt(fleet.count++, this.pose)
        }
      }
    }
    for (const fleet of this.cars) fleet.instanceMatrix.needsUpdate = fleet.count > 0
  }
}
