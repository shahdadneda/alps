// Repeat the W/S and free-look gestures at village obstacles. Use the
// development inspector only for placement and observation. Keep the
// screenshots outside the intervals used to measure frame cadence.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { startTestServer } from './server.mjs'

const spots = [
  ['bench', 2.7, 3410.71, 0],
  ['bear', 0.04, 3410.73, -0.08],
  ['board', 0.31, 3381.21, 0],
  ['shop', 4.3, 3399.3, 1.31],
  ['stroll', 0.55, 3394, -1.32],
  ['rings', -23, 3344.87, 0],
  ['hearth', -3.3, 3388.64, -1.46],
  ['snowman', 8.25, 3391.52, 0.18],
]
const dir = '.checks/walk-' + Date.now()
await mkdir(dir)
console.log(dir)
const server = await startTestServer()
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--mute-audio'] })
try {
  const errors = []
  const page = await browser.newPage({ viewport: { width: 1440, height: 932 }, deviceScaleFactor: 2 })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 256))
  })
  await page.goto(server.resolvedUrls.local[0] + '?inspect')
  await page.click('#ski')
  await page.evaluate(() => {
    const g = alps.game
    Object.assign(g.player, { x: 0, s: 3376, speed: 0, heading: 0, y: -1176 })
    g.phase = 'plaza'
    g.chase.update(g.player, g.mountain, 0, 0, false, true, true)
  })
  await page.click('#boots')
  await page.waitForFunction(() => alps.game.player.walking)
  await page.waitForTimeout(1250)
  const place = ([name, x, s, heading]) =>
    page.evaluate(
      ({ x, s, heading }) => {
        const g = alps.game,
          p = g.player
        Object.assign(p, { x, s, heading, y: g.mountain.height(x, s), speed: 0 })
        g.chase.update(p, g.mountain, 0, 0, false, true, true)
        g.draw(0)
      },
      { x, s, heading },
    )
  const summary = []
  for (const spot of spots) {
    await place(spot)
    await page.waitForTimeout(305)
    await page.evaluate(() => {
      const g = alps.game,
        c = g.chase,
        canvas = document.querySelector('canvas')
      let last,
        maxYaw = 0,
        maxRoll = 0,
        maxGap = 0
      const intervals = [],
        buffers = new Set()
      const heading = g.player.heading
      const sample = (t) => {
        if (!window.measure) return
        if (last !== undefined) intervals.push(t - last)
        last = t
        buffers.add(canvas.width + ' × ' + canvas.height)
        maxRoll = Math.max(maxRoll, Math.abs(c.eye.rotation.z))
        if (!window.looking) maxYaw = Math.max(maxYaw, Math.abs(c.bearing - heading))
        maxGap = Math.max(maxGap, Math.abs(g.player.heading - heading))
        requestAnimationFrame(sample)
      }
      window.measure = () => {
        window.measure = null
        const times = intervals.sort((a, b) => a - b),
          frames = times.length
        return {
          frames,
          fps: +((frames * 1000) / times.reduce((a, b) => a + b, 0)).toFixed(2),
          longest: +times.at(-1).toFixed(2),
          p99: +times[Math.floor(0.99 * frames)].toFixed(2),
          maxYaw,
          maxRoll,
          headingChange: maxGap,
          buffers: [...buffers],
        }
      }
      window.looking = false
      requestAnimationFrame(sample)
    })
    for (const key of ['w', 's', 'w']) {
      await page.keyboard.down(key)
      await page.waitForTimeout(495)
      await page.keyboard.up(key)
    }
    await page.waitForTimeout(420)
    await page.evaluate(() => {
      window.looking = true
    })
    await page.mouse.move(216, 361)
    await page.mouse.down({ button: 'right' })
    await page.mouse.move(699, 418, { steps: 19 })
    await page.waitForTimeout(485)
    assert(await page.evaluate(() => Math.abs(alps.game.chase.orbit.yaw) > 1.8))
    const target = await page.evaluate(() => alps.game.chase.bearing)
    await page.mouse.up({ button: 'right' })
    await page.waitForFunction(() => !alps.game.chase.orbit.active)
    await page.waitForTimeout(350)
    const result = await page.evaluate((target) => {
      const g = alps.game
      return { ...window.measure(), residual: Math.abs(g.chase.bearing - target) }
    }, target)
    for (const key of ['d', 'a']) {
      await page.keyboard.down(key)
      await page.waitForTimeout(345)
      await page.keyboard.up(key)
      const error = await page.evaluate((angle) => Math.abs(alps.game.chase.bearing - angle), target)
      assert(error < 0.001, 'after drag ' + spot[0] + ' ' + key + ' ' + error)
    }
    await page.waitForTimeout(565)
    assert(
      result.maxYaw < 0.001 &&
        result.maxRoll === 0 &&
        result.headingChange < 0.001 &&
        result.residual < 0.001,
      JSON.stringify(result),
    )
    summary.push({ spot: spot[0], ...result })
  }
  console.table(summary)
  await writeFile(dir + '/report.json', JSON.stringify(summary, null, 2) + '\n')
  if (process.argv.includes('--angles')) {
    await page.keyboard.press('h')
    await page.setViewportSize({ width: 840, height: 532 })
    await page.waitForTimeout(400)
    for (const [name, x, s] of spots)
      for (let j = 0; j < 8; j++) {
        await place([name, x, s, (j * Math.PI) / 4])
        if (name === 'board' && (j === 0 || j === 4)) {
          const opacity = await page.evaluate(() => alps.game.valley.village.boardCoverage.value)
          assert.equal(opacity, j === 0 ? 1 : 0)
        }
        await page.screenshot({ path: dir + '/' + name + '-' + j + '.jpg', quality: 87, scale: 'css' })
      }
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
