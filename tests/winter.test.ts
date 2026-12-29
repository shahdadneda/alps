import test from 'node:test'
import assert from 'node:assert/strict'
import { Day, idleInput } from '../src/day'
import { Skier, powderDepth, step } from '../src/skier'
import { Whistler, dock } from '../src/whistler'
import { clamp } from '../src/maths'
import { lane, place, routes, retire, trafficTime } from '../src/locals'
import { pictureTime, Lookouts } from '../src/people'
import * as T from 'three'
import { Light } from '../src/light'
import { Spray, Tracks } from '../src/snow'
import { monument, walkTo } from '../src/stroll'

const m = new Whistler()
const light = new Light(new T.Texture())

test('evening light stays fixed and cached shadows retain the matching projection while visitors move', () => {
  const u = light.ground.uniforms
  const spray = new Spray(light)
  const sun = u.sun.value.clone(),
    orb = u.orb.value.clone()
  const colors = u.pal.value.map((c: T.Vector3) => c.toArray())
  const shadow = light.aim(0, 0, 0, 0).clone()
  const powder = u.powder.value
  assert(Math.abs(u.orb.value.y - 0.162) < 0.001)
  assert(u.sun.value.y < 0.21 && u.sun.value.y > 0.18)
  assert(shadow.equals(light.aim(3, 0, 40, 12, true, 0, false)))
  assert.equal(u.time.value, 12)
  assert.equal(u.skier.value.x, 3)
  assert(!shadow.equals(light.aim(3, 0, 40, 12.03)))
  for (const material of [
    light.ground,
    light.prop,
    light.rider,
    light.tree,
    light.local,
    light.metal,
    spray.material,
  ]) {
    assert.equal(material.uniforms.evening.value, 1)
  }
  assert(sun.distanceTo(u.sun.value) < 1e-9 && orb.distanceTo(u.orb.value) < 1e-9)
  assert.deepEqual(
    colors,
    u.pal.value.map((c: T.Vector3) => c.toArray()),
  )
  assert.equal(powder, u.powder.value)
})

test('spray fans off the loaded edge, builds under pressure and stops in the air or on foot', () => {
  function plume(props: Partial<Skier>, hz = 60) {
    const p = Object.assign(new Skier(m), { speed: 23, powder: 0.38 }, props)
    const spray = new Spray(light)
    for (let frame = 0; frame < hz / 2; frame++) spray.emit(p, 1 / hz, frame / hz)
    const a = spray.geometry.getAttribute('attrs'),
      v = spray.geometry.getAttribute('launch')
    let mist = 0,
      crystals = 0,
      drift = 0
    for (let j = 0; j < a.count; j++) {
      if (!a.getY(j)) continue
      if (a.getX(j) > 0.075) mist++
      else crystals++
      drift += v.getX(j)
    }
    return { drift, count: mist + crystals, mist, crystals }
  }
  const steady = plume({}),
    turn = plume({ edge: 1 })
  assert(turn.mist > steady.mist * 2 && turn.crystals > steady.crystals * 2)
  assert(turn.drift < 0 && plume({ edge: -1 }).drift > 0)
  assert(plume({ powder: 0.95 }).count > steady.count)
  assert(plume({ landing: 1 }).count > turn.count)
  assert(plume({ brake: 1 }).count > steady.count)
  for (const hz of [30, 120, 144]) assert(Math.abs(turn.count - plume({ edge: 1 }, hz).count) <= 1)
  for (const option of [{ grounded: false }, { walking: true }, { speed: 0 }])
    assert.equal(plume(option).count, 0)
})

test('the tracks leave a gap at a jump, clear on reset and stay off the walkways', () => {
  const p = new Skier(m),
    trail = new Tracks(light)
  const array = trail.geometry.getAttribute('position').array
  for (let i = 0; i < 3; i++) {
    p.s = i
    trail.mark(p, m)
  }
  const before = array.slice()
  assert(array.some((value) => value !== 0))
  p.s = 4
  p.grounded = false
  trail.mark(p, m)
  p.s = 16
  p.grounded = true
  trail.mark(p, m)
  assert.deepEqual(array, before)
  p.s = 17
  trail.mark(p, m)
  assert.notDeepEqual(array, before)
  trail.reset()
  p.walking = true
  for (let i = 0; i < 10; i++) {
    p.s = 3350 + i
    trail.mark(p, m)
  }
  assert(!array.some(Boolean))
})

test('powder packs down along the travelled line and at the base', () => {
  for (let s = 60; s < 3150; s += 3) {
    const centre = m.line(s)
    assert(powderDepth(m, centre - m.width(s), s) > powderDepth(m, centre, s) + 0.225)
    for (const x of [centre, centre + m.branch(s), centre - 28]) {
      const d = powderDepth(m, x, s)
      assert(d >= 0 && d <= 1)
      assert(Math.abs(d - powderDepth(m, x, s + 0.12)) < 0.04)
    }
  }
  assert.equal(powderDepth(m, 0, 0), 0)
  assert.equal(powderDepth(m, 0, dock), 0)
  let main = 0,
    fir = 0
  for (let s = 1850; s <= 2100; s++) {
    main += powderDepth(m, m.line(s), s)
    fir += powderDepth(m, m.line(s) + m.branch(s), s)
  }
  assert(fir > 1.4 * main)
})

test('increased powder resistance costs speed without steering or disturbing airtime', () => {
  const run = (depth: number, jump: boolean) => {
    const p = new Skier(m)
    p.s = 815
    p.x = m.line(p.s)
    p.speed = 24
    p.y = m.height(p.x, p.s)
    Object.defineProperty(p, 'powder', { get: () => depth, set: () => {} })
    p.update({ ...idleInput, jump })
    for (let k = 0; k < 35; k++) p.update(idleInput)
    assert.equal(p.heading, 0)
    return p
  }
  assert(run(0.95, false).speed < run(0.38, false).speed)
  const a = run(0.98, true)
  assert(!a.grounded)
  const b = a.speed
  a.update(idleInput)
  assert.equal(a.speed, b)
})

test('ski traffic clears trees, lift towers, the finish and the rings', () => {
  assert.equal(routes.length, 24)
  for (const [i, r] of routes.entries()) {
    for (let s = place(r, trafficTime.summit); s < 3369; s += 0.5) {
      const x = lane(m, s, i)
      if (s > 3281 && s < 3303) assert(Math.abs(x) < 8.4)
      if (Math.abs(s - monument.s) < 2) assert(Math.abs(x - monument.x) > 5)
      m.visit(x, s, 2, (ob, dx, ds) => {
        assert(Math.hypot(dx, ds) > ob.radius + 1.21, `${i} near ${ob.type} at ${s}`)
      })
    }
  }
})

test('moving lines give the waiting groups room for their skis', () => {
  const lookouts = new Lookouts(m, light)
  assert.equal(lookouts.children.length, 25)
  // Sample slightly ahead and behind, including diagonal approaches.
  for (let s = 0; s < 3300; s += 100) {
    lookouts.update(s, 0)
    for (const person of lookouts.children) {
      if (!person.visible) continue
      const { x, z } = person.position
      m.visit(x, -z, 2, (p, dx, ds) => assert(Math.hypot(dx, ds) > p.radius + 1.22))
      for (const [i, r] of routes.entries()) {
        if (place(r, trafficTime.summit) > -z + 3) continue
        for (let d = -3; d < 3; d += 0.1) {
          const clearance = Math.hypot(lane(m, -z + d, i) - x, d)
          assert(clearance > 2.18, `${i} at ${-z} gap ${clearance}`)
        }
      }
    }
  }
})

test('regulars stay separated all the way through the runout', () => {
  const positions = routes.map(() => ({ s: 0, x: 0 }))
  let min = Infinity
  const duration = Math.max(...routes.map((r) => (retire - r.start) / r.speed))
  for (let t = trafficTime.summit; t < duration; t += 0.05) {
    for (const [i, r] of routes.entries()) {
      const a = positions[i]
      if (r.start + t * r.speed > retire) {
        a.s = Infinity
        continue
      }
      a.s = place(r, t)
      a.x = lane(m, a.s, i)
      for (let j = 0; j < i; j++) {
        const b = positions[j]
        if (Math.abs(a.s - b.s) < min) min = Math.min(min, Math.hypot(a.s - b.s, a.x - b.x))
      }
    }
  }
  assert(min > 2.25, 'Closest approach ' + min)
})

test('both lines encounter nearby traffic upright and tucked', () => {
  for (const tuck of [0, 1])
    for (const glade of [false, true]) {
      const day = new Day()
      day.start('roundhouse')
      const p = day.player
      const encountered = new Set<number>()
      let tick = 0
      while (day.phase === 'run' && p.elapsed < 230) {
        const ahead = p.s + 22
        const target = m.line(ahead) + (glade ? m.branch(ahead) : 0)
        const turn = clamp(3.72 * (Math.atan2(target - p.x, 22) - p.heading), -1, 1)
        day.tick({ ...idleInput, tuck, turn })
        if (tick++ % 24) continue
        for (const [i, r] of routes.entries()) {
          const s = place(r, p.elapsed),
            ds = s - p.s
          if (ds < 0 || ds > 48) continue
          const dx = lane(m, s, i) - p.x
          if (Math.hypot(dx, ds) < 48 && Math.abs(Math.atan2(dx, ds + 6) - p.heading) < 0.65)
            encountered.add(i)
        }
      }
      assert.equal(day.phase, 'arrival')
      assert(encountered.size >= 16, `encounters ${encountered.size}`)
      const time = p.elapsed
      for (let i = 0; i < 360; i++) day.tick(idleInput)
      assert.equal(time, p.elapsed)
      assert(Math.abs(day.runoutTime - 3) < 0.0001)
      day.start('roundhouse')
      assert.equal(day.runoutTime, 0)
    }
})

test('two parties share the photo spot at different times', () => {
  const times = [0, 0]
  for (let t = 0; t < 54; t += 0.05) {
    let active = 0
    for (const group of [0, 1]) {
      const { pose } = pictureTime(t, group)
      if (pose > 0) {
        active++
        times[group] += 0.05
      }
    }
    assert(active <= 1)
  }
  for (const t of times) assert(t > 5 && t < 8)
})

test('the rings are solid on foot and leave room to pass on either side', () => {
  for (const sign of [-1, 1]) {
    let x = monument.x,
      s = monument.s + sign * 6
    for (let i = 0; i < 300; i++) ({ x, s } = walkTo(x, s, 0, -sign * 0.038))
    assert((s - monument.s) * sign > 1)
    for (let i = 0; i < 137; i++) ({ x, s } = walkTo(x, s, 0.036 * sign, -0.003 * sign))
    for (let i = 0; i < 130; i++) ({ x, s } = walkTo(x, s, 0, -sign * 0.038))
    assert((s - monument.s) * sign < -2)
  }
})

test('a glide from a wide finish reaches the board past the monument', () => {
  const d = new Day()
  for (const x of [-48, -29, -26, -23, -20, -17, -5, 0]) {
    for (const s of [3319, 3330, 3341, 3344, 3349, 3353]) {
      d.start('roundhouse')
      d.phase = 'plaza'
      d.player.x = x
      d.player.s = s
      for (let i = 0; i < Math.round(22 / step); i++) {
        d.tick(idleInput)
        if (Math.abs(d.player.s - monument.s) < 1.7) assert(Math.abs(d.player.x - monument.x) > 4.56)
      }
      assert(d.nearby === 'board', `${x}, ${s} stopped at ${d.player.x} ${d.player.s}`)
    }
  }
})
