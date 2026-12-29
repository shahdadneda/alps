import * as T from 'three'
import { Skier, powderDepth } from './skier'
import { Rider } from './rider'
import { Tracks, Spray } from './snow'
import { peak, type Start, type Whistler } from './whistler'
import type { Day } from './day'
import type { Light } from './light'
import { clamp, mix, smooth } from './maths'

// Staggered starts, friends skiing together, a faster skier coming from the
// summit and a mix of regulars and first-timers below the fork.
function route(start: number, speed: number, side: number, hue: number, glade = false) {
  return { start, speed, side, hue, glade }
}
export const routes = [
  route(-14, 16.9, 1, 0x137598, true),
  route(14, 9.25, -1, 0x167666),
  route(33, 10.3, 1, 0xdf8f18, true),
  route(122, 13.06, -1, 0x934380),
  route(209, 11.03, 1, 0xaf2a4f, true),
  route(316, 12.4, -1, 0x145782),
  route(377, 10.5, 1, 0x147363),
  route(484, 13.34, -1, 0xcb6026, true),
  route(547, 12.98, 1, 0x1c6799),
  route(681, 11.1, -1, 0x85304e, true),
  route(778, 13.6, -1, 0x2e7856),
  route(882, 11.6, 1, 0x275595, true),
  route(938, 11.38, -1, 0xc44859),
  route(1036, 10.89, 1, 0xf48e22, true),
  route(1107, 11.29, -1, 0x506eb2),
  route(1282, 10.44, 1, 0x26756c),
  route(1258, 9.57, -1, 0x983c4c, true),
  route(1329, 12.3, 1, 0x674493),
  route(1468, 10.76, -1, 0x196997),
  route(1512, 10.5, 1, 0xd36b20),
  route(1631, 9.15, -1, 0x9d3d71),
  route(1719, 11.61, 1, 0x276657),
  route(1779, 10.66, -1, 0x20467a),
  route(1884, 8.4, 1, 0xd53645),
]
// Join the same group of skiers at different stages of its descent.
export const trafficTime: Record<Start, number> = { summit: -20, roundhouse: 0, midstation: 73 }
export const retire = 3650
export function place(r: (typeof routes)[number], seconds: number) {
  const s = r.start + r.speed * seconds
  const stop = 3360 + (r.start % 11) * 0.77
  return s < 3320 ? s : stop - (stop - 3320) * Math.exp(-(s - 3320) / (stop - 3320))
}
export function lane(m: Whistler, s: number, i: number) {
  const { side, glade } = routes[i]
  const bias = glade ? m.branch(s) : 0
  const cut = Math.sin((0.067 + 0.0065 * (i % 6)) * s + 2.62 * i) * 3.1 + Math.cos(0.046 * s + i) * 1.49
  // Keep the first turns inside the summit fence, then fan out.
  const wide = s < 0 ? mix(0.4, 1, smooth(peak + 20, peak + 60, s)) : 1 - 0.31 * smooth(5, 28, bias)
  const x = m.line(s) + bias + side * (6.8 + 0.65 * (i % 3) + cut) * wide
  // The lodge and the gondola flank a narrow lane at Roundhouse.
  const passage = smooth(-68, -24, s) * smooth(55, 20, s)
  const through = mix(x, side * (2.14 + 0.18 * (i % 3)), passage)
  const flags = mix(through, side * (3.7 + 1.4 * (i % 3)), smooth(3190, 3275, s))
  const rack = side * (11 + 1.34 * ((i * 7) % 13))
  return mix(flags, rack, smooth(side < 0 ? 3327 : 3303, 3364, s))
}

// Pose one rig in turn, then submit all jackets, skis, poles etc. in
// instanced batches. One geometry set, even in the busiest parts of town.
export class Locals extends T.Group {
  private skiers: { p: Skier; trail: Tracks; color: T.Color }[] = []
  private opacity = new T.InstancedBufferAttribute(new Float32Array(routes.length), 1).setUsage(
    T.DynamicDrawUsage,
  )
  private parts: { joint: T.Mesh; batch: T.InstancedMesh; presence: T.InstancedBufferAttribute }[] = []
  private rig: Rider
  private spray: Spray
  private previous = 0
  private bounds = new T.Sphere(new T.Vector3(), 2.23)
  constructor(
    private m: Whistler,
    l: Light,
  ) {
    super()
    this.rig = new Rider(l.local)
    this.spray = new Spray(l)
    this.add(this.spray)
    for (const r of routes) {
      const trail = new Tracks(l)
      trail.visible = false
      this.add(trail)
      this.skiers.push({
        p: new Skier(m),
        trail,
        color: new T.Color().setHex(r.hue, T.LinearSRGBColorSpace),
      })
    }
    this.rig.traverse((joint) => {
      if (!(joint instanceof T.Mesh)) return
      // The two head shapes use compact independent lists. A skier can
      // take their skis off while their friends are still approaching.
      const heads = joint === this.rig.face
      for (const geometry of heads ? [this.rig.goggles, this.rig.bare] : [joint.geometry]) {
        const batch = new T.InstancedMesh(geometry, l.local, routes.length)
        const presence = heads
          ? new T.InstancedBufferAttribute(new Float32Array(routes.length), 1).setUsage(T.DynamicDrawUsage)
          : this.opacity
        geometry.setAttribute('presence', presence)
        batch.layers.mask = joint.layers.mask
        batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
        batch.frustumCulled = false
        this.parts.push({ joint, batch, presence })
        this.add(batch)
      }
    })
  }
  update(day: Day, t: number, pixels: number, passes: readonly T.Frustum[]) {
    const m = this.m,
      player = day.player
    const dt = clamp(t - this.previous, 0, 0.056)
    this.previous = t
    const active = day.phase === 'run' || day.phase === 'arrival' || day.phase === 'plaza'
    if (!active) {
      if (this.visible) {
        for (const { trail } of this.skiers)
          if (trail.visible) {
            trail.reset()
            trail.visible = false
          }
        this.spray.reset()
      }
      this.visible = false
      return
    }
    this.visible = true
    const time = player.elapsed + day.runoutTime + (player.elapsed > 0 ? trafficTime[day.origin] : 0)
    this.spray.frame(t, pixels)
    let count = 0,
      mask = 0
    for (const { batch } of this.parts) batch.count = 0
    for (const [i, { p, trail, color }] of this.skiers.entries()) {
      const route = routes[i],
        { start, speed } = route
      const approach = start + speed * time
      const s = place(route, time)
      const distance = Math.abs(s - player.s)
      if (distance > 210 || approach > retire) {
        if (trail.visible) {
          trail.reset()
          trail.visible = false
        }
        continue
      }
      if (Math.abs(s - p.s) > 2.5) trail.reset()
      const a = lane(m, s - 1, i),
        x = lane(m, s, i),
        b = lane(m, s + 1, i)
      const turn = Math.atan((b - a) * 0.5),
        v = speed * (1 - smooth(3320, 3364, s))
      p.s = p.distance = s
      p.speed = v
      p.x = x
      p.y = m.height(x, s)
      p.heading = turn
      p.pitch = Math.atan2(m.height(b, s + 1) - m.height(a, s - 1), Math.hypot(2, b - a))
      p.powder = powderDepth(m, x, s)
      p.edge = clamp((a + b - 2 * x) * (9 + 0.63 * v), -0.81, 0.81)
      p.tuck = 0.09 + 0.28 * smooth(0.12, 0.99, Math.cos(s * 0.076 + i))
      p.cross = Math.atan(
        (m.height(x + 0.5, s) - m.height(x - 0.5, s)) * Math.cos(turn) - Math.tan(p.pitch) * Math.sin(turn),
      )
      p.walking = approach > 3460
      if (p.walking) p.speed = 0
      const near = distance < 85
      if (near) {
        trail.visible = true
        trail.mark(p, m)
        this.spray.emit(p, dt, t, 0.47 * (1 - smooth(51, 85, distance)))
      } else if (trail.visible) {
        trail.reset()
        trail.visible = false
      }
      // Continue laying tracks even out of shot. Skip articulated joints
      // unless the skier is visible or can cast a shadow on this stretch.
      this.bounds.center.set(x, p.y + 0.88, -s)
      const layers =
        (passes[0].intersectsSphere(this.bounds) ? 1 : 0) |
        (passes[1].intersectsSphere(this.bounds) ? 2 : 0)
      if (!layers) continue
      mask |= layers
      const opacity = (1 - smooth(174, 210, distance)) * (1 - smooth(retire - 26, retire, approach))
      this.opacity.setX(count++, opacity)
      this.rig.scale.setScalar(0.91 + 0.027 * (i % 6))
      this.rig.pose(p, m, t + 2.61 * i, false)
      this.rig.updateMatrixWorld()
      for (const { joint, batch, presence } of this.parts) {
        if (batch.geometry !== joint.geometry) continue
        const index = batch.count++
        if (presence !== this.opacity) presence.setX(index, opacity)
        batch.setMatrixAt(index, joint.matrixWorld)
        batch.setColorAt(index, color)
      }
    }
    if (count) this.opacity.needsUpdate = true
    for (const { joint, batch, presence } of this.parts) {
      batch.layers.mask = joint.layers.mask & mask
      batch.visible = batch.count > 0
      if (batch.visible) {
        if (presence !== this.opacity) presence.needsUpdate = true
        batch.instanceMatrix.needsUpdate = true
        batch.instanceColor!.needsUpdate = true
      }
    }
  }
}
