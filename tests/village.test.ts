import test from 'node:test'
import assert from 'node:assert/strict'
import { Day, idleInput } from '../src/day'
import { Chase } from '../src/camera'
import { WalkFrame } from '../src/input'
import { step, type Control } from '../src/skier'
import { bends, gates, dock, end, floor } from '../src/whistler'
import { seats, boomClearance, fire, snowman, walkTo } from '../src/stroll'
import { clamp, smooth } from '../src/maths'

function walker(x: number, s: number, heading = 0) {
  const d = new Day()
  d.phase = 'plaza'
  const p = d.player
  Object.assign(p, { x, s, y: floor, walking: true, heading })
  const input = new WalkFrame(),
    camera = new Chase()
  camera.resize(1392, 900)
  camera.update(p, d.mountain, 0, 0, false, true, true)
  const walk = (seconds: number, controls: Partial<Control> = {}, fast = false) => {
    for (let i = 0; i < Math.round(seconds / step); i++) {
      const c = { ...idleInput, ...controls }
      input.apply(c, camera.walkBearing, fast)
      d.tick(c)
      const old = camera.bearing
      camera.update(p, d.mountain, step, 0, false, false, true, d.rest)
      assert(Math.abs(camera.bearing - old) <= 2.121 * step)
      assert.equal(camera.eye.rotation.z, 0)
      assert(Number.isFinite(camera.eye.position.y))
    }
  }
  return { d, p, camera, walk }
}

test('W and S reverse translation without ever reversing the lens even at walls and lamps', () => {
  for (const [x, s, yaw] of [
    [2.8, 3409.1, 0],
    [1.23, 3408.4, -0.15],
    [3.47, 3404.1, 1.28],
    [3.77, 3402.6, 3.12],
    [-23, 3344, 0],
    [-0.61, 3380, 0.09],
    [-12.5, 3378, 0.01],
    [11.2, 3389, -3.11],
  ]) {
    const { p, walk, camera } = walker(x, s, yaw)
    for (let i = 0; i < 4; i++) {
      walk(0.77, { tuck: 1 }, i % 2 === 0)
      walk(0.19, { tuck: 1, brake: 1 })
      walk(0.56, { brake: 1 })
      walk(0.66)
      assert.equal(p.heading, yaw)
      assert.equal(camera.bearing, yaw)
      assert.equal(p.speed, 0)
    }
  }
})
test('backpedalling reverses the footsteps, simultaneous inputs coast to rest', () => {
  const { walk, p } = walker(0, 3358)
  walk(0.62, { brake: 1 })
  assert(p.s < 3357 && p.gait < 0 && p.stride > 0)
  walk(0.8, { tuck: 1, brake: 1 })
  assert.equal(p.speed, 0)
  walk(1, { tuck: 1 })
  assert(p.s > 3358 && p.gait > 0)
})
test('the camera retracts in the lane, then eases out without changing the chosen zoom or yaw', () => {
  const { walk, p, camera } = walker(2.42, 3406, Math.PI / 2)
  camera.wide = true
  walk(1.8)
  assert(boomClearance(p.x, p.s, p.heading, 6.51) <= 2.6)
  let previous = Math.abs(camera.eye.position.x - p.x)
  assert(previous >= 2.51 && previous < 3)
  p.s = 3355
  for (let i = 0; i < 380; i++) {
    walk(step)
    const gap = p.x - camera.eye.position.x
    assert(gap >= previous - 0.0001 && gap - previous < 5.61 * step)
    previous = gap
  }
  assert(Math.abs(previous - 6.51) < 0.002)
  assert.equal(camera.zoom, 1)
  assert.equal(camera.bearing, Math.PI / 2)
})
test('three benches support entering, changing your mind, resting, leaving and repeated W/S', () => {
  for (const seat of seats) {
    const x = seat.x + (seat.kind === 'bear' ? 0 : 1.1),
      s = seat.s - (seat.kind === 'bear' ? 2.45 : 0)
    const { d, p, walk } = walker(x, s, 0.04)
    assert.equal(d.bench, seat)
    d.toggleSeat()
    walk(0.44)
    d.toggleSeat()
    walk(1)
    assert(!d.rest)
    assert.deepEqual([p.x, p.s, p.heading, p.seated], [x, s, 0.04, 0])
    d.toggleSeat()
    walk(2.52)
    assert.deepEqual([p.x, p.s, p.y, p.seated], [seat.x, seat.s, floor + seat.level, 1])
    assert(!d.canChange && !d.nearby)
    assert.equal(p.speed, 0)
    walk(1.95, { brake: 1 })
    assert(!d.rest && p.seated === 0 && p.heading === 0.04)
    assert(p.s < s)
    walk(0.12, { tuck: 1 })
    assert.equal(p.heading, 0.04)
  }
})
test('the fire and snowman stay solid while approaching from either side', () => {
  for (const o of [fire, snowman])
    for (const sign of [-1, 1]) {
      let p = { x: o.x + sign * 1.3, s: dock - o.z }
      for (let j = 0; j < 110; j++) p = walkTo(p.x, p.s, -0.03 * sign, 0)
      assert((p.x - o.x) * sign > 1.1)
    }
})
test('the snowman survives another lift ride, then resets with a new day', () => {
  const { d, walk } = walker(6, 3392)
  for (let i = 1; i <= 3; i++) {
    assert(d.buildingSpot)
    d.build()
    d.build()
    assert.equal(d.snowmanStage, i)
    walk(1.1)
  }
  d.build()
  assert(d.photoSpot)
  d.ready()
  assert.equal(d.snowmanStage, 3)
  d.newDay()
  assert.equal(d.snowmanStage, 0)
})
test('hot cocoa is served before it can be lifted and the cup can return for another sip', () => {
  const { d, walk } = walker(-15, 3377)
  d.visit('cafe')
  assert.equal(d.phase, 'cafe')
  d.drink()
  walk(1)
  assert.equal(d.sip, 0)
  walk(3)
  for (let i = 0; i < 2; i++) {
    d.drink()
    walk(1.2)
    assert.equal(d.sip, 1)
    walk(1.6)
    assert.equal(d.sip, 0)
  }
  d.leaveCafe()
  assert.equal(d.sip, 0)
})
test('all 24 openings are skiable with short key presses or a continuous carve on either route', () => {
  const d = new Day(),
    m = d.mountain
  const changes = bends.slice(1, -1).filter(([, x], i) => (x - bends[i][1]) * (bends[i + 2][1] - x) < 0)
  assert(changes.length >= 23)
  assert.equal(gates.length, 24)
  for (const glade of [false, true])
    for (const taps of [true, false])
      for (const tuck of [0, 1]) {
        d.start('roundhouse')
        const p = d.player
        let j = 0,
          turn = 0
        while (d.phase === 'run' && p.elapsed < 218) {
          const s = p.s + 21
          let x = m.line(s) + (glade ? m.branch(s) : 0)
          for (const g of gates) x += g.offset * smooth(64, 0, Math.abs(s - g.s))
          const err = Math.atan2(x - p.x, 21) - p.heading
          if (!taps) turn = clamp(err * 4.6, -1, 1)
          else if (j++ % 16 === 0) turn = Math.abs(err) > 0.05 ? Math.sign(err) : 0
          d.tick({ ...idleInput, tuck, turn })
          assert.equal(p.hit, 0)
          if (p.s >= 1900 && p.s < 1901)
            assert.equal(d.location.section, glade ? 'Fir Glade' : 'Expressway')
        }
        assert(p.s >= end)
        assert.equal(d.gateCount, gates.length)
        assert.equal(d.last?.gates.filter(Boolean).length, gates.length)
      }
})
test('map positions use actual skis, including off the line, and recovery cannot collect skipped gates', () => {
  const d = new Day()
  d.start('roundhouse')
  const p = d.player
  p.s = 1729
  p.x = -61
  p.y = d.mountain.height(p.x, p.s)
  d.tick(idleInput)
  const live = d.location
  assert.deepEqual(live.track.at(-1), [p.x, p.s])
  assert.equal(live.progress, 52)
  assert.equal(d.gateCount, 0)
  d.rejoin()
  assert.equal(d.location.s, p.s)
  assert.equal(d.gateCount, 0)
  d.start('roundhouse')
  assert.equal(d.passed.length, 0)
  assert.equal(d.location.progress, 0)
})

test('at both zoom limits, backing off village objects never whips the camera or crosses the avatar', () => {
  const { p, camera, d, walk } = walker(0, 3350)
  const eye = camera.eye
  const corners = [
    [2.7, 3410.71],
    [0.04, 3410.73],
    [0.31, 3381.21],
    [4.3, 3399.3],
    [0.55, 3394],
    [-23, 3344.87],
    [-3.3, 3388.64],
    [8.25, 3391.52],
  ]
  for (const portrait of [true, false]) {
    camera.resize(portrait ? 390 : 1440, portrait ? 844 : 932)
    for (const wide of [true, false]) {
      camera.wide = wide
      for (const [x, s] of corners)
        for (let a = 0; a < 12; a++) {
          const heading = (a * Math.PI) / 6
          Object.assign(p, { x, s, y: d.mountain.height(x, s), heading })
          camera.update(p, d.mountain, 0, 0, false, true, true)
          const previous = eye.position.clone()
          for (let j = 0; j < 300; j++) {
            const control = j < 55 || (j >= 130 && j < 200) ? { tuck: 1 } : j < 130 ? { brake: 1 } : {}
            walk(step, control, j < 130)
            assert.equal(camera.bearing, heading)
            assert.equal(eye.rotation.z, 0)
            // Retraction and brisk steps can add, but neither should teleport the lens.
            assert(eye.position.distanceTo(previous) < 11 * step)
            previous.copy(eye.position)
            const gap =
              (p.x - eye.position.x) * Math.sin(heading) + (p.s + eye.position.z) * Math.cos(heading)
            assert(gap >= 2.519 && gap < 7.15)
            assert(eye.position.y > p.y + 1.1)
          }
          assert.equal(p.speed, 0)
        }
    }
  }
})

test('one short drag between frames sets the compass for all subsequent keys', () => {
  for (const hz of [30, 60, 120, 144]) {
    const { d, camera, p, walk } = walker(0, 3349, 2.91)
    const orbit = camera.orbit
    for (const dx of [231, 70, -32, -96]) {
      const before = camera.bearing
      orbit.grab()
      orbit.drag(dx, 9, 1440, 932)
      orbit.release()
      camera.update(p, d.mountain, 1 / hz, 0, false, false, true)
      const yaw = before + (dx * Math.PI) / 625
      assert(Math.abs(camera.walkBearing - yaw) < 1e-7)
      const tilt = camera.eye.rotation.x
      for (const [turn, tuck, brake] of [
        [1, 0, 0],
        [0, 0, 1],
        [-1, 1, 0],
        [-1, 0, 0],
        [0, 1, 0],
      ]) {
        const { x, s } = p
        walk(0.55, { turn, tuck, brake })
        walk(0.64)
        const vs = (p.s - s) * Math.cos(yaw) + (p.x - x) * Math.sin(yaw)
        const vx = (p.x - x) * Math.cos(yaw) - (p.s - s) * Math.sin(yaw)
        assert(
          Math.abs(Math.atan2(vx, vs) - Math.atan2(turn, tuck - brake)) < 0.002 ||
            (brake === 1 && vs < -1.3 && Math.abs(vx) < 0.002),
        )
        assert(Math.abs(camera.bearing - yaw) < 1e-7)
        assert(Math.abs(camera.eye.rotation.x - tilt) < 1e-5)
      }
    }
  }
})
test('a seat restores the chosen walking view even when the avatar faced across it', () => {
  const { d, p, camera, walk } = walker(2.8, 3410.6)
  camera.orbit.grab()
  camera.orbit.drag(-291, 30, 1440, 932)
  camera.orbit.release()
  walk(0.7)
  const yaw = camera.bearing,
    pitch = camera.eye.rotation.x
  assert(Math.abs(p.heading - yaw) > 1)
  d.toggleSeat()
  walk(2.1)
  assert.equal(p.seated, 1)
  d.toggleSeat()
  walk(3.2)
  assert.equal(p.seated, 0)
  assert(Math.abs(camera.bearing - yaw) < 0.0001)
  assert(Math.abs(camera.eye.rotation.x - pitch) < 0.0001)
})
