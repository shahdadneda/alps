// Capture the running game in development. Step long intervals through the
// fixed-rate simulation and hold each shot for the camera to settle.
import { chromium } from 'playwright-core'
import { startTestServer } from './server.mjs'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

const server = await startTestServer()
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--mute-audio'] })
const output = '.checks/stills-' + Date.now()
await mkdir(output, { recursive: true })
console.log(output)
const problems = []
try {
  const page = await browser.newPage({ viewport: { width: 1560, height: 975 }, deviceScaleFactor: 1.25 })
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text().slice(0, 300))
  })
  page.setDefaultTimeout(9000)
  await page.goto(server.resolvedUrls.local[0] + '?inspect')
  const key = (k) => page.keyboard.press(k)
  const screen = (name) => page.waitForFunction((v) => document.body.dataset.screen === v, name)
  async function snap(name, yaw = 0, tilt = 0, wait = 320) {
    await page.evaluate(
      ({ yaw, tilt }) => {
        const o = alps.game.chase.orbit
        o.reset()
        if (yaw || tilt) {
          o.grab()
          // The shot list is world-relative. Orbit offsets now start
          // at the rider's live bearing.
          const offset = alps.game.phase === 'cafe' ? yaw : yaw - alps.game.chase.bearing
          o.drag(
            (Math.atan2(Math.sin(offset), Math.cos(offset)) * 625) / Math.PI,
            (tilt * innerHeight) / 1.7,
            innerWidth,
            innerHeight,
          )
          o.update(0.45)
        }
      },
      { yaw, tilt },
    )
    await page.waitForTimeout(wait)
    // Capture the fully visible or fully hidden HUD, never the fade between.
    await page.waitForFunction(() => {
      const visible = document.body.dataset.screen === 'run' && !document.body.classList.contains('clean')
      return getComputedStyle(document.getElementById('hud')).opacity === (visible ? '1' : '0')
    })
    await page.screenshot({ path: output + '/' + name + '.jpg', quality: 96, scale: 'css' })
  }
  const ticks = (n, command = {}) =>
    page.evaluate(
      ({ n, command }) => {
        const g = alps.game
        for (let i = 0; i < n; i++) g.tick({ turn: 0, tuck: 0, brake: 0, jump: false, ...command })
      },
      { n, command },
    )
  async function ski(s, turn = 0, duration = 0, jump = false, tuck = 0) {
    await page.evaluate(
      ({ s, turn, duration, jump, tuck }) => {
        const g = alps.game,
          p = g.player,
          m = g.mountain
        // Link the final marked roller and the runout using normal steering.
        const ramp = (v) => {
          v = Math.max(0, Math.min(1, v))
          return v * v * (3 - 2 * v)
        }
        while (p.s < s && g.phase === 'run' && p.elapsed < 260) {
          const lead = p.s + 24
          const side = 16 * ramp((lead - 2885) / 57) * ramp((3051 - lead) / 64)
          const line = m.line(lead) + m.branch(lead) + side
          const error = Math.atan2(line - p.x, 24) - p.heading
          g.tick({
            turn: Math.max(-1, Math.min(1, error * 3.72)),
            tuck: p.s > 2855 && p.s < 2977 ? 1 : 0,
            brake: 0,
            jump: false,
          })
          if (s - p.s < 40) g.chase.update(p, m, 1 / 120, p.elapsed, false)
        }
        if (p.s < s) throw Error('Missed camera position ' + s)
        for (let i = 0; i < duration; i++) g.tick({ turn, tuck, brake: 0, jump: jump && i === 0 })
      },
      { s, turn, duration, jump, tuck },
    )
  }
  await screen('title')
  assert.equal(await page.locator('#light').count(), 0)
  await snap('Midstation', 0, 0, 670)
  await page.evaluate(() => {
    alps.game.advance = () => {}
  })
  await page.click('#startSummit')
  await screen('run')
  await snap('Trail-button')
  await key('h')
  for (const [name, s, yaw, tilt, turn, duration, jump, tuck] of [
    ['Whiskey-Jack', 85, -0.24, -0.061, -1, 33],
    ['Bridge', 192, 0.334, -0.017, 1, 42],
    ['Uphill', 314, -2.93, -0.055, -1, 33],
    ['Crossing', 364, 0.16, -0.038, -1, 42],
    ['Icefall', 532, -0.639, -0.035, -1, 37],
    ['Icefall-Gates', 679, -0.12, -0.04],
    ['Icefall-Turns', 709, -0.48, -0.054, -1, 33],
    ['Patrol', 914, -0.82, 0.018, 1, 32],
    ['Jump', 1090, 0.13, 0.03, 0, 46, true],
    ['Practice', 1210, -0.4, 0.06, 1, 37],
    ['Aspens', 1419, -0.39, -0.035, -1, 29],
    ['Split', 1751, 0.058, -0.02],
    ['Snow-Shed', 1818, 0.053, -0.032, 1, 19],
    ['Inside-the-Shed', 1856, 0.117, -0.029, 1, 31],
    ['Fir-Glade', 1960, 0.28, -0.059, 1, 52],
    ['Tarn', 2333, -0.78, 0.045, -1, 26],
    ['Raven-Lodge', 2510, 0.76, -0.048, 1, 30],
    ['Gates', 2731, 0.28, -0.039, -1, 26],
    ['Lower-Olympic', 2788, -0.43, -0.075, 1, 32, false, 0.9],
    ['Takeoff', 2963, 0.46, -0.021],
    ['Flight', 2982, -0.095, 0.038],
    ['Landing', 2998, 0.018, 0.014],
    ['First-view', 3004, -0.38, -0.08, -1, 35],
    ['Flags', 3263, 0.039, -0.036, 0, 0, false, 0.71],
  ]) {
    await ski(s, turn, duration, jump, tuck)
    if (name === 'Flight')
      assert(await page.evaluate(() => !alps.game.player.grounded && alps.game.player.hit === 0))
    if (name === 'Landing') {
      assert(
        await page.evaluate(
          () =>
            alps.game.player.grounded &&
            alps.game.jumpMetres >= 10 &&
            alps.game.player.elapsed - alps.game.lastLanding < 1.5,
        ),
      )
      await key('h')
    }
    await snap(name, yaw, tilt, name === 'Landing' ? 700 : 320)
    if (name === 'Landing') await key('h')
    if (name === 'Inside-the-Shed') {
      await key('t')
      await screen('board')
      await snap('On-the-map')
      await key('t')
      await screen('run')
    }
  }
  await key('h')
  await ski(await page.evaluate(() => alps.game.mountain.route.length))
  await screen('arrival')
  await ticks(1900)
  await screen('plaza')
  await snap('Skiers-Plaza', 0, 0, 1720)
  await key('Enter')
  await screen('board')
  await snap('Trail-map')
  await key('Escape')
  await key('e')
  await key('h')
  await snap('Village', 0, 0, 1210)
  await snap('View-back', 3.01, 0.1)
  // Walk across the snow from the board. Catch visitors at the rings,
  // return to the board and continue through the Stroll.
  await ticks(46)
  const start = await page.evaluate(() => [alps.game.player.x, alps.game.player.s])
  const walkTo = async (x, s) =>
    page.evaluate(
      ({ x, s }) => {
        const g = alps.game,
          p = g.player
        for (let i = 0; i < 1800; i++) {
          const d = Math.hypot(x - p.x, s - p.s)
          if (d < 0.22) break
          g.tick({
            turn: 0,
            tuck: 1,
            brake: 0,
            jump: false,
            fast: true,
            look: Math.atan2(x - p.x, s - p.s),
          })
        }
        for (let i = 0; i < 62; i++) g.tick({ turn: 0, tuck: 0, brake: 0, jump: false })
        if (Math.hypot(x - p.x, s - p.s) > 0.45) throw Error('Path blocked')
        g.chase.update(p, g.mountain, 0, g.time, false, true, true)
      },
      { x, s },
    )
  await walkTo(-19.48, 3356.5)
  await page.evaluate(() => {
    alps.game.time = 9.1
  })
  await snap('Rings', -3.241, -0.063, 610)
  await walkTo(...start)
  await ticks(167, { turn: 1 })
  await ticks(45)
  await ticks(845, { tuck: 1 })
  await snap('Walking', 0.042, -0.025)
  await ticks(390, { tuck: 1 })
  await snap('Stroll', -0.2, -0.035)
  await ticks(126, { turn: -1 })
  await ticks(22)
  await ticks(495, { tuck: 1 })
  await snap('Bear', -0.23, -0.025)
  const interact = async () => {
    await key('Enter')
    await ticks(300)
    await page.waitForTimeout(340)
  }
  await walkTo(2.8, 3410.58)
  await interact()
  assert(await page.evaluate(() => alps.game.player.seated === 1))
  await snap('By-the-bear', 0, 0, 1210)
  await interact()
  await walkTo(2.4, 3395)
  await walkTo(3.34, 3390)
  await walkTo(6.84, 3390.36)
  for (let stage = 0; stage < 3; stage++) await interact()
  await snap('Snowman', 0.19, -0.037, 1270)
  await walkTo(4.86, 3387.39)
  await walkTo(0.72, 3387.16)
  await walkTo(-2.55, 3388.44)
  await interact()
  assert(await page.evaluate(() => alps.game.player.seated === 1))
  await snap('Fireside', 0, 0, 1360)
  await interact()
  await walkTo(-4.18, 3385.26)
  await walkTo(-5.88, 3382.12)
  await walkTo(-6.25, 3378.18)
  await walkTo(-12.71, 3378.62)
  await snap('Terrace', -0.45, 0.01, 860)
  await key('Enter')
  await screen('cafe')
  await ticks(511)
  await snap('Cedar-Cafe')
  await ticks(632)
  await snap('Cafe-Guests', -1.032, -0.081, 850)
  await page.evaluate(() => alps.game.chase.orbit.reset())
  await key('Space')
  await ticks(107)
  await snap('Hot-chocolate')
  await key('Escape')
  await screen('plaza')
  await key('h')
  await walkTo(-9, 3375)
  await walkTo(16.2, 3372)
  await ticks(31)
  await key('Enter')
  await screen('destinations')
  await page.click('#liftSummit')
  await screen('ride')
  await ticks(43)
  await snap('At-the-platform')
  await ticks(123)
  await snap('Boarding')
  await ticks(489)
  await snap('Gondola')
  await ticks(740)
  await snap('Summit')
  assert.deepEqual(problems, [])
} finally {
  await browser.close()
  await server.close()
}
