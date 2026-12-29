import * as T from 'three'
import { clamp, damp, mix, smooth } from './maths'
import type { Day } from './day'
import type { Gondola } from './gondola'
import { cableX, dock, floor, mid, starts, type Start } from './whistler'
import type { Mountain } from './mountain'
import { boomClearance } from './stroll'
import { Orbit } from './orbit'
import type { Skier } from './skier'

export class Chase {
  eye = new T.PerspectiveCamera(62, 1, 0.09, 2200)
  readonly orbit = new Orbit()
  private retract = 0
  private grade = 0
  private rise = 0
  private width = 0
  private walking = 0
  private plaza = 0
  reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  private follow = 0
  // Walking has an independent compass. Save it through a seat or café visit.
  private foot?: { yaw: number; tilt: number }
  get walkBearing() {
    return this.foot?.yaw ?? this.bearing
  }
  private desired = 0
  private distance = 0
  get bearing() {
    return this.follow + this.orbit.yaw
  }
  get zoom() {
    return this.distance
  }
  get zooming() {
    return this.distance !== this.width
  }
  get wide() {
    return this.distance >= 0.5
  }
  set wide(on: boolean) {
    this.distance = +on
  }
  scroll(pixels: number) {
    this.distance = clamp(this.distance + pixels / 660)
  }
  // Two short, non-overshooting filters remove the steps from keyboard
  // turns. Take the nearest equivalent angle across the ±π seam. The rate
  // limit keeps ski turns and the transition out of a seat comfortable.
  private track(heading: number, dt: number, walking: boolean, plaza: boolean) {
    const gap = heading - this.follow
    const delta = Math.atan2(Math.sin(gap), Math.cos(gap))
    const rate = this.reduced ? 9 : 13
    // At the plaza a skier can pivot in place at up to 2.7 rad/s.
    const speed = plaza && !walking ? 2.72 : this.reduced ? 1.35 : walking ? 2.12 : 1.55
    const max = dt * speed
    const old = this.follow
    const target = old + delta
    if (this.orbit.active) {
      // During a drag and its return Orbit controls the visible motion.
      // Give it the true current bearing, without a second lagging target.
      this.desired = this.follow = target
      this.orbit.update(dt, delta, this.reduced ? 1.35 : 2.12)
      return
    }
    this.desired = damp(this.desired, target, rate, dt)
    this.follow += clamp(damp(old, this.desired, rate, dt) - old, -max, max)
    if (Math.abs(delta) < 0.00002 && Math.abs(this.desired - target) < 0.00002)
      this.follow = this.desired = target
  }
  resize(width: number, height: number) {
    this.eye.aspect = width / height
    this.eye.updateProjectionMatrix()
  }
  update(
    p: Skier,
    m: Mountain,
    dt: number,
    _t: number,
    atTop: boolean,
    reset = false,
    plaza = false,
    rest?: Day['rest'],
    departing?: Start,
  ) {
    const { sin, cos, atan } = Math,
      e = this.eye
    const portrait = smooth(1.29, 0.45, e.aspect)
    if (reset) {
      this.orbit.reset()
      this.foot = undefined
      this.orbit.pinned = false
      this.desired = this.follow = p.heading
    }
    const seat = rest?.seat
    const ease = rest ? smooth(0.03, 0.86, rest.progress) : 0
    if (p.walking && !this.foot) {
      this.foot = { yaw: this.bearing, tilt: this.orbit.tilt }
      this.follow = this.desired = this.foot.yaw
      this.orbit.reset()
    }
    const foot = this.foot
    if (foot && p.walking && !seat) {
      if (!this.orbit.pinned) {
        this.orbit.reset()
        this.orbit.pinned = true
        this.orbit.tilt = foot.tilt
      }
      this.orbit.update(dt)
      // Fold the drag into the compass so the next grab starts at zero.
      // A quick stand can leave a little of the seated transition to finish.
      if (this.orbit.holding || this.orbit.yaw !== 0) {
        foot.yaw = this.bearing
        if (!this.orbit.holding) {
          this.follow = this.desired = foot.yaw
          this.orbit.yaw = 0
        }
      } else this.track(foot.yaw, dt, true, plaza)
      foot.tilt = this.orbit.tilt
    } else {
      if (this.orbit.pinned) {
        this.orbit.pinned = false
        this.orbit.reset()
      }
      if (!p.walking) this.foot = undefined
      const desired =
        seat && foot
          ? foot.yaw + ease * Math.atan2(sin(seat.view - foot.yaw), cos(seat.view - foot.yaw))
          : p.heading
      this.track(desired, dt, p.walking, plaza)
    }
    const yaw = this.bearing,
      tilt = this.orbit.tilt + (seat && foot ? foot.tilt * (1 - ease) : 0)
    const ground = m.height(p.x, p.s)
    // On the ridge, look across the short flat shelf around Roundhouse so
    // the high-speed approach doesn't tip the horizon up and down.
    const reach = 26 + 31 * smooth(-190, -105, p.s) * smooth(120, 15, p.s) * smooth(10, 23, p.speed)
    const grade = clamp((m.height(p.x, p.s - reach) - m.height(p.x, p.s + reach)) / (2 * reach), 0, 0.455)
    if (reset) {
      this.rise = 0
      this.walking = +p.walking
      this.plaza = +plaza
      this.grade = grade
      this.width = this.distance
    }
    this.width = damp(this.width, this.distance, 7.2, dt)
    if (Math.abs(this.width - this.distance) < 0.0001) this.width = this.distance
    this.walking = damp(this.walking, +p.walking, 3.9, dt)
    this.plaza = damp(this.plaza, plaza ? 1 : 0, 2.25, dt)
    this.grade = damp(this.grade, grade, 2.1, dt)
    this.rise = damp(this.rise, p.y - ground, 5.4, dt)
    const inSquare = this.plaza * (1 - this.walking)
    const gap = mix(
      6.38 + this.width * 2.54 + portrait * 0.85 + inSquare * 2.36,
      4.66 +
        this.width * 1.85 +
        portrait * 0.63 +
        ease * (seat?.kind === 'bear' ? 0.82 + portrait * 1.27 : -0.29),
      this.walking,
    )
    const elevation = mix(0.262 + this.width * 0.043 + inSquare * 0.108, 0.255, this.walking)
    // Keep pitch steady through normal downhill arcs. Blend to the
    // reverse grade when looking across the slope or back uphill.
    const fall = cos(yaw)
    const forward = 0.72 + 0.28 * fall
    // Keep the uphill approach from tilting the lens on a level walk.
    const baseline = atan(
      elevation + (1 - this.walking) * this.grade * mix(forward, fall, smooth(0.15, -0.92, fall)),
    )
    const acrossBack = seat ? ease * smooth(-0.12, 0.86, cos(yaw - seat.yaw)) : 0
    const angle = clamp(baseline + tilt + acrossBack * 0.41, -0.54, 1.31)
    const length = gap / cos(baseline)
    const open = length * cos(angle)
    const blocked =
      this.walking > 0.01
        ? (open - boomClearance(p.x, p.s, yaw, open)) *
          this.walking *
          (1 - ease * smooth(1.65, 0.46, Math.acos(clamp(cos(this.orbit.yaw), -1, 1))))
        : 0
    const rate = blocked > this.retract ? 7.6 : 3.1
    const shift = (this.reduced ? 3.2 : 4.65) * dt
    this.retract = reset
      ? blocked
      : this.retract + clamp(damp(this.retract, blocked, rate, dt) - this.retract, -shift, shift)
    // Retract along the same ray. Walls never change the horizon, pitch
    // or bearing, and a free orbit can still look steeply down.
    const range = Math.max(Math.min(open, 2.52), open - this.retract)
    const radius = range / cos(angle)
    // The seated view frames the bench companion. Pan fades in an orbit
    // so the camera can still circle the character at either zoom limit.
    const away = Math.acos(clamp(cos(this.orbit.yaw), -1, 1))
    const side =
      (seat?.pan ?? 0) *
      ease *
      smooth(1.4, 0, away) *
      (1 + portrait * (seat?.kind === 'bear' ? 0.36 : 0.22))
    const x = p.x - sin(yaw) * range + cos(yaw) * side,
      s = p.s - cos(yaw) * range - sin(yaw) * side
    // Spatial filtering follows the general snow surface without copying
    // the motion of boots over every ripple. A jump raises the frame a little
    // while the skier rises through it, so the lens never nods at touchdown.
    const surface = ground * 0.5 + (m.height(p.x, p.s - 3.6) + m.height(p.x, p.s + 3.6)) * 0.25
    const base = surface + 1 + Math.max(0, this.rise) * 0.41
    const focus = mix(surface + 0.22, p.y + 0.34, clamp(this.rise))
    let y = Math.max(m.height(x, s) + 0.76, base + radius * sin(angle))
    // An uphill boom can clear both endpoints yet cross a bank in between.
    for (let i = 2; i <= 8; i++) {
      const u = i / 9
      const bank = m.height(mix(p.x, x, u), mix(p.s, s, u)) + 0.18
      y = Math.max(y, focus + (bank - focus) / u)
    }
    const pitch =
      atan((base - mix(0.08, 0, this.walking) - y) / range) +
      mix(0.211, 0.124, this.walking) +
      portrait * 0.018 +
      ease * (seat?.kind === 'bear' ? 0.139 : -0.012) -
      acrossBack * 0.138
    e.position.set(x, y, -s)
    e.rotation.set(pitch, -yaw, 0, 'YXZ')
    e.fov = 62 + portrait * (10 + ease * (seat?.kind === 'bear' ? 13 : 11)) + this.width * 3
    // Use the same establishing shot at rest and on the first frame of a
    // push. Ease out the framing offset while the skis are already moving.
    const midView = atTop ? p.s === starts.midstation.s : departing === 'midstation'
    const duration = midView ? 1.36 : 1.2
    if (atTop || (departing && p.elapsed < duration && !this.reduced)) {
      const t = atTop ? 0 : smooth(0, duration, p.elapsed)
      const heading = midView ? this.orbit.yaw + 0.17 : yaw
      const side = midView ? 2.1 - 1.74 * portrait : 1.78 * (1 - 0.8 * portrait)
      const elevation = midView ? clamp(0.31 + tilt, 0.05, 1.21) : clamp(0.19 + tilt, -0.045, 1.13)
      const gap = midView
        ? 6 + portrait * 1.2 + this.width * 1.34
        : (4.84 + 0.83 * portrait + this.width * 0.99) / cos(0.19)
      const d = gap * cos(elevation)
      const X = p.x + side * cos(heading) - d * sin(heading)
      const S = p.s - side * sin(heading) - d * cos(heading)
      const Y = p.y + (midView ? 1.04 : 1) + gap * sin(elevation)
      const aim = midView ? 0.158 - portrait * 0.016 : 0.139 - portrait * 0.028
      e.position.set(mix(X, x, t), mix(Math.max(m.height(X, S) + 0.68, Y), y, t), -mix(S, s, t))
      e.rotation.set(
        mix(aim - elevation, pitch, t),
        mix((midView ? 0 : 0.031) - heading, -yaw, t),
        0,
        'YXZ',
      )
      e.fov = mix(midView ? 61 + portrait * 15 : 54 + portrait * 10, e.fov, t)
    }
    e.updateProjectionMatrix()
  }
  view(day: Day, lift: Gondola, dt: number, t: number) {
    const { phase, subject: p, clock } = day,
      e = this.eye
    e.userData.subject = phase === 'ride' || phase === 'cafe' || phase === 'done' ? undefined : p
    const portrait = smooth(1.45, 0.53, e.aspect)
    const shot = (x: number, y: number, s: number, X: number, Y: number, S: number, fov: number) => {
      e.position.set(x, y, -s)
      e.rotation.order = 'YXZ'
      e.lookAt(X, Y, -S)
      e.fov = fov
      e.updateProjectionMatrix()
    }
    if (phase === 'cafe') {
      this.orbit.pinned = false
      const sway = this.reduced ? 0 : Math.sin(t * 0.27) * 0.03
      shot(
        -21.18 - 0.25 * portrait,
        floor + 1.596 + 0.16 * portrait,
        dock + 0.745 + 0.33 * portrait,
        -19.27 + sway,
        floor + 0.753,
        dock - 3.2,
        69 + portrait * 9,
      )
      this.orbit.update(dt, 0, this.reduced ? 1.35 : 2.12)
      e.rotation.y -= this.orbit.yaw
      e.rotation.x = clamp(e.rotation.x - this.orbit.tilt, -1.12, 0.57)
    } else if (phase === 'station') {
      // A fixed view leaves the chase camera's bearing untouched for rejoining the run.
      const x = p.x - 3.5 * portrait + 1.92 * smooth(1.52, 1.78, e.aspect)
      const s = p.s - 6.95 - 4.6 * portrait
      shot(
        x,
        day.mountain.height(x, s) + 2.32,
        s,
        cableX(mid.s) - 0.76 + 0.56 * portrait,
        mid.level + 4.7 + 0.42 * portrait,
        mid.s,
        59 + 26 * portrait,
      )
    } else if (phase === 'ride') {
      const { trip } = day
      const s = trip.position(clock),
        x = cableX(s) + trip.lane * 2.45,
        y = lift.at(s)
      const arriveMid = trip.destination === 'midstation' && clock >= trip.approach
      if (arriveMid || (trip.fromMidstation && clock < trip.approach)) {
        const away = smooth(0.9, 4.2, arriveMid ? trip.duration - clock : clock)
        const side = trip.lane
        const along = arriveMid ? 1 : side
        shot(
          x + side * (5.45 + 2.65 * away + 1.15 * portrait),
          y - 0.49 + 2.05 * away,
          s + along * (8.75 + 2.07 * portrait - 4.5 * away),
          x - side * (1.25 - 0.7 * portrait),
          y - 1.78 - 1.6 * away,
          s - along * 0.43,
          57 + 15 * portrait,
        )
      } else if (trip.lane === 1) {
        if (clock < trip.crossing) {
          // Follow the doors out from under the roof at Roundhouse.
          const away = smooth(0.82, trip.crossing + 0.5, clock)
          shot(
            x + 5.4 + 4 * away + portrait * 2.85,
            y - 1.5 + 2.8 * away,
            s + 6.7 - away * 3.7,
            x - 0.6,
            y - 2.15,
            s,
            55 + 13 * portrait,
          )
        } else if (clock < trip.approach) {
          // Look down through the saddle toward the skiers on the fork.
          shot(
            x + 5.2,
            y + 5.45,
            s - 14.8 - portrait * 2,
            x - 16.8 + 8.5 * portrait,
            y - 16.9,
            s + 18.3,
            53 + 20 * portrait,
          )
        } else {
          // The lit storefronts fill the view as the car slows at the platform.
          const docked = smooth(trip.approach, trip.duration - 0.5, clock)
          shot(
            x + 4.25 + 0.36 * docked,
            y + 3.2 - 4.3 * docked,
            s - 12.4 + 4.7 * docked - portrait * 1.4,
            x - 4.8 + 3.4 * docked + 3.6 * portrait * (1 - docked),
            y - 2.5,
            s + 2,
            59 + 15 * portrait,
          )
        }
      } else if (clock < trip.crossing) {
        const liftOff = smooth(1, 4.9, clock)
        shot(
          x - 6.23 - portrait * 3.1 - liftOff * 4.75,
          y - 1.64 + clock * 0.45 + liftOff * 3.35,
          s - 5.25 - portrait * 3.8 - 4.02 * liftOff,
          x - 2.39 + portrait * 1.13 - liftOff * 1.75,
          y - 2.04 - liftOff * 2.78,
          s + 0.65,
          58 + portrait * 9 - liftOff,
        )
      } else if (clock < trip.approach)
        shot(x + 3.65, y + 7.65, s - 15.4, x - 21 + portrait * 12.2, y - 20.5, s + 21.3, 53 + portrait * 20)
      else
        shot(x - 1.31, y + 0.48, s + 11.8 + portrait * 2.45, x + 0.18, y - 1.67, s - 3, 60 + portrait * 14)
    } else if (phase === 'done') {
      shot(-12.7, floor + 3.65, dock - 6, 1.38, floor + 9.8, dock - 41, 56 + 8 * portrait)
    } else {
      this.update(
        p,
        day.mountain,
        dt,
        t,
        day.atStart,
        false,
        phase === 'plaza',
        day.rest,
        phase === 'run' ? day.origin : undefined,
      )
    }
  }
}
