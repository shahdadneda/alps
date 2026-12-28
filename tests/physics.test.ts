import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Mountain, routes } from '../src/mountain'
import { Skier, step, type Control } from '../src/skier'
import { clamp, random } from '../src/maths'

const free: Control = { turn: 0, brake: 0, tuck: 0, jump: false }
const mountain = new Mountain(0)
function start(m = mountain) {
  const p = new Skier(m)
  p.launch()
  return p
}
function run(p: Skier, seconds: number, input: Partial<Control> = {}) {
  for (let i = 0; i < Math.round(seconds / step); i++) p.update({ ...free, ...input })
}

test('the same seed recreates the same mountain after a restart', () => {
  const other = new Mountain(0)
  assert.equal(other.props.length, mountain.props.length)
  for (let i = 0; i < mountain.props.length; i += 157) assert.deepEqual(mountain.props[i], other.props[i])
  for (let s = 0; s < 2400; s += 13) {
    const x = mountain.line(s)
    assert.equal(mountain.height(x, s), other.height(x, s))
  }
})
test('steering rolls onto the edge, reverses, and releases without snapping', () => {
  const p = start()
  run(p, 2)
  run(p, 0.48, { turn: 1 })
  assert(p.heading > 0.28 && p.edge > 0.92 && p.x > 0)
  const before = p.heading
  p.update({ ...free, turn: -1 })
  assert(Math.abs(p.heading - before) < 0.025)
  run(p, 0.9, { turn: -1 })
  assert(p.heading < 0)
  run(p, 0.6)
  assert(Math.abs(p.edge) < 0.01)
})
test('tucking gains speed and braking holds at rest until released', () => {
  const p = start(),
    tucked = start()
  run(p, 5)
  run(tucked, 5, { tuck: 1 })
  assert(tucked.speed > p.speed)
  run(p, 3, { brake: 1 })
  const at = p.s
  run(p, 0.75, { brake: 1 })
  assert.equal(p.speed, 0)
  assert.equal(p.s, at)
  run(p, 1.4)
  assert(p.speed > 4 && p.s > at)
})
test('a jump has an apex, one touchdown, and no midair boost', () => {
  const p = start()
  run(p, 2.4)
  p.update({ ...free, jump: true })
  assert(!p.grounded)
  let top = 0,
    landings = 0
  for (let i = 0; i < 190; i++) {
    const flying = !p.grounded
    p.update({ ...free, jump: i === 25 })
    const height = p.y - mountain.height(p.x, p.s)
    assert(height >= -1e-5)
    top = Math.max(height, top)
    if (flying && p.grounded) landings++
  }
  assert(top > 0.74 && top < 2.5)
  assert.equal(landings, 1)
  assert(p.float < 1.4 && p.grounded)
})
test('impact scrubs speed, separates the skis and leaves an escape route', () => {
  const p = start()
  const tree = mountain.props.find((v) => v.type === 'fir' && v.s === 5)!
  p.x = tree.x + 0.08
  p.s = tree.s - tree.radius - 0.32
  p.y = mountain.height(p.x, p.s)
  p.speed = 18
  p.update(free)
  assert(p.speed < 15 && p.hit > 0)
  assert(Math.hypot(p.x - tree.x, p.s - tree.s) >= tree.radius + 0.3599)
  run(p, 1.2)
  assert(p.s > tree.s + 1)
})
test('the railway leaves a clear central arch and deflects skis at the piers', () => {
  const { rail } = mountain
  assert(rail)
  const through = start()
  through.x = rail.x
  through.s = rail.s - 5
  through.speed = 29
  run(through, 0.42)
  assert(through.s > rail.s + 4 && through.hit === 0)
  const post = mountain.props.find((p) => p.type === 'pier' && p.x === rail.x + 22)
  assert(post)
  const into = start()
  into.x = post.x + 0.2
  into.s = post.s - 3.6
  into.speed = 29
  run(into, 0.08)
  assert(into.hit > 0 && into.speed < 21)
  run(into, 1.2)
  assert(into.s > post.s + post.radius)
})
test('fixed time steps produce the same line at different display rates', () => {
  function simulate(fps: number) {
    const p = start()
    let time = 0,
      ticks = 0
    for (let f = 0; f < fps * 7; f++) {
      time += 1 / fps
      while (time + 1e-12 >= step) {
        p.update({ ...free, turn: Math.sin(ticks * 0.017), jump: ticks === 580 })
        time -= step
        ticks++
      }
    }
    return [p.x, p.s, p.speed, p.air, ticks]
  }
  assert.deepEqual(simulate(30), simulate(144))
  assert.deepEqual(simulate(60), simulate(120))
})
for (const [i, route] of routes.entries()) {
  const m = i === 0 ? mountain : new Mountain(i)
  test(route.name + ' has a continuous line from the shelf to the village', () => {
    for (const tuck of [0, 1]) {
      const p = start(m)
      let air = 0,
        hits = 0
      while (p.elapsed < 210 && p.s < route.length) {
        const ahead = m.line(p.s + 20)
        const turn = clamp((ahead - p.x) * 0.065 - p.heading * 1.3, -1, 1)
        const hit = p.hit
        p.update({ ...free, turn, tuck })
        if (p.hit > hit) hits++
        air = Math.max(air, p.air)
        assert(Number.isFinite(p.y) && p.y >= m.height(p.x, p.s) - 0.001)
      }
      assert(p.s >= route.length)
      assert(p.top > 17 && p.top < 39)
      assert(hits < 3)
      assert(air > 0.5 && air < 3.5)
      assert(Math.abs(p.x) < 10)
    }
  })
  test(route.name + ' keeps prolonged and random input in the bowl', () => {
    const rng = random(145)
    for (const sign of [-1, 0, 1]) {
      const p = start(m)
      let control = { ...free, turn: sign }
      for (let j = 0; j < 39000 && p.s < route.length; j++) {
        if (!sign && !(j % 109)) control = { ...free, turn: 2 * rng() - 1, tuck: rng(), jump: rng() < 0.2 }
        const s = p.s
        p.update(control)
        control.jump = false
        assert(p.s >= s && p.y > -2000)
        assert(Math.abs(p.x - m.line(p.s)) < 130)
      }
      assert(p.s >= route.length)
    }
  })
}
