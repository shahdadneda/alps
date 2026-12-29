import { clamp, damp, mix, smooth } from './maths'
import type { Mountain, Prop } from './mountain'

export type Control = {
  turn: number
  tuck: number
  brake: number
  jump: boolean
  look?: number
  fast?: boolean
}
export const step = 1 / 120
const { sin, cos, abs, sqrt, atan } = Math

/** Relative depth of loose snow. The busy middle gets packed down,
 * the glade and sheltered sides retain snow until the runout. */
export function powderDepth(m: Mountain, x: number, s: number) {
  if (m.index !== 3 || s >= m.route.length - 10) return 0
  const d = x - m.line(s),
    split = m.branch(s)
  const side = Math.min(abs(d) / (m.width(s) * 0.88), split > 0 ? abs(d - split) / 11.2 : Infinity)
  const sheltered = smooth(8, 34, split) * smooth(0.28, 0.73, d / Math.max(1, split))
  const roll = 0.088 * sin(s * 0.148 - x * 0.206) + 0.045 * sin(s * 0.47 + x * 0.21)
  const powder = 0.38 + roll + 0.24 * sheltered + 0.53 * smooth(0.37, 1.18, side)
  return clamp(powder) * smooth(0, 24, Math.abs(s)) * smooth(m.route.length - 10, m.route.length - 140, s)
}

/** Downhill model in surface arc length. Edge pressure changes curvature,
 * skid costs energy, and the surface can push the skis up but can't pull
 * them down over a convexity. No scene graph or wall clock dependencies. */
export class Skier {
  x = 0
  s = 0
  y = 0
  vy = 0
  heading = 0
  edge = 0
  skid = 0
  pitch = 0
  cross = 0
  tuck = 0
  brake = 0
  speed = 0
  top = 0
  elapsed = 0
  distance = 0
  float = 0
  air = 0
  grounded = true
  powder = 0
  compression = 0
  hit = 0
  landing = 0
  rush = 0
  pan = 0
  jumpBuffer = 0
  push = 0
  private lastContact?: Prop
  private airSpeed = 0
  private recovery = 0
  glade = false
  walking = false
  stride = 0
  gait = 0
  seated = 0
  private pressure = 0
  private world: Mountain
  constructor(mountain: Mountain) {
    this.world = mountain
    this.y = mountain.height(0, 0)
    this.pitch = atan(mountain.height(0, 0.5) - mountain.height(0, -0.5))
  }
  launch() {
    this.speed = 4.2
    this.push = 1
  }

  update(input: Control, h = step) {
    const m = this.world
    this.elapsed += h
    this.hit = Math.max(0, this.hit - h * 1.95)
    this.recovery = Math.max(0, this.recovery - h)
    this.push = Math.max(0, this.push - h * 0.96)
    this.landing = Math.max(0, this.landing - h * 6)
    this.compression = damp(this.compression, this.landing * 0.9, 15, h)
    this.tuck = damp(this.tuck, input.tuck, 5.5, h)
    this.brake = damp(this.brake, input.brake, 9, h)
    const manual = m.index === 3
    this.edge = damp(this.edge, input.turn, manual ? (input.turn ? 8.8 : 13) : 10.2, h)
    if (input.jump) this.jumpBuffer = 0.16
    else this.jumpBuffer = Math.max(0, this.jumpBuffer - h)
    this.powder = powderDepth(m, this.x, this.s)
    const split = m.branch(this.s)
    const delta = this.x - m.line(this.s)
    // The fork is just a pair of clearings. Route identity never changes the steering.
    if (manual && split > 10) this.glade = abs(delta - split) < abs(delta)
    const offPiste = manual
      ? smooth(
          0,
          13,
          Math.min(abs(delta) - m.width(this.s), split > 0 ? abs(delta - split) - 12 : Infinity),
        )
      : 0
    const side = (m.height(this.x + 0.55, this.s) - m.height(this.x - 0.55, this.s)) / 1.1
    const down = (m.height(this.x, this.s + 0.55) - m.height(this.x, this.s - 0.55)) / 1.1
    const run = this.grounded
    if (manual) {
      // Pressure builds as the skier tips onto an edge. Releasing it flattens
      // the skis immediately, while the body takes longer to stand up again.
      if (!input.turn || input.turn * this.pressure < 0) this.pressure = 0
      this.pressure = damp(this.pressure, input.turn, 12, h)
      const load = abs(this.pressure)
      const radius = mix(25, 17, load)
      const v = this.speed
      // v²/r is the lateral acceleration a clean carve would require.
      // Above the grip budget, wash out the tails and lose kinetic energy.
      const grip = (17.5 - 4.5 * offPiste) * (1 - 0.27 * this.brake)
      const demand = (v * v * load) / radius
      const slip = clamp((demand - grip) / 24)
      const carve = Math.min((v * load) / radius, grip / Math.max(1, v))
      const pivot = (1 - smooth(2, 13, v)) * load * 1.18
      const steer = Math.min(1.25, carve + pivot + 0.24 * slip + this.brake * load * 0.52)
      if (run) this.heading = clamp(this.heading + Math.sign(this.pressure) * steer * h, -1.41, 1.41)
      this.skid = damp(
        this.skid,
        this.edge * (0.055 + 0.28 * slip + 0.32 * this.brake) +
          this.brake * clamp(this.heading * 2.1, -1, 1) * 0.42,
        11,
        h,
      )
    } else {
      // Steering assist is confined to the original standalone courses.
      const curve = this.edge * (0.56 + 0.84 * smooth(0, 13, this.speed)) * (1 - this.tuck * 0.21)
      const trend = (m.line(this.s + 18) - m.line(this.s - 7)) / 25
      const valley = clamp(trend * 0.49 - delta * 0.012, -0.265, 0.265)
      const fallLine = clamp(-side * 0.63 + valley, -0.53, 0.53)
      const returnRate = mix(1.83, 0.59, abs(this.edge))
      const wall = smooth(72, 117, abs(delta))
      if (run) {
        this.heading +=
          (curve + (fallLine - this.heading) * returnRate - Math.sign(delta) * wall * 3.45) * h
        this.heading = clamp(this.heading, -1.17, 1.17)
      }
      this.skid = damp(
        this.skid,
        this.edge * (0.13 + this.brake * 0.26) + this.brake * 0.38 * clamp(this.heading * 3, -1, 1),
        9,
        h,
      )
    }
    const dx = sin(this.heading),
      ds = cos(this.heading)
    const slope = side * dx + down * ds
    const flat = 1 / sqrt(1 + slope * slope)
    if (run) {
      // A tucked push helps out of the start. Once clear of the poles the
      // extra speed comes from a lower drag area, with no added thrust.
      const tuck = manual ? this.tuck * (1 - this.brake) : 0
      // A hard carve opens the stance, reducing the benefit of a tuck.
      const streamlined = tuck * (1 - 0.45 * this.edge ** 2)
      const dragArea = manual ? mix(0.00451, 0.00278, streamlined) : 0.00485 - 0.00178 * this.tuck
      const drag = dragArea * this.speed * this.speed
      const push = this.push * (4.1 + 2.6 * tuck * smooth(16, 9, this.speed))
      const cut = manual
        ? this.edge ** 2 * (0.26 + 0.022 * this.speed) +
          abs(this.skid) * this.speed * 0.37 +
          (offPiste * 0.009 +
            0.00059 * smooth(0.55, 1, this.powder) +
            smooth(102, 142, abs(this.x)) * 0.034) *
            this.speed ** 2
        : this.edge * this.edge * (0.3 + 0.044 * this.speed)
      const force = -9.81 * slope * flat - 0.325 * flat - drag - cut
      // Push out of a stalled traverse. The brake can hold a full stop.
      const skate = (1 - smooth(1, 6, this.speed)) * (4.6 + this.recovery * 3.3)
      this.speed = clamp(
        this.speed + (force + skate * (1 - this.brake) - this.brake * (9.5 + 0.41 * this.speed) + push) * h,
        0,
        38,
      )
      if (this.brake > 0.985 && this.speed < 0.22) this.speed = 0
      this.airSpeed = this.speed * flat
      this.vy = this.speed * slope * flat
      this.pitch = damp(this.pitch, atan(slope), 19, h)
      this.cross = damp(this.cross, atan(side * ds - down * dx), 17, h)
      if (this.jumpBuffer > 0 && this.speed > 1 && this.landing <= 0) {
        this.jumpBuffer = 0
        this.vy += 4.55 + this.speed * 0.032
        this.grounded = false
      }
    } else {
      this.vy -= 9.81 * h
      this.pitch = damp(this.pitch, atan(this.vy / Math.max(3, this.speed)), 4.7, h)
      this.cross = damp(this.cross, 0, 4.2, h)
      this.airSpeed *= 1 - 0.008 * h
    }
    const advance = this.airSpeed * h
    this.x += dx * advance
    if (manual) this.x = clamp(this.x, -149, 149)
    this.s += ds * advance
    this.distance += run ? advance / flat : Math.hypot(advance, this.vy * h)
    const surface = m.height(this.x, this.s)
    this.y += this.vy * h
    // A little suspension filters bumps that would otherwise lift a ski
    // for just a few frames.
    if (this.grounded && this.speed > 11) {
      const ahead = m.height(this.x + dx * 3.15, this.s + ds * 3.15)
      const curvature = ((ahead - surface - slope * 3.15) * 2) / (3.15 * 3.15)
      if (curvature * this.airSpeed * this.airSpeed < -23.2 && slope > -0.34) this.grounded = false
    }
    if (!this.grounded) {
      this.air += h
      if (this.y <= surface) {
        if (this.air > 0.09) {
          this.landing = clamp((this.airSpeed * slope - this.vy) / 8, 0.16, 1)
          this.speed =
            clamp((this.airSpeed + this.vy * slope) * flat, this.speed * 0.8, this.speed * 1.032) *
            (1 - 0.026 * this.landing)
          this.float += this.air
        }
        this.air = 0
        this.grounded = true
      }
    }
    if (this.grounded) this.y = surface
    else this.y = Math.max(surface, this.y)
    this.top = Math.max(this.speed, this.top)
    this.rush *= Math.exp(-h * 9)
    m.visit(this.x, this.s, 3.8, this.collide)
  }

  private collide = (p: Prop, x: number, s: number) => {
    const r = p.radius + 0.36
    const proximity = 1 - smooth(r, r + 3.4, Math.hypot(x, s))
    if (proximity > this.rush) {
      this.pan = clamp(-x * 0.61, -0.95, 0.95)
      this.rush = proximity
    }
    if (x * x + s * s >= r * r || (p.type === 'rock' && this.y > p.y + p.size * 1.04)) return
    const dir = x < 0 ? -1 : 1
    if ((this.lastContact !== p && this.hit <= 0) || this.recovery <= 0) {
      const direct = 1 - abs(x) / r
      this.speed *= 0.83 - 0.38 * direct
      this.airSpeed = Math.min(this.airSpeed, this.speed)
      this.recovery = 1.35
      this.hit = 0.44 + 0.56 * direct
      this.lastContact = p
    }
    if (this.world.index === 3) {
      // Slide only the penetrating component along the obstacle. No rebound yaw.
      const d = Math.hypot(x, s)
      if (d > 0) {
        this.x += x * (r / d - 1)
        this.s += s * (r / d - 1)
      }
      if (x * sin(this.heading) + s * cos(this.heading) < -0.98 * d) {
        this.speed = Math.min(0.75, this.speed)
        this.airSpeed = Math.min(this.airSpeed, this.speed)
      }
      if (this.grounded) this.y = this.world.height(this.x, this.s)
      return
    }
    this.x = p.x + dir * sqrt(Math.max(0, r * r - s * s))
    if (this.heading * dir < 0.53) this.heading = mix(this.heading, dir * 0.79, 0.69)
    if (this.grounded) this.y = this.world.height(this.x, this.s)
  }
}
