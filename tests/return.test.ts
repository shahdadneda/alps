import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Day, idleInput } from '../src/day'
import { PoseBatch } from '../src/pose-batch'
import { Rider } from '../src/rider'
import { cabin } from '../src/cabin'
import { downhill, fromMidstation, fromVillage, uphill } from '../src/lift'
import { lips, cableX, lodgeBoard, dock, peakLift, mid } from '../src/whistler'
import { skiSpeed, snowTime } from '../src/speed'
import { clamp } from '../src/maths'

test('time on snow uses whole minutes and seconds with correct rounding', () => {
  for (const [n, t] of [
    [0, '0 seconds'],
    [1, '1 second'],
    [59.9, '1 minute'],
    [61, '1 minute 1 second'],
    [155.86, '2 minutes 36 seconds'],
  ] as const)
    assert.equal(snowTime(n), t + ' on snow')
})
test('every marked takeoff gives a clean, measurable jump with a rolling start', () => {
  const d = new Day(),
    m = d.mountain
  for (const [s, lateral] of lips)
    for (const speed of [21, 24, 27, 30, 33]) {
      d.start('roundhouse')
      const p = d.player,
        z = s - 17,
        x = m.line(z) + lateral
      Object.assign(p, {
        s: z,
        x,
        y: m.height(x, z),
        speed,
        heading: Math.atan2(m.line(s) - m.line(z), s - z),
      })
      assert.equal(d.longestJump, 0)
      let start: number[] | undefined,
        height = 0
      assert.equal(d.highestJump, 0)
      for (let i = 0; i < 300 && !d.jumpMetres; i++) {
        const { grounded, x, s } = p
        d.tick({ ...idleInput, tuck: 1 })
        assert.equal(p.hit, 0)
        if (grounded && !p.grounded) start = [x, s]
        if (!p.grounded) {
          height = Math.max(height, p.y - m.height(p.x, p.s))
          assert.equal(d.highestJump, 0)
          assert.equal(d.jumpMetres, 0)
        }
      }
      assert(start && p.grounded && d.jumpMetres >= 10, 'takeoff ' + s + ' at ' + speed)
      assert.equal(d.jumpMetres, Math.round(Math.hypot(p.x - start[0], p.s - start[1])))
      assert.equal(d.lastLanding, p.elapsed)
      assert(height > 0.1)
      assert.equal(d.highestJump, height)
      assert.equal(d.longestJump, d.jumpMetres)
    }
})

test('rejoining midair earns no metres, the best real landing stays in the completed lap', () => {
  const d = new Day()
  d.start('roundhouse')
  const steer = (jump = false) => {
    const p = d.player
    const turn = clamp((Math.atan2(d.mountain.line(p.s + 21) - p.x, 21) - p.heading) * 4.6, -1, 1)
    d.tick({ ...idleInput, tuck: 1, jump, turn })
  }
  while (d.player.s < 360 && d.player.elapsed < 38) steer()
  steer(true)
  assert(!d.player.grounded)
  d.rejoin()
  for (let j = 0; j < 150; j++) steer()
  assert.equal(d.longestJump, 0)
  assert.equal(d.lastLanding, -Infinity)
  let record = 0
  for (let i = 0; i < 25000 && d.phase === 'run'; i++) {
    steer(i % 2400 === 1270)
    record = Math.max(record, d.jumpMetres)
  }
  assert(record > 10)
  const height = d.highestJump
  assert(height > 0 && height < record)
  assert.equal(d.last?.highestJump, height)
  assert.equal(d.last?.longestJump, record)
  d.start('roundhouse')
  assert.equal(d.longestJump, 0)
  assert.equal(d.highestJump, 0)
  assert.equal(d.last?.highestJump, height)
  assert.equal(d.last?.longestJump, record)
})

test('the resort speed display is monotonic, consistent in a tuck and bounded', () => {
  assert.equal(skiSpeed(0), 0)
  assert.equal(skiSpeed(22), 55)
  assert.equal(skiSpeed(30), 75)
  assert.equal(skiSpeed(38), 95)
  for (let v = 0; v < 55; v += 0.03) assert(skiSpeed(v) <= skiSpeed(v + 0.03) && skiSpeed(v) <= 100)
})

test('all rides stay on the cable, travel in their lane and only cut at fades', () => {
  for (const trip of [downhill, ...Object.values(fromVillage), ...Object.values(fromMidstation)]) {
    const cuts = []
    let previous = trip.position(0)
    for (let i = 1; i <= trip.duration * 120; i++) {
      const s = trip.position(i / 120)
      assert(s >= peakLift && s <= dock)
      const distance = (s - previous) * trip.lane
      assert(distance >= 0)
      if (distance > 9 / 120) cuts.push(i / 120)
      previous = s
    }
    assert.deepEqual(cuts, [...new Set([trip.crossing, trip.approach])])
    if (trip.fromMidstation) {
      const full = trip.lane === 1 ? downhill : fromVillage.summit
      assert(Math.abs(trip.position(0) - mid.s) < mid.halfLength)
      assert.equal(trip.position(0), trip.position(1))
      assert(trip.duration < full.duration)
      assert(Math.abs(trip.position(trip.duration) - full.position(full.duration)) < 1e-6)
    }
  }
  assert(downhill.position(0) < 0)
  assert.equal(downhill.position(downhill.duration), uphill.position(0))
  assert.equal(downhill.position(downhill.duration - 1), uphill.position(0))
})

test('cabins have continuous rounded shells, separate glazing and ample basket clearance at the Roundhouse sign', () => {
  const car = cabin(true),
    fleet = cabin()
  assert(car.glass && !fleet.glass)
  const bounds = new T.Box3()
  for (const geo of [car.shell, car.glass, fleet.shell]) {
    const pos = geo.getAttribute('position'),
      normal = geo.getAttribute('normal')
    assert.equal(pos.count, normal.count)
    assert.equal(pos.count % 3, 0)
    for (const array of [pos.array, normal.array, geo.getAttribute('tint').array])
      assert(array.every(Number.isFinite))
    geo.computeBoundingBox()
    bounds.union(geo.boundingBox!)
  }
  const { x, s, width } = lodgeBoard
  assert(bounds.min.x < -1.68 && bounds.max.x > 1.35)
  let closest = Infinity,
    samples = 0
  for (let frame = 1212; frame <= 1680; frame++) {
    const z = uphill.position(frame / 120)
    if (Math.abs(z - s) > 1.5) continue
    // Include the full outside basket and worst case cabin sway.
    const left = cableX(z) - 2.45 + bounds.min.x - 0.017 * Math.abs(bounds.min.y)
    closest = Math.min(closest, left - (x + width * 0.5))
    samples++
  }
  assert(samples > 40)
  assert(closest > 1.4, 'sign clearance ' + closest)
})

test('both sides of the Roundhouse board leave room to pass and the sign itself is solid', () => {
  const d = new Day(),
    { x, s, width } = lodgeBoard
  for (const delta of [-4, -1.66, -0.9, 0, 0.9, 1.66, 4]) {
    d.start('roundhouse')
    const p = d.player
    Object.assign(p, { x: x + delta, s: s - 2, speed: 12, y: d.mountain.height(x + delta, s - 2) })
    let struck = false
    for (let i = 0; i < 35; i++) {
      d.tick(idleInput)
      struck ||= p.hit > 0
      assert(Math.abs(p.s - s) > 0.16 || Math.abs(p.x - x) > width * 0.5)
      assert.equal(p.heading, 0)
    }
    assert.equal(struck, Math.abs(delta) < width * 0.5)
  }
})

test('the player takes off goggles for walking and seating and puts them back on to ski', () => {
  const day = new Day(),
    rider = new Rider(new T.MeshBasicMaterial())
  const { player, mountain } = day
  function check(walking: boolean, seated: number) {
    Object.assign(player, { walking, seated })
    rider.pose(player, mountain, 1, false)
    assert.equal(rider.face.geometry, walking || seated ? rider.bare : rider.goggles)
  }
  check(false, 0)
  check(true, 0)
  check(true, 1)
  check(true, 0)
  check(false, 0)
  assert.notEqual(rider.bare, rider.goggles)
})

test('batched joints follow the visitor transform and keep separate phone visibility', () => {
  const queue = new T.Group(),
    guest = new T.Group(),
    material = new T.MeshBasicMaterial()
  const geometry = new T.BoxGeometry()
  const hand = new T.Mesh(geometry.toNonIndexed(), material),
    phone = hand.clone()
  guest.add(hand, phone)
  queue.add(guest)
  guest.position.set(4, 0.8, 2)
  guest.rotation.y = Math.PI / 3
  const poses = new PoseBatch(queue, [guest], material)
  const matrix = new T.Matrix4()
  for (const rise of [0, 0.05, 0.8, 1.23, 0.6, 0]) {
    phone.visible = rise > 0.1
    hand.position.set(0.2, rise, 0.4)
    hand.rotation.z = rise * 0.3
    poses.sync()
    assert.equal(poses.getVisibleAt(1), phone.visible)
    poses.getMatrixAt(0, matrix)
    const expected = new T.Matrix4().multiplyMatrices(guest.matrix, hand.matrix)
    assert(matrix.elements.every((v, i) => Math.abs(v - expected.elements[i]) < 1e-6))
    assert.equal(hand.layers.mask, 0)
    assert(poses.layers.isEnabled(0) && poses.layers.isEnabled(1))
  }
})
