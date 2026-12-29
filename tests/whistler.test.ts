import test from 'node:test'
import assert from 'node:assert/strict'
import { Day, idleInput } from '../src/day'
import { Skier, step, type Control } from '../src/skier'
import { Chase } from '../src/camera'
import { Orbit } from '../src/orbit'
import { WalkFrame } from '../src/input'
import { Whistler, bends, end, lips, dock, floor, peak, starts } from '../src/whistler'
import { random } from '../src/maths'
import { walkTo } from '../src/stroll'

const m = new Whistler()
function skier(s: number, x = m.line(s), speed = 23) {
  const p = new Skier(m)
  p.s = s
  p.x = x
  p.y = m.height(x, s)
  p.speed = speed
  return p
}
function advance(p: Skier, seconds: number, ctrl: Partial<Control> = {}) {
  const input = { ...idleInput, ...ctrl }
  for (let i = 0; i < Math.round(seconds / step); i++) p.update(input)
}
const close = (a: number, b: number, epsilon = 1e-8) =>
  assert(Math.abs(a - b) < epsilon, `${a} expected ${b}`)

test('W from rest stays straight. Tuck has no lateral component anywhere on either piste', () => {
  const p = skier(0, 0, 4.2)
  advance(p, 7, { tuck: 1 })
  assert(p.s > 55)
  assert.equal(p.x, 0)
  assert.equal(p.heading, 0)
  for (let s = peak; s < end - 12; s += 7)
    for (const offset of [-4, 0, 4, m.branch(s)]) {
      const p = skier(s, m.line(s) + offset),
        x = p.x
      advance(p, 0.29, { tuck: 1 })
      assert.equal(p.heading, 0)
      assert.equal(p.x, x, 's=' + s)
    }
})
test('each start eases from the waiting view into a straight tuck without a camera cut', () => {
  const d = new Day()
  for (const origin of ['midstation', 'roundhouse', 'summit'] as const) {
    for (const [width, height, fps] of [
      [1440, 900, 60],
      [320, 740, 30],
    ])
      for (const wide of [false, true]) {
        const cam = new Chase()
        cam.wide = wide
        cam.resize(width, height)
        d.ready(false, origin)
        cam.update(d.player, d.mountain, 0, 0, true, true)
        const eye = cam.eye
        let yaw = eye.rotation.y,
          pitch = eye.rotation.x,
          fov = eye.fov
        d.start()
        const p = d.player
        const dt = 1 / fps
        const duration = origin === 'summit' ? 19 : 8
        for (let frame = 1; frame <= duration * fps; frame++) {
          for (let j = 0; j < 120 / fps; j++) d.tick({ ...idleInput, tuck: 1 })
          cam.update(p, d.mountain, dt, p.elapsed, false, false, false, undefined, origin)
          assert.equal(p.hit, 0)
          close(p.heading, starts[origin].heading)
          close(eye.rotation.z, 0)
          assert(Math.abs(eye.rotation.y - yaw) < 0.61 * dt)
          assert(Math.abs(eye.rotation.x - pitch) < (p.elapsed <= 1.4 ? 0.23 : 0.105) * dt)
          assert(Math.abs(eye.fov - fov) < 15 * dt)
          assert(eye.position.y - d.mountain.height(eye.position.x, -eye.position.z) > 0.68)
          if (p.elapsed > 1.4) close(-eye.rotation.y, p.heading)
          yaw = eye.rotation.y
          pitch = eye.rotation.x
          fov = eye.fov
        }
        if (origin === 'summit') assert(p.s > 15, 'W alone should clear Roundhouse')
      }
  }
})

test('after either turn skis hold the achieved traverse, including while W changes state', () => {
  for (const side of [-1, 1]) {
    const p = skier(365)
    advance(p, 0.44, { turn: side })
    assert(p.heading * side > 0.21)
    const { x, s, heading } = p
    for (const tuck of [1, 0, 1]) advance(p, 0.25, { tuck })
    assert.equal(p.heading, heading)
    assert.equal(p.hit, 0)
    close((p.x - x) / (p.s - s), Math.tan(heading))
    advance(p, 0.82, { turn: -side })
    assert(p.heading * side < -0.18)
  }
})
test('a fast forced turn skids and loses speed, takeoff preserves the line, no impact steers', () => {
  const turn = skier(211, m.line(211), 31),
    straight = skier(211, m.line(211), 31)
  advance(turn, 0.51, { turn: 1, tuck: 1 })
  advance(straight, 0.51, { tuck: 1 })
  assert(turn.speed < straight.speed - 0.9 && turn.skid > 0.2)
  turn.update({ ...idleInput, jump: true })
  const heading = turn.heading
  advance(turn, 0.46, { turn: -1 })
  assert(!turn.grounded && turn.heading === heading)
  const tree = m.props.find(
    (t) => t.type === 'fir' && t.s > 1200 && t.s < 1800 && Math.abs(t.x - m.line(t.s)) < 35,
  )!
  const b = skier(tree.s - tree.radius - 0.415, tree.x + 0.03)
  advance(b, 0.12, { tuck: 1 })
  assert(b.hit > 0 && b.speed < 4)
  assert.equal(b.heading, 0)
  advance(b, 1, { turn: 1 })
  assert(b.heading > 0.48)
})
test('angle of travel changes the work of gravity. Brake holds, releasing allows a fresh push', () => {
  const a = skier(242),
    b = skier(242)
  b.heading = 1.27
  advance(a, 0.65)
  advance(b, 0.65)
  assert(a.speed > b.speed + 0.57)
  advance(a, 2.75, { brake: 1 })
  const { s, x } = a
  advance(a, 1, { brake: 1 })
  assert.equal(s, a.s)
  assert.equal(x, a.x)
  advance(a, 1.25, { tuck: 1 })
  assert(a.speed > 4)
})
test('rejoin is explicit and never advances the timer, distance or checkpoint', () => {
  const d = new Day()
  d.start('roundhouse')
  for (let i = 0; i < 4230; i++) d.tick({ ...idleInput, tuck: 1 })
  const old = d.player
  d.rejoin()
  const p = d.player
  assert.equal(old.elapsed, p.elapsed)
  assert.equal(old.distance, p.distance)
  assert.equal(old.s, p.s)
  assert.equal(old.top, p.top)
  assert.equal(p.x, m.line(old.s))
  assert(p.grounded && !p.hit && p.speed > 0)
  assert.equal(d.phase, 'run')
})
test('turn geometry includes all three sections, smooth joins, optional rollers, glade and grove scale', () => {
  const changes = bends.slice(1, -1).filter(([, x], j) => (x - bends[j][1]) * (bends[j + 2][1] - x) < 0)
  for (const [lo, hi] of [
    [0, 1200],
    [1200, 2476],
    [2476, 3300],
  ])
    assert(changes.filter(([s]) => s >= lo && s < hi).length >= 4)
  for (let s = 1; s < 3300; s++) assert(Math.abs(m.line(s) - m.line(s - 1)) < 0.72)
  const trees = m.props.filter((p) => p.type === 'fir' && p.s > 80 && p.s < 3150)
  assert(trees.filter((p) => p.size < 3).length > 160)
  assert(trees.filter((p) => p.size > 21).length > 160)
  let launched = 0
  for (const [s, x] of lips) {
    const p = skier(s - 12, m.line(s) + x, 26)
    advance(p, 0.61)
    if (!p.grounded) launched++
  }
  assert(launched >= 4)
})
test('an orbit follows the shortest arc, re-grab is continuous and settles exactly at 30–144 Hz', () => {
  for (const hz of [30, 60, 90, 120, 144])
    for (const amount of [-7.6, -3.72, -0.29, 0.31, 3.58, 12.97]) {
      const o = new Orbit()
      o.grab()
      o.drag((amount * 528) / Math.PI, 9000, 1200, 800)
      for (let i = 0; i < hz * 3.4; i++) {
        const old = o.yaw
        o.update(1 / hz)
        assert(Math.abs(o.yaw - old) * hz < 5.301)
      }
      assert(o.tilt <= 0.82)
      close(o.yaw, amount, 1e-4)
      const start = o.yaw
      o.release()
      close(Math.cos(start), Math.cos(o.yaw))
      assert(Math.abs(o.yaw) <= Math.PI)
      for (let i = 0; i < hz * 3; i++) {
        const old = o.yaw
        o.update(1 / hz)
        assert(Math.abs(o.yaw) <= Math.abs(old))
        assert(Math.abs(o.yaw - old) * hz < 2.12)
        if (i === Math.floor(hz * 0.31)) {
          const angle = o.yaw
          o.grab()
          o.update(1 / hz)
          assert.equal(o.yaw, angle)
          o.release()
        }
      }
      assert.equal(o.yaw, 0)
      assert.equal(o.tilt, 0)
      assert(!o.active)
    }
})
test('automatic follow centres the rider through turns with no roll, skid kick or speed zoom', () => {
  const cam = new Chase()
  cam.resize(1440, 932)
  const p = skier(0, 0, 4.2)
  cam.update(p, m, 0, 0, true, true)
  for (let i = 0; i < 600; i++) {
    advance(p, 1 / 60, { tuck: i % 160 < 80 ? 1 : 0, turn: Math.sign(Math.sin(i * 0.049)) })
    if (i === 150) p.hit = 1
    cam.update(p, m, 1 / 60, p.elapsed, false)
    assert.equal(cam.eye.fov, 62)
    close(cam.eye.rotation.z, 0)
    const dx = p.x - cam.eye.position.x,
      ds = p.s + cam.eye.position.z
    close(Math.atan2(dx, ds), -cam.eye.rotation.y)
    assert(Math.abs(cam.bearing - p.heading) < 0.22)
  }
})
test('free look stays above snow, including every approach, uphill, downhill and across the hill', () => {
  const cam = new Chase(),
    rng = random(610)
  for (let s = 0; s < 3300; s += 11) {
    const p = skier(s, m.line(s) + (rng() - 0.5) * 36)
    cam.update(p, m, 0, 0, false, true)
    cam.orbit.grab()
    cam.orbit.drag((rng() - 0.5) * 1560, (rng() - 0.5) * 1440, 1280, 820)
    cam.update(p, m, 0.25, 0, false)
    const { x, y, z } = cam.eye.position
    assert(y >= m.height(x, -z) + 0.75)
    close(cam.eye.rotation.z, 0)
    assert(Number.isFinite(cam.eye.rotation.x))
  }
})
function village() {
  const d = new Day()
  d.start('roundhouse')
  const p = d.player
  p.s = 3299.98
  p.y = m.height(0, p.s)
  p.speed = 19
  const keys = (seconds: number, patch: Partial<Control> = {}) => {
    const input = { ...idleInput, ...patch }
    for (let i = 0; i < Math.round(seconds / step); i++) d.tick(input)
  }
  keys(15)
  d.changeGear()
  assert(p.walking && d.phase === 'plaza')
  return { d, p, keys }
}
test('walk past the board, through Village Stroll, and return to re-equip with a frozen lap', () => {
  const { p, d, keys } = village(),
    time = p.elapsed
  d.headTo('lift')
  assert(!d.travelling)
  keys(1.43, { turn: 1 })
  keys(0.23)
  keys(10.3, { tuck: 1 })
  keys(0.33)
  assert(p.s > dock + 12.5)
  assert.equal(d.canChange, false)
  d.changeGear()
  assert(p.walking)
  keys(1, { turn: -1 })
  keys(0.35)
  keys(4.26, { tuck: 1 })
  assert(p.s > dock + 23)
  keys(1.18, { turn: 0.65 })
  keys(0.25)
  keys(13.1, { brake: 1 })
  keys(0.8)
  assert(p.s < 3378 && d.canChange)
  assert(p.stride > 50 && p.speed === 0 && p.y === floor)
  d.changeGear()
  assert(!p.walking)
  assert.equal(p.elapsed, time)
  assert.equal(d.laps.length, 1)
  assert.equal(d.last?.seconds, time)
})
test('camera relative walking, diagonal speed, board collision, café return on foot and boarding', () => {
  const { p, d, keys } = village()
  const s = p.s
  keys(1.4, { tuck: 1, look: Math.PI / 2 })
  assert(p.x > 3)
  close(p.s, s)
  keys(1.4, { turn: -1 })
  keys(0.8)
  keys(0.5, { turn: 1, tuck: 1 })
  assert(p.speed > 2.5 && p.speed < 2.63)
  keys(0.8, { turn: -0.45 })
  keys(7, { tuck: 1 })
  keys(0.5)
  assert(p.s > 3381 && p.s < 3382)
  assert.equal(d.nearby, 'board')
  keys(3.2, { brake: 1 })
  keys(0.61)
  keys(6.55, { turn: -1 })
  keys(0.52)
  assert.equal(d.nearby, 'cafe')
  const x = p.x
  d.visit('cafe')
  keys(4)
  d.leaveCafe()
  assert(p.walking)
  close(p.x, x)
  keys(15.6, { turn: 1 })
  keys(0.39)
  assert.equal(d.nearby, 'lift')
  d.visit('lift')
  keys(14.3)
  assert.equal(d.phase, 'roundhouse')
  assert(!d.player.walking)
})
test('a walking step slides along obstructions without pushing the avatar across them', () => {
  const rng = random(424)
  let x = 0,
    s = 3373
  for (let i = 0; i < 170; i++) {
    const a = 6.28 * rng()
    for (let j = 0; j < 330; j++) {
      const next = walkTo(x, s, 0.021 * Math.sin(a), 0.021 * Math.cos(a))
      assert(Math.hypot(next.x - x, next.s - s) < 0.02101)
      x = next.x
      s = next.s
      assert(x >= -29 && x <= 30 && s >= end && s <= dock + 28.8)
    }
  }
})

test('full descents with repeated jumps stay clear and the automatic pitch stays gentle', () => {
  const cam = new Chase()
  for (const glade of [0, 1])
    for (const tuck of [0, 1]) {
      const p = new Skier(m)
      p.launch()
      cam.update(p, m, 0, 0, false, true)
      let pitch = cam.eye.rotation.x,
        ticks = 0,
        turn = 0,
        peak = 0
      const next = (s: number) => m.line(s) + glade * m.branch(s)
      while (p.s < end && p.elapsed < 215) {
        if (ticks % 24 === 0) {
          const err = Math.atan2(next(p.s + 24) - p.x, 24) - p.heading
          turn = Math.abs(err) > 0.06 ? Math.sign(err) : 0
        }
        p.update({ turn, tuck, brake: 0, jump: ticks % 1691 === 1547 })
        assert.equal(p.hit, 0)
        assert(Math.abs(p.x - next(p.s)) < 7)
        if (++ticks % 2 === 0) {
          cam.update(p, m, step * 2, p.elapsed, false)
          peak = Math.max(peak, (Math.abs(cam.eye.rotation.x - pitch) * 60 * 180) / Math.PI)
          assert(Math.abs(cam.bearing - p.heading) < 0.22)
          close(cam.eye.rotation.z, 0)
          pitch = cam.eye.rotation.x
        }
      }
      assert(p.s >= end && p.float > 5)
      // A tuning regression guard, not a physiological threshold.
      assert(peak < 6, `abrupt slope transition at ${peak} degrees/second`)
    }
})
test('a glancing walk past the street light slides clear, a direct walk stops', () => {
  for (const start of [3.54, 4]) {
    let pos = { x: start, s: dock + 21 }
    for (let j = 0; j < 250; j++) {
      pos = walkTo(pos.x, pos.s, 0, -0.021)
      assert(Math.hypot(pos.x - 4, pos.s - dock - 19) > 0.4799)
    }
    if (start === 4) close(pos.s, dock + 19.48)
    else assert(pos.s < dock + 16.1 && pos.x < 3.54)
  }
})
test('off-slope release and jumps preserve the same line at 30, 60 and 120 frames per second', () => {
  const simulate = (fps: number) => {
    const cam = new Chase(),
      p = skier(695)
    const results: number[] = []
    cam.update(p, m, 0, 0, false, true)
    for (let frame = 0; frame < fps * 4; frame++) {
      for (let i = 0; i < 120 / fps; i++) {
        const j = frame * (120 / fps) + i
        p.update({ ...idleInput, tuck: 1, turn: j < 42 ? 1 : j >= 330 && j < 386 ? -1 : 0, jump: j === 78 })
      }
      if (frame === fps) {
        cam.orbit.grab()
        cam.orbit.drag(277, -34, 1440, 900)
      }
      if (frame === fps * 2) cam.orbit.release()
      cam.update(p, m, 1 / fps, p.elapsed, false)
      if ((frame + 1) % fps === 0) results.push(p.x, p.s, p.heading, p.speed)
    }
    assert.equal(cam.orbit.active, false)
    return results
  }
  const ref = simulate(120)
  assert.deepEqual(simulate(60), ref)
  assert.deepEqual(simulate(30), ref)
})
test('both ski lines, including the glade, retain a clear margin around every solid prop', () => {
  for (const prop of m.props) {
    if (!prop.radius || prop.s < 40 || prop.s > 3280) continue
    const dx = prop.x - m.line(prop.s)
    const margin = Math.min(Math.abs(dx), Math.abs(dx - m.branch(prop.s))) - prop.radius
    assert(margin > 8, `${prop.type} clearance ${margin} near ${prop.s}`)
  }
})

test('release locks on foot and follows turns on skis, even after turning under a held orbit', () => {
  for (const hz of [30, 60, 120, 144])
    for (const walking of [false, true]) {
      const cam = new Chase()
      const p = walking ? village().p : skier(1250, m.line(1250) + 27)
      p.heading = walking ? Math.PI - 0.2 : -0.42
      cam.update(p, m, 0, 0, false, true, walking)
      const frames = (seconds: number) => {
        for (let i = 0; i < seconds * hz; i++) cam.update(p, m, 1 / hz, 0, false, false, walking)
      }
      cam.orbit.grab()
      cam.orbit.drag(-245, 70, 1440, 932)
      frames(1.3)
      const held = cam.bearing
      p.heading = walking ? -Math.PI + 0.11 : 0.41
      frames(1.21)
      close(cam.bearing, held, 1e-7)
      cam.orbit.release()
      frames(0.33)
      p.heading += 0.17
      frames(2.6)
      assert(!cam.orbit.active)
      const centred = () => {
        const expected = walking ? held : p.heading
        const yaw = expected + cam.eye.rotation.y
        if (walking) {
          close(cam.walkBearing, held)
          close(cam.orbit.tilt, (70 * 1.7) / 932, 1e-6)
        }
        close(Math.cos(yaw), 1)
        close(Math.sin(yaw), 0)
        close(cam.eye.rotation.z, 0)
        const dx = p.x - cam.eye.position.x,
          ds = p.s + cam.eye.position.z
        close(dx * Math.cos(expected) - ds * Math.sin(expected), 0)
        assert(dx * Math.sin(expected) + ds * Math.cos(expected) > (walking ? 2.5 : 4.5))
      }
      centred()
      p.heading += 0.023
      frames(1.32)
      centred()
    }
})
test('the crest, body skid and held W cannot steer a stationary chase view', () => {
  const cam = new Chase()
  const p = skier(3000)
  p.heading = -0.41
  cam.update(p, m, 0, 0, false, true)
  for (let i = 0; i < 250; i++) {
    p.skid = Math.sin(0.11 * i)
    p.hit = Math.abs(p.skid)
    p.tuck = i % 2
    cam.update(p, m, 1 / 60, 0, false)
    close(cam.bearing, p.heading)
  }
})
test('a change across north or a half turn on foot has zero effect on the view', () => {
  for (const reduced of [false, true]) {
    const cam = new Chase(),
      p = village().p
    cam.reduced = reduced
    p.heading = Math.PI - 0.1
    cam.update(p, m, 0, 0, false, true, true)
    for (const target of [-Math.PI + 0.13, 0.13, -1.32, 0.01]) {
      const old = cam.bearing
      p.heading = target
      let travel = 0
      for (let i = 0; i < 226; i++) {
        const from = cam.bearing
        cam.update(p, m, 1 / 60, 0, false, false, true)
        const delta = Math.abs(cam.bearing - from)
        travel += delta
        assert(delta * 60 <= (reduced ? 1.351 : 2.121))
      }
      close(cam.bearing, old)
      close(travel, 0)
    }
  }
})
test('scroll is smooth, reversible and confined to the original near and wide cameras', () => {
  for (const walking of [false, true]) {
    const p = walking ? village().p : skier(875)
    const cam = new Chase()
    cam.resize(1440, 932)
    p.heading = 0.19
    cam.update(p, m, 0, 0, false, true, walking)
    const move = () => cam.update(p, m, 1 / 60, 0, false, false, walking)
    const boom = () => Math.hypot(p.x - cam.eye.position.x, p.s + cam.eye.position.z)
    for (let i = 0; i < 210; i++) move()
    const near = boom()
    close(near, walking ? 4.66 : 6.38, 1e-4)
    let prior = near
    for (const [amount, goal] of [
      [66, 0.1],
      [198, 0.4],
      [1e5, 1],
      [-33, 0.95],
      [-1e5, 0],
    ]) {
      cam.scroll(amount)
      close(cam.zoom, goal)
      for (let i = 0; i < 150; i++) {
        move()
        assert(boom() >= near - 1e-4 && boom() <= near + (walking ? 1.85 : 2.54) + 1e-4)
        assert((boom() - prior) * Math.sign(amount) >= -1e-7)
        close(cam.bearing, p.heading)
        prior = boom()
      }
      close(cam.eye.fov, 62 + 3 * goal)
      close(boom(), near + goal * (walking ? 1.85 : 2.54), 1e-4)
      assert(!cam.zooming)
    }
  }
})

test('holding a direction on foot cannot induce circular steering or pull a released turn back', () => {
  for (const turn of [-1, 1]) {
    const { p, d } = village(),
      frame = new WalkFrame()
    const cam = new Chase()
    p.heading = 0.16
    cam.update(p, m, 0, 0, false, true, true)
    const move = (seconds: number, side: number, forward: number) => {
      for (let i = 0; i < seconds / step; i++) {
        const c = { ...idleInput, turn: side, tuck: forward }
        frame.apply(c, cam.walkBearing, false)
        d.tick(c)
        if (i % 2) cam.update(p, m, step * 2, 0, false, false, true)
      }
    }
    move(2.8, turn, 0)
    close(p.heading, 0.16 + (turn * Math.PI) / 2, 1e-5)
    close(cam.bearing, 0.16)
    move(0.5, 0, 0)
    close(p.heading, 0.16 + (turn * Math.PI) / 2, 1e-5)
    const { x, s } = p
    move(0.9, 0, 1)
    close(p.heading, 0.16, 1e-4)
    close(Math.atan2(p.x - x, p.s - s), 0.16, 0.001)
    move(0.08, turn, 1)
    assert(Math.abs(p.heading - 0.16) > 0.08)
    move(1, 0, 1)
    close(p.heading, 0.16, 1e-5)
    move(1.3, 0, 0)
    close(cam.bearing, 0.16)
    close(cam.eye.rotation.y, -0.16)
  }
})
test('speed walking works via either Shift or two presses, ends on keyup and cannot leak into the next walk', () => {
  const { p, d } = village(),
    frame = new WalkFrame()
  const move = (shift = false, turn = 0) => {
    const c: Control = { ...idleInput, tuck: 1, turn }
    frame.apply(c, p.heading, shift)
    for (let i = 0; i < 100; i++) d.tick(c)
    return p.speed
  }
  frame.pressW(100)
  close(move(), 2.62, 0.001)
  frame.releaseW()
  frame.pressW(550)
  close(move(), 2.62, 0.001)
  frame.releaseW()
  frame.pressW(805)
  close(move(false, 1), 4.62, 0.001)
  frame.releaseW()
  close(move(), 2.62, 0.001)
  close(move(true), 4.62, 0.001)
  frame.pressW(1720)
  frame.reset()
  frame.pressW(1850)
  close(move(), 2.62, 0.001)
})
test('speed walking cannot boost a ski run', () => {
  const a = skier(380),
    b = skier(380)
  advance(a, 1.8, { turn: 0.2, tuck: 1, fast: true })
  advance(b, 1.8, { turn: 0.2, tuck: 1 })
  assert.deepEqual([a.speed, a.x, a.s, a.heading], [b.speed, b.x, b.s, b.heading])
})

test('ski camera returning while turning toward the held view never swings past the destination', () => {
  for (const hz of [30, 60, 120]) {
    const cam = new Chase(),
      p = skier(1250)
    p.heading = 0
    cam.update(p, m, 0, 0, false, true, true)
    cam.orbit.grab()
    cam.orbit.drag(312.5, 0, 1440, 932)
    for (let i = 0; i < hz; i++) cam.update(p, m, 1 / hz, 0, false, false, true)
    cam.orbit.release()
    let low = Infinity,
      high = -Infinity
    for (let i = 0; i < 3.5 * hz; i++) {
      p.heading = Math.min(Math.PI / 2, p.heading + 8.5 / hz)
      cam.update(p, m, 1 / hz, 0, false, false, true)
      low = Math.min(low, cam.bearing)
      high = Math.max(high, cam.bearing)
    }
    assert(high < Math.PI / 2 + 0.0001, 'overshoot ' + high)
    assert(low > Math.PI / 2 - 0.14, 'wrong-way drift ' + low)
    close(cam.bearing, p.heading)
  }
})

test('hard traverses leaving the trail retain a level horizon and clear the bank by the tarn', () => {
  let peak = 0
  for (let s = 30; s < 3250; s += 73)
    for (const side of [-1, 1]) {
      const p = skier(s, m.line(s), 19),
        cam = new Chase()
      cam.update(p, m, 0, 0, false, true)
      for (let i = 0; i < 270; i++) {
        const old = cam.eye.rotation.x,
          turn = side * (i < 106 ? 1 : i < 178 ? 0 : -1)
        advance(p, 1 / 60, { turn })
        cam.update(p, m, 1 / 60, 0, false)
        const { x, y, z } = cam.eye.position
        assert(y >= m.height(x, -z) + 0.75)
        close(cam.eye.rotation.z, 0)
        peak = Math.max(peak, (Math.abs(cam.eye.rotation.x - old) * 60 * 180) / Math.PI)
      }
    }
  assert(peak < 8, 'steep pitch change on this route ' + peak)
})
