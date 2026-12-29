import test from 'node:test'
import assert from 'node:assert/strict'
import { Day, idleInput, stops, type Stop } from '../src/day'
import { end, floor, mid, starts, type Start } from '../src/whistler'
import { fromMidstation, fromVillage, uphill } from '../src/lift'
import { step, type Control } from '../src/skier'
import { clamp } from '../src/maths'

function run(d: Day, glade = false, guide = false, tuck = 0, until = end, origin: Start = 'roundhouse') {
  d.start(origin)
  const p = d.player,
    m = d.mountain
  let contacts = 0,
    tick = 0,
    turn = 0
  while (p.s < until && p.elapsed < 300) {
    const s = p.s,
      hit = p.hit
    const target = m.line(s + 25) + (glade ? m.branch(s + 25) : 0)
    const error = Math.atan2(target - p.x, 25) - p.heading
    if (guide) turn = clamp(error * 3.7, -1, 1)
    else if (tick++ % 19 === 0) turn = Math.abs(error) > 0.061 ? Math.sign(error) : 0
    d.tick({ ...idleInput, turn, tuck })
    if (p.hit > hit) contacts++
  }
  assert(p.s >= until)
  return contacts
}
function advance(d: Day, time: number, input: Partial<Control> = {}) {
  const ctrl = { ...idleInput, ...input }
  for (let i = 0; i < Math.round(time / step); i++) d.tick(ctrl)
}
function to(d: Day, place: Stop) {
  d.headTo(place)
  advance(d, 11)
  assert.equal(d.nearby, place)
  assert.equal(d.travelling, undefined)
  assert.equal(d.player.speed, 0)
}

test('the first lap starts at Midstation, restarts there and never invites a redundant stop', () => {
  const d = new Day()
  assert.equal(d.phase, 'title')
  for (let i = 0; i < 2; i++) {
    d.start()
    assert.equal(d.origin, 'midstation')
    assert.equal(d.player.s, starts.midstation.s)
    assert.equal(d.location.progress, 50)
    assert.equal(d.firstGate, 18)
    assert.equal(d.gateTotal, 6)
    assert(!d.nearMidstation)
    d.stopAtMidstation()
    assert.equal(d.phase, 'run')
    advance(d, 2)
    assert(d.player.s > starts.midstation.s)
  }
  d.start('summit')
  assert.equal(d.location.section, 'Summit Ridge')
  assert.equal(d.location.progress, 0)
  d.newDay()
  assert.equal(d.origin, 'midstation')
  assert.equal(d.phase, 'title')
})

test('the village gondola delivers a stationary skier at each selected start, even on skip', () => {
  const d = new Day()
  for (const origin of ['midstation', 'roundhouse', 'summit'] as const) {
    for (const skip of [false, true]) {
      d.goToVillage()
      advance(d, 1.6, { turn: 1, look: d.player.heading })
      d.visit('lift', origin)
      const trip = fromVillage[origin]
      assert.equal(d.trip, trip)
      assert.equal(d.phase, 'ride')
      advance(d, skip ? 1.5 : trip.duration)
      if (skip) d.completeRide()
      assert.equal(d.phase, origin)
      assert.equal(d.origin, origin)
      assert(d.atStart && !d.player.walking)
      const { x, s, heading } = starts[origin]
      advance(d, 2)
      assert.deepEqual(
        [d.player.x, d.player.s, d.player.heading, d.player.elapsed, d.player.speed],
        [x, s, heading, 0, 0],
      )
      d.start()
      advance(d, 3)
      assert(d.player.s > s)
      d.start()
      assert.equal(d.player.s, s)
      assert.equal(d.laps.length, 0)
    }
  }
})

test('both lines ski cleanly from the ridge and the halfway start with separate, accurate results', () => {
  const d = new Day()
  for (const origin of ['midstation', 'summit'] as const) {
    const { s, x } = starts[origin]
    for (const glade of [false, true])
      for (const tuck of [0, 1])
        for (const guide of [false, true]) {
          const hits = run(d, glade, guide, tuck, end, origin)
          assert.equal(hits, 0, JSON.stringify({ origin, glade, tuck, guide }))
          const lap = d.last!
          assert.equal(lap.origin, origin)
          assert.equal(lap.key, 'whistler.v4.' + origin + '.' + (glade ? 'fir' : 'village'))
          assert.deepEqual(lap.track[0], [x, s])
          assert.equal(lap.track.at(-1)![1], end)
          assert.equal(lap.gates.length, origin === 'midstation' ? 6 : 24)
          assert.equal(lap.firstGate + lap.gates.length, 24)
          assert.equal(lap.splits.length, origin === 'midstation' ? 2 : 3)
          assert(Math.abs(lap.splits.reduce((a, b) => a + b) - lap.seconds) < 1e-6)
          assert.equal(lap.drop, Math.round(d.mountain.height(x, s) - d.mountain.height(0, end)))
          assert.equal(d.location.progress, 100)
        }
  }
})

test('a tuck gains speed from the push without changing the line or defeating the brakes', () => {
  const d = new Day()
  d.start('roundhouse')
  advance(d, 1)
  const launch = d.player.speed
  advance(d, 5)
  const upright = d.player
  d.start()
  advance(d, 1, { tuck: 1 })
  const p = d.player
  assert(p.speed > launch + 0.8 && p.speed < launch + 2)
  advance(d, 5, { tuck: 1 })
  assert(p.speed > upright.speed * 1.1 && p.speed < upright.speed * 1.25)
  assert(p.s > upright.s + 5)
  assert.equal(p.heading, upright.heading)
  assert.equal(p.x, upright.x)
  advance(d, 3, { tuck: 1, brake: 1 })
  assert.equal(p.speed, 0)
})

test('both routes accept manual key taps and analogue turns with or without tuck', () => {
  const day = new Day()
  for (const guide of [false, true])
    for (const glade of [false, true])
      for (const tuck of [0, 1]) {
        assert.equal(run(day, glade, guide, tuck), 0)
        const lap = day.last!
        assert.equal(day.phase, 'arrival')
        assert.equal(lap.key, glade ? 'whistler.v4.fir' : 'whistler.v4.village')
        assert.equal(lap.drop, 1175)
        assert(lap.track.length > end / 6.4)
        assert.deepEqual(lap.track[0], [0, 0])
        assert.equal(lap.track.at(-1)![1], end)
        assert(lap.track.every(([, s], i, a) => !i || s >= a[i - 1][1]))
        assert.equal(lap.splits.length, 3)
        assert(Math.abs(lap.splits.reduce((a, b) => a + b) - lap.seconds) < 1e-6)
        assert(lap.seconds > 115 && lap.seconds < 183)
        const [x, s] = lap.track.find(([, s]) => s > 1980)!
        assert(Math.abs(x - day.mountain.line(s) - (glade ? day.mountain.branch(s) : 0)) < 6)
      }
  assert.equal(day.vertical, 8 * 1175)
})

test('tuck, wide finishes on either side and jumping through the flags keep one frozen result', () => {
  const d = new Day()
  for (const x of [-50, 0, 50])
    for (const jump of [false, true]) {
      d.newDay()
      run(d, false, false, 1, end - 0.9)
      const p = d.player
      p.x = x
      p.y = d.mountain.height(x, p.s)
      d.tick({ ...idleInput, jump, tuck: 1 })
      while (p.s < end) d.tick({ ...idleInput, tuck: 1 })
      assert.equal(d.phase, 'arrival')
      assert.equal(!p.grounded, jump)
      const last = d.last!
      while (d.phase === 'arrival' && d.clock < 6) d.tick(idleInput)
      assert.equal(p.grounded, true)
      assert(p.s < 3360, 'stop racing before occupied square: ' + p.s)
      advance(d, 21)
      assert.equal(p.elapsed, last.seconds)
      assert.equal(d.laps.length, 1)
      assert.equal(d.last, last)
      assert.equal(d.nearby, 'board')
      assert.equal(p.speed, 0)
      assert.equal(p.y, floor)
    }
})

test('brake to a stop, push and turn around, then return from the café to the same rack', () => {
  const d = new Day()
  run(d)
  advance(d, 5, { brake: 1 })
  const p = d.player
  assert.equal(p.speed, 0)
  assert.equal(d.nearby, undefined)
  const old = p.s
  advance(d, 0.4, { tuck: 1 })
  assert(p.s > old + 1)
  advance(d, 0.6, { brake: 1 })
  assert.equal(p.speed, 0)
  const heading = p.heading
  advance(d, 1.3, { turn: -1 })
  assert(Math.abs(p.heading - heading) > Math.PI)
  const before = p.s
  advance(d, 0.44, { tuck: 1 })
  assert(p.s < before)
  to(d, 'cafe')
  to(d, 'lift')
  to(d, 'cafe')
  d.visit('cafe')
  assert.equal(d.phase, 'cafe')
  advance(d, 10, { turn: 1, tuck: 1 })
  d.leaveCafe()
  assert.equal(d.phase, 'plaza')
  assert.deepEqual([p.x, p.s], stops.cafe)
  assert.equal(p.speed, 0)
  to(d, 'board')
  d.finish()
  assert.equal(d.phase, 'done')
  assert.equal(d.vertical, 1175)
})

test('full and skipped returns agree, retries keep the log, a new day starts clean', () => {
  const d = new Day()
  for (let i = 1; i <= 5; i++) {
    run(d, i % 2 === 0)
    advance(d, 15)
    assert.equal(d.nearby, 'board')
    to(d, 'lift')
    d.visit('lift')
    assert.equal(d.phase, 'ride')
    advance(d, 0.1)
    if (i % 2 === 0) d.completeRide()
    else advance(d, d.trip.duration)
    assert.equal(d.phase, 'roundhouse')
    advance(d, 3, { turn: 1, jump: true, tuck: 1 })
    const p = d.player
    assert.deepEqual([p.s, p.x, p.elapsed, p.speed, p.heading, p.jumpBuffer], [0, 0, 0, 0, 0, 0])
    assert.equal(d.laps.length, i)
    assert.equal(d.vertical, i * 1175)
    d.start()
    advance(d, 1)
    assert.equal(d.laps.length, i)
  }
  d.finish()
  assert.equal(d.phase, 'done')
  assert.equal(d.vertical, 5875)
  d.newDay()
  assert.equal(d.vertical, 0)
  assert.equal(d.phase, 'title')
  assert.equal(d.last, undefined)
})

test('the village ride and its shortcuts lead to the same walk, return and first timed descent', () => {
  const d = new Day()
  const downhill = fromMidstation.village
  for (const skip of [0, 1, downhill.approach + 1, downhill.duration]) {
    d.newDay()
    d.rideToVillage()
    assert.equal(d.phase, 'ride')
    assert.equal(d.trip, downhill)
    advance(d, skip, { tuck: 1, turn: 1 })
    if (skip < downhill.duration) {
      assert.equal(d.phase, 'ride')
      d.completeRide()
    }
    assert.equal(d.phase, 'plaza')
    const p = d.player
    const spawn = [p.x, p.y, p.s, p.heading]
    advance(d, 1)
    assert.deepEqual([p.x, p.y, p.s, p.heading], spawn)
    assert(p.walking && d.canChange && !d.nearby)
    assert.equal(p.y, floor)
    assert.deepEqual([p.elapsed, p.speed, d.vertical, d.gateCount, d.laps.length], [0, 0, 0, 0, 0])
    d.finish()
    assert.equal(d.phase, 'plaza')
    advance(d, 1.6, { turn: 1, look: p.heading })
    assert.equal(d.nearby, 'lift')
    d.visit('lift')
    assert.equal(d.trip, uphill)
    advance(d, uphill.duration)
    assert.equal(d.phase, 'roundhouse')
    assert(!d.player.walking)
    assert.equal(d.player.s, 0)
    assert.equal(d.last, undefined)
  }
  d.start()
  d.rideToVillage()
  d.completeRide()
  assert.equal(d.phase, 'run')
  assert.equal(run(d, false, false, 1), 0)
  assert.equal(d.laps.length, 1)
  assert.equal(d.vertical, 1175)
})

test('the midstation is optional even at full tuck and preserves an interrupted jump', () => {
  const d = new Day()
  assert(Math.abs(mid.s / end - 0.5) < 0.02)
  d.start()
  d.stopAtMidstation()
  d.rideFromMidstation('village')
  assert.equal(d.phase, 'run')
  run(d, false, true, 1, mid.s - 68)
  assert(d.nearMidstation)
  d.tick({ ...idleInput, jump: true, tuck: 1 })
  const p = d.player
  assert(!p.grounded)
  const at = { ...p },
    here = structuredClone(d.location)
  d.stopAtMidstation()
  assert.equal(d.phase, 'station')
  assert(!d.nearMidstation)
  assert.notEqual(d.subject, p)
  assert.equal(d.subject.speed, 0)
  advance(d, 9, { tuck: 1, turn: 1, brake: 1, jump: true })
  d.keepSkiing()
  assert.equal(d.phase, 'run')
  assert.equal(d.subject, p)
  assert.equal(d.clock, p.elapsed)
  assert.deepEqual({ ...p }, at)
  assert.deepEqual(d.location, here)
  advance(d, 1)
  assert(p.s > at.s && p.grounded && d.highestJump > 0)
  run(d, true, true, 1, mid.s + 25)
  d.stopAtMidstation()
  assert.equal(d.phase, 'run')
  assert.equal(d.laps.length, 0)
})

test('each half ride and its skip end at the correct station with only finished runs logged', () => {
  const d = new Day()
  run(d, false, true)
  const completed = structuredClone(d.laps)
  assert.equal(completed.length, 1)
  for (const where of ['village', 'summit'] as const) {
    for (const skip of [true, false]) {
      run(d, false, true, 1, mid.s - 48)
      assert(d.gateCount > 0)
      d.stopAtMidstation()
      d.rideFromMidstation(where)
      const trip = fromMidstation[where]
      assert.equal(d.phase, 'ride')
      assert.equal(d.trip, trip)
      advance(d, skip ? 1.5 : trip.duration)
      if (skip) d.completeRide()
      assert.equal(d.phase, where === 'village' ? 'plaza' : 'summit')
      assert.equal(d.player.walking, where === 'village')
      assert.equal(d.trip, uphill)
      assert.equal(d.player.elapsed, 0)
      assert.equal(d.gateCount, 0)
      assert.deepEqual(d.laps, completed)
      if (where === 'village') {
        assert(d.canChange && !d.nearby)
        advance(d, 1.6, { turn: 1, look: d.player.heading })
        d.visit('lift')
        assert.equal(d.phase, 'ride')
        assert.equal(d.trip, uphill)
        d.completeRide()
        assert.equal(d.phase, 'roundhouse')
      }
    }
  }
  run(d, true, true)
  assert.equal(d.laps.length, 2)
  assert.equal(d.last?.name, 'Fir Glade')
})

test('the pause shortcut clears only the current descent, including when on a lift', () => {
  const d = new Day()
  run(d, false, true, 1, 220)
  d.goToVillage()
  const first = d.player
  assert(first.walking && d.canChange)
  assert.equal(d.vertical, 0)
  assert.equal(d.last, undefined)
  run(d, false, true)
  const saved = structuredClone(d.laps)
  for (const source of ['run', 'station', 'ride']) {
    run(d, false, true, 1, mid.s - 30)
    if (source !== 'run') d.stopAtMidstation()
    if (source === 'ride') d.rideFromMidstation('summit')
    assert.equal(d.phase, source)
    d.goToVillage()
    advance(d, 0.6)
    assert.equal(d.phase, 'plaza')
    assert(d.player.walking && d.canChange)
    assert.deepEqual([d.player.s, d.player.x, d.player.heading], [first.s, first.x, first.heading])
    assert.equal(d.player.elapsed, 0)
    assert.equal(d.player.speed, 0)
    assert.equal(d.gateCount, 0)
    assert.equal(d.trip, uphill)
    assert.deepEqual(d.laps, saved)
    assert.equal(d.vertical, saved[0].drop)
  }
})

test('bumping the station corner cannot displace the skier farther than one step', () => {
  const d = new Day()
  run(d)
  advance(d, 16)
  const p = d.player
  p.x = 15.84
  p.s = 3378
  p.heading = Math.PI / 2
  for (let i = 0; i < 250; i++) {
    const { s, x } = p
    d.tick({ ...idleInput, tuck: 1 })
    assert(Math.hypot(p.x - x, p.s - s) <= 7.01 * step)
  }
  to(d, 'lift')
})
