import { type Control, Skier, step } from './skier'
import { Whistler, end, gates, dock, mid, cableX, starts, progressAt, type Start } from './whistler'
import { walkTo, walkHeight, pastRings, monument, seats, snowman, type Seat } from './stroll'
import { clamp, damp, mix, smooth } from './maths'
import { downhill, fromMidstation, fromVillage, uphill } from './lift'

export type Phase = 'title' | 'run' | 'station' | 'arrival' | 'plaza' | 'cafe' | 'ride' | Start | 'done'
export type Stop = 'cafe' | 'board' | 'lift'
export const stops = { cafe: [-17, end + 74], board: [0, end + 71.3], lift: [24, end + 73] } as const
export type Track = [number, number][]
export type Lap = {
  origin: Start
  firstGate: number
  key: string
  name: string
  seconds: number
  top: number
  drop: number
  air: number
  longestJump: number
  highestJump: number
  splits: number[]
  gates: boolean[]
  track: Track
}
export const idleInput = { turn: 0, tuck: 0, brake: 0, jump: false }

/** A day persists through retries, lift travel, and the stops in the square.
 * The simulation never depends on an overlay, storage or renderer timing. */
export class Day {
  readonly mountain = new Whistler()
  player = new Skier(this.mountain)
  // Stage the skier at the lift without touching a live turn or jump.
  private readonly waiting = new Skier(this.mountain)
  get subject() {
    return this.phase === 'station' ? this.waiting : this.player
  }
  phase: Phase = 'title'
  origin: Start = 'midstation'
  firstGate = 0
  get gateTotal() {
    return gates.length - this.firstGate
  }
  get atStart() {
    return this.phase === 'title' || this.phase === this.origin
  }
  trip = uphill
  laps: Lap[] = []
  clock = 0
  runoutTime = 0
  passed: boolean[] = []
  lastFlag = -Infinity
  lastLanding = -Infinity
  jumpMetres = 0
  longestJump = 0
  highestJump = 0
  private takeoff?: { x: number; s: number; height: number }
  get gateCount() {
    return this.passed.filter(Boolean).length
  }
  private split: number[] = []
  private track: Track = []
  private via = false
  private automatic = true
  private cooldown = 0
  private footX = 0
  private footS = 0
  private destination?: Stop
  rest?: { seat: Seat; x: number; y: number; s: number; heading: number; progress: number; rising: boolean }
  snowmanStage = 0
  buildTime = 1
  get buildingSpot() {
    const p = this.player
    return p.walking && this.phase === 'plaza' && Math.hypot(p.x - snowman.x, dock - p.s - snowman.z) < 3.53
  }
  build() {
    if (!this.buildingSpot || this.snowmanStage >= 3 || this.buildTime < 1) return
    this.snowmanStage++
    this.buildTime = 0
  }
  get photoSpot() {
    const p = this.player
    return (
      this.phase === 'plaza' &&
      p.walking &&
      (this.rest?.progress === 1 ||
        (this.buildingSpot && this.snowmanStage === 3 && this.buildTime === 1) ||
        Math.hypot(p.x - monument.x, p.s - monument.s) < 12)
    )
  }
  private sipStart = -Infinity
  get sip() {
    const t = this.clock - this.sipStart
    return this.phase === 'cafe' ? smooth(0, 0.83, t) * smooth(2.52, 1.51, t) : 0
  }
  drink() {
    if (this.phase === 'cafe' && this.clock >= 3.28 && this.clock - this.sipStart > 2.64)
      this.sipStart = this.clock
  }
  get bench() {
    const p = this.player
    if (this.phase !== 'plaza' || !p.walking || this.rest) return
    return seats.find((seat) =>
      seat.kind === 'fire'
        ? p.x >= seat.x - 0.56 && Math.hypot(p.x - seat.x, p.s - seat.s) < 2.85
        : p.s >= dock + 27.27 && Math.abs(p.x - seat.x) < 1.96,
    )
  }
  toggleSeat() {
    if (this.phase !== 'plaza') return
    if (this.rest) {
      this.rest.rising = true
      return
    }
    const seat = this.bench
    if (!seat) return
    const { x, y, s, heading } = this.player
    this.rest = { seat, x, y, s, heading, progress: 0, rising: false }
    this.footX = this.footS = 0
    this.player.speed = 0
  }
  private settle(input: Control) {
    const r = this.rest!,
      p = this.player,
      { seat } = r
    if (input.turn || input.tuck || input.brake || input.jump) r.rising = true
    const d = Math.hypot(seat.x - r.x, seat.s - r.s)
    r.progress = clamp(r.progress + (step * (r.rising ? -1 : 1)) / (0.67 + d * 0.29))
    const u = r.progress,
      walk = smooth(0, 0.83, u),
      turn = smooth(0.16, 0.8, u)
    const delta = seat.yaw - r.heading
    p.heading = r.heading + Math.atan2(Math.sin(delta), Math.cos(delta)) * turn
    p.seated = smooth(0.54, 1, u)
    const approach = walk * (1 - 0.16 * (1 - p.seated))
    const x = mix(r.x, seat.x, approach),
      s = mix(r.s, seat.s, approach)
    const stride = Math.hypot(p.x - x, p.s - s)
    p.speed = stride / step
    p.gait += stride
    p.stride += stride
    p.x = x
    p.s = s
    p.y = mix(r.y, this.mountain.height(seat.x, seat.s) + seat.level, smooth(0.24, 0.69, u))
    if (r.rising && u === 0) this.rest = undefined
  }
  get location() {
    const { s, x } = this.player,
      m = this.mountain
    const glade = m.branch(s) > 10 && x - m.line(s) > m.branch(s) * 0.5
    const section =
      s < 0
        ? 'Summit Ridge'
        : glade
          ? 'Fir Glade'
          : s < 1200
            ? 'Whiskey Jack'
            : s < 2476
              ? 'Expressway'
              : 'Lower Olympic'
    return {
      x,
      s,
      section,
      gates: this.passed,
      firstGate: this.firstGate,
      progress: Math.round(100 * progressAt(s, this.origin)),
      elevation: m.route.altitude + m.height(x, s),
      track: [...this.track, [x, s]] as Track,
    }
  }
  get last(): Lap | undefined {
    return this.laps[this.laps.length - 1]
  }
  get vertical() {
    return this.laps.reduce((d, l) => d + l.drop, 0)
  }
  protected enter(phase: Phase) {
    this.phase = phase
    this.clock = 0
  }
  private placeSkier(p: Skier, x: number, s: number, heading: number) {
    const h = (dx: number, ds: number) => this.mountain.height(x + dx, s + ds)
    p.x = x
    p.s = s
    p.heading = heading
    p.y = h(0, 0)
    const dx = 0.5 * Math.sin(heading),
      ds = 0.5 * Math.cos(heading)
    p.pitch = Math.atan(h(dx, ds) - h(-dx, -ds))
    p.cross = Math.atan(h(ds, -dx) - h(-ds, dx))
  }
  constructor() {
    this.setStart(this.origin)
  }
  private setStart(origin: Start) {
    this.origin = origin
    const { x, s, heading } = starts[origin]
    this.placeSkier(this.player, x, s, heading)
    this.firstGate = gates.filter((gate) => gate.s <= s).length
    this.track = [[x, s]]
  }
  ready(title = false, origin: Start = 'midstation') {
    this.trip = uphill
    this.player = new Skier(this.mountain)
    this.setStart(origin)
    this.rest = undefined
    this.runoutTime = 0
    this.via = false
    this.passed = []
    this.lastFlag = this.lastLanding = -Infinity
    this.jumpMetres = this.longestJump = this.highestJump = 0
    this.takeoff = undefined
    this.split = []
    this.automatic = true
    this.cooldown = this.footX = this.footS = 0
    this.destination = undefined
    this.enter(title ? 'title' : origin)
  }
  get nearMidstation() {
    const { s, x } = this.player
    return (
      this.phase === 'run' &&
      this.origin !== 'midstation' &&
      s >= mid.s - 144 &&
      s <= mid.s + 18 &&
      Math.abs(x - cableX(mid.s)) < 87
    )
  }
  stopAtMidstation() {
    if (!this.nearMidstation) return
    this.placeSkier(this.waiting, cableX(mid.s) - 12, mid.s - 17.2, 0.86)
    this.enter('station')
  }
  keepSkiing() {
    if (this.phase !== 'station') return
    this.phase = 'run'
    this.clock = this.player.elapsed
  }
  rideFromMidstation(to: keyof typeof fromMidstation) {
    if (this.phase !== 'station') return
    this.trip = fromMidstation[to]
    this.enter('ride')
  }
  rideToVillage() {
    if (this.phase !== 'title') return
    this.trip = this.origin === 'midstation' ? fromMidstation.village : downhill
    this.enter('ride')
  }
  completeRide() {
    if (this.phase !== 'ride') return
    const destination = this.trip.destination
    if (destination === 'village') this.goToVillage()
    else this.ready(false, destination)
  }
  goToVillage() {
    // Clear only the active descent. Completed runs remain on the board.
    this.ready(false, this.origin)
    // Step off clear of the queue and face the square. This is a visit
    // on foot, so there is no finish crossing, lap, elapsed time or track.
    const p = this.player
    p.x = 13.4
    p.s = dock - 11.7
    p.y = this.mountain.height(p.x, p.s) + walkHeight(p.x, p.s)
    p.heading = -0.94
    p.pitch = 0
    p.walking = true
    this.automatic = false
    this.enter('plaza')
  }
  start(origin = this.origin) {
    this.ready(false, origin)
    this.player.launch()
    this.enter('run')
  }
  // Explicit recovery for a missed bend or a stop in the trees. Time and
  // earlier tracks stay intact. Repositioning earns no downhill progress.
  rejoin() {
    if (this.phase !== 'run') return
    const old = this.player,
      m = this.mountain,
      p = new Skier(m)
    const glade = old.glade && m.branch(old.s) > 8
    const path = (s: number) => m.line(s) + (glade ? m.branch(s) : 0)
    p.s = old.s
    p.x = path(p.s)
    p.y = m.height(p.x, p.s)
    p.heading = Math.atan2(path(p.s + 14) - path(p.s), 14)
    p.pitch = Math.atan(m.height(p.x, p.s + 0.5) - m.height(p.x, p.s - 0.5))
    p.glade = glade
    p.elapsed = old.elapsed
    p.distance = old.distance
    p.top = old.top
    p.float = old.float
    this.takeoff = undefined
    this.track.push([p.x, p.s])
    p.launch()
    this.player = p
  }
  newDay() {
    this.snowmanStage = 0
    this.buildTime = 1
    this.laps = []
    this.ready(true)
  }
  get nearby(): Stop | undefined {
    if (this.phase !== 'plaza' || this.rest) return
    const p = this.player
    if (p.walking) {
      if (p.s > end + 78.6 && Math.abs(p.x) < 4.35 && p.s < end + 84) return 'board'
      if (p.s > end + 74 && p.s < end + 83 && p.x < -10.8) return 'cafe'
      if (p.s > end + 70 && p.s < end + 79 && p.x > 15) return 'lift'
    }
    for (const place of ['board', 'cafe', 'lift'] as const) {
      const [x, s] = stops[place]
      if (Math.hypot(p.x - x, p.s - s) < 8.55) return place
    }
  }
  get travelling() {
    return this.destination
  }
  get canChange() {
    const p = this.player
    return (
      this.phase === 'plaza' &&
      Math.abs(p.x) <= 28 &&
      p.s >= end &&
      p.s <= (p.x > 16 ? end + 73.67 : end + 78.6)
    )
  }
  changeGear() {
    if (!this.canChange) return
    const p = this.player
    this.automatic = false
    this.destination = undefined
    p.walking = !p.walking
    p.push = p.speed = p.tuck = p.edge = p.brake = p.pitch = p.cross = p.skid = 0
    this.cooldown = this.footX = this.footS = p.stride = p.gait = 0
  }
  headTo(stop: Stop) {
    if (this.phase !== 'plaza' || this.player.walking) return
    this.automatic = false
    this.destination = stop
  }
  visit(stop: Stop, destination: Start = 'roundhouse') {
    if (this.nearby !== stop || stop === 'board') return
    this.player.speed = 0
    this.sipStart = -Infinity
    if (stop === 'lift') this.trip = fromVillage[destination]
    this.enter(stop === 'lift' ? 'ride' : 'cafe')
  }
  leaveCafe() {
    if (this.phase !== 'cafe') return
    const p = this.player
    if (!p.walking) {
      ;[p.x, p.s] = stops.cafe
      p.heading = 1.09
    }
    this.footX = this.footS = 0
    p.y = this.mountain.height(p.x, p.s)
    p.edge = p.brake = p.skid = p.push = p.speed = 0
    this.automatic = false
    this.destination = undefined
    this.enter('plaza')
  }
  finish() {
    if (!this.laps.length) return
    this.enter('done')
  }
  tick(input: Control) {
    this.clock += step
    this.buildTime = Math.min(1, this.buildTime + step)
    if (this.phase === 'arrival' || this.phase === 'plaza') this.runoutTime += step
    if (this.phase === 'run') this.descend(input)
    else if (this.phase === 'arrival') this.land(input)
    else if (this.phase === 'plaza') {
      if (this.rest) this.settle(input)
      else if (this.player.walking) this.walk(input)
      else this.glide(input)
    } else if (this.phase === 'ride' && this.clock + 1e-9 >= this.trip.duration) this.completeRide()
  }
  private descend(input: Control) {
    const p = this.player,
      m = this.mountain
    const { x, s, grounded, air } = p
    p.update(input)
    // Measure both the distance travelled and peak clearance above the local snow.
    // Ignore chattering skis over rough snow, impacts and recoveries.
    if (grounded && !p.grounded) this.takeoff = { x, s, height: 0 }
    if (p.hit > 0) this.takeoff = undefined
    if (this.takeoff && !p.grounded)
      this.takeoff.height = Math.max(this.takeoff.height, p.y - m.height(p.x, p.s))
    if (p.grounded && this.takeoff) {
      const span = Math.hypot(p.x - this.takeoff.x, p.s - this.takeoff.s)
      if (air >= 0.36 && span >= 5) {
        this.jumpMetres = Math.round(span)
        this.longestJump = Math.max(this.longestJump, this.jumpMetres)
        this.highestJump = Math.max(this.highestJump, this.takeoff.height)
        this.lastLanding = p.elapsed
      }
      this.takeoff = undefined
    }
    // Measure at the gate plane, once, even if the next step is an airborne
    // crossing. Recovering to the trail cannot award a missed gate.
    while (this.passed.length < this.gateTotal && gates[this.firstGate + this.passed.length].s <= p.s) {
      const g = gates[this.firstGate + this.passed.length]
      const at = mix(x, p.x, (g.s - s) / (p.s - s || 1))
      const pass = g.s > s && Math.abs(at - m.line(g.s) - g.offset) <= g.half
      this.passed.push(pass)
      if (pass) this.lastFlag = p.elapsed
    }
    const last = this.track[this.track.length - 1]
    if (p.s < end && p.s - last[1] >= 6) this.track.push([p.x, p.s])
    if (p.s > 1910 && p.s < 2050 && Math.abs(p.x - m.line(p.s) - m.branch(p.s)) < 15) this.via = true
    if (p.s >= [1200, 2476, end][this.split.length + (this.origin === 'midstation' ? 1 : 0)])
      this.split.push(p.elapsed)
    if (p.s < end) return
    this.track.push([p.x, end])
    this.laps.push({
      origin: this.origin,
      firstGate: this.firstGate,
      key:
        'whistler.v4.' +
        (this.origin === 'roundhouse' ? '' : this.origin + '.') +
        (this.via ? 'fir' : 'village'),
      name: this.via ? 'Fir Glade' : 'Village Run',
      seconds: p.elapsed,
      top: p.top,
      drop: Math.round(m.height(starts[this.origin].x, starts[this.origin].s) - m.height(0, end)),
      air: p.float,
      longestJump: this.longestJump,
      highestJump: this.highestJump,
      splits: this.split.map((time, i) => time - (this.split[i - 1] ?? 0)),
      gates: this.passed,
      track: this.track,
    })
    p.jumpBuffer = 0
    this.enter('arrival')
  }
  private land(input: Control) {
    const p = this.player
    // Hold the result even during a late touchdown. Retain lateral control
    // while edge friction takes the speed off before the occupied plaza.
    if (!p.grounded || p.speed > 8.1) {
      const { x, s } = p
      p.update({ ...idleInput, turn: input.turn * 0.56, brake: 1 })
      const clear = pastRings(x, s, p.x, p.s)
      if (clear.x !== p.x || clear.s !== p.s) {
        p.x = clear.x
        p.s = clear.s
        p.speed = 0
      }
      p.elapsed = this.last!.seconds
      return
    }
    p.heading = clamp(p.heading, -1, 1)
    this.enter('plaza')
  }
  private walk(input: Control) {
    const p = this.player
    const { sin, cos, hypot, atan2 } = Math
    const yaw = input.look ?? 0,
      forward = input.tuck - input.brake,
      side = input.turn
    // Walking follows the view. A wall can deflect a step, but
    // must never turn the character, which would also steer the next W.
    if (side || forward) {
      const desired = yaw + (forward < 0 ? 0 : atan2(side, forward))
      const delta = desired - p.heading
      const turn = atan2(sin(delta), cos(delta))
      p.heading += clamp(damp(0, turn, 14, step), -6.8 * step, 6.8 * step)
    }
    const pace = (input.fast ? 4.62 : 2.62) / Math.max(1, hypot(forward, side))
    const accel = forward || side ? 12.7 : 16
    this.footX = damp(this.footX, (sin(yaw) * forward + cos(yaw) * side) * pace, accel, step)
    this.footS = damp(this.footS, (cos(yaw) * forward - sin(yaw) * side) * pace, accel, step)
    if (hypot(this.footX, this.footS) < 0.004) this.footX = this.footS = 0
    const { x, s } = walkTo(p.x, p.s, this.footX * step, this.footS * step)
    const dx = x - p.x,
      ds = s - p.s,
      d = hypot(dx, ds)
    // Keep only the velocity the boots could use. Stored motion into a
    // wall would otherwise leak out when reversing or rounding a corner.
    if (Math.abs(dx - this.footX * step) > 0.000001) this.footX = dx / step
    if (Math.abs(ds - this.footS * step) > 0.000001) this.footS = ds / step
    p.speed = d / step
    p.x = x
    p.s = s
    p.distance += d
    // At a brisk pace take longer steps. Feet and snow crunches share phase.
    const stride = d / (1 + 0.185 * Math.max(0, p.speed - 2.62))
    p.stride += stride
    p.gait += (dx * sin(p.heading) + ds * cos(p.heading) < 0 ? -1 : 1) * stride
    p.y = this.mountain.height(x, s) + walkHeight(x, s)
  }
  private glide(input: Control) {
    const { player: p, mountain: m } = this,
      h = step
    const { abs, cos, sin, atan2, hypot } = Math
    if (input.brake > 0.08 || input.tuck > 0.1 || abs(input.turn) > 0.09) {
      this.destination = undefined
      this.automatic = false
    }
    const going = this.automatic ? 'board' : this.destination
    let turn = input.turn
    this.cooldown -= h
    if (going) {
      let x: number = stops[going][0],
        s: number = stops[going][1]
      // Guide a wide finish along the open side of the monument.
      if (p.s < monument.s + 1.78 && p.x < monument.x + monument.halfWidth + 1.45) {
        x = -15
        s = monument.s - 0.74
      }
      const dx = x - p.x,
        ds = s - 2.6 - p.s,
        dist = hypot(dx, ds)
      const rot = atan2(dx, ds) - p.heading
      const angle = atan2(sin(rot), cos(rot))
      const v = minSpeed(dist) * clamp(cos(angle) * 1.35)
      p.speed = damp(p.speed, v, 4.4, h)
      turn = clamp(angle * 1.75, -1, 1) + input.turn * 0.86
      if (dist < 0.44 && p.speed < 1.2) {
        this.automatic = false
        this.destination = undefined
        p.speed = 0
      }
    } else {
      if (input.tuck > 0.1 && this.cooldown <= 0 && p.speed < 6.7) {
        p.speed = Math.min(7, p.speed + 4.1 * input.tuck)
        p.push = 1
        this.cooldown = 0.69
      }
      p.speed = Math.max(0, p.speed - h * (1.62 + input.brake * 10.3))
    }
    p.edge = damp(p.edge, clamp(turn, -1, 1), 14, h)
    if (going || turn * p.edge > 0) p.heading += p.edge * h * mix(2.7, 1.76, clamp(p.speed / 7))
    p.push = Math.max(0, p.push - 2 * h)
    p.brake = damp(p.brake, input.brake, 9, h)
    p.skid = damp(p.skid, p.edge * 0.08, 9, h)
    p.tuck = damp(p.tuck, 0, 8, h)
    p.pitch = damp(p.pitch, 0, 7, h)
    p.cross = damp(p.cross, 0, 7, h)
    p.landing = Math.max(0, p.landing - 6 * h)
    p.compression = damp(p.compression, 0, 8, h)
    p.hit = Math.max(0, p.hit - 2 * h)
    p.rush = damp(p.rush, 0, 9, h)
    const prev = p.s,
      prevX = p.x
    const reach = Math.max(28, abs(p.x))
    p.x = clamp(p.x + sin(p.heading) * h * p.speed, -reach, reach)
    // The station projects a little farther into the square. Slide along
    // its front and side walls without jumping across the corner.
    if (p.s > end + 73.67 && p.x > 16) p.x = Math.min(p.x, Math.max(16, prevX))
    const barrier = abs(p.x) > 28 ? end + 59 : p.x > 16 ? end + 73.67 : end + 78.6
    p.s = clamp(p.s + cos(p.heading) * h * p.speed, end, Math.max(prev, barrier))
    const clear = pastRings(prevX, prev, p.x, p.s)
    p.x = clear.x
    p.s = clear.s
    p.y = m.height(p.x, p.s)
    p.distance += hypot(prev - p.s, prevX - p.x)
  }
}
const minSpeed = (dist: number) => Math.min(8, dist * 1.68)
