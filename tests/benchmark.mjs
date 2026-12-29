// Exercise the built site at a subpath with no development hooks. This
// measures frame cadence reported by rAF, not GPU execution time.
import { tsImport } from 'tsx/esm/api'
const { Whistler, peak, starts } = await tsImport('../src/whistler.ts', import.meta.url)
const slope = new Whistler()
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  args: ['--enable-gpu', '--mute-audio'],
})
const offline = process.argv.includes('--offline')
const evening = true
const summit = offline || process.argv.includes('--summit')
const top = summit ? peak : 0
const startAt = summit ? starts.summit : starts.midstation
let server
try {
  if (!offline)
    server = await preview({
      base: '/alps/',
      build: { outDir: process.env.BUILD_DIR || 'dist' },
      preview: { host: '127.0.0.1', port: 0 },
      logLevel: 'error',
    })
  const page = await browser.newPage({ viewport: { width: 1440, height: 932 }, deviceScaleFactor: 2 })
  // Observe the avatar's rendered position from the existing shadow uniform.
  // The shipped game has no steering bot or testing API. The steering driver
  // below only sends key presses, using a sampled copy of the resort map.
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype
    const get = gl.getUniformLocation,
      set = gl.uniform3f,
      locations = new WeakSet()
    gl.getUniformLocation = function (program, name) {
      const location = get.call(this, program, name)
      if (location && name === 'skier') locations.add(location)
      return location
    }
    gl.uniform3f = function (location, x, y, z) {
      if (locations.has(location)) window.testSkierX = x
      set.call(this, location, x, y, z)
    }
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(String(error).slice(0, 500)))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 500))
  })
  page.on('requestfailed', (r) => errors.push(r.url().slice(0, 95) + ' ' + r.failure()?.errorText))
  if (offline) await page.context().setOffline(true)
  await page.goto(offline ? pathToFileURL(resolve('Alps.html')).href : server.resolvedUrls.local[0])
  await page.waitForSelector('#ski')
  const name = await page.innerText('#name')
  console.log('Skiing from ' + startAt.name + ' in headless Chrome. Allow up to three minutes.')
  assert.equal(await page.locator('#light').count(), 0)
  await page.waitForTimeout(800)
  await page.click(summit ? '#startSummit' : '#ski')
  await page.keyboard.down('w')
  const target = Array.from(
    { length: slope.route.length - top + 50 },
    (_, s) => slope.line(s + top) + (offline ? slope.branch(s + top) : 0),
  )
  const result = await page.evaluate(
    async ({ glade, target, length, startAt, top }) => {
      const canvas = document.querySelector('canvas')
      const gl = canvas.getContext('webgl2')
      const debug = gl.getExtension('WEBGL_debug_renderer_info')
      const renderer = gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)
      if (!Number.isFinite(window.testSkierX)) throw Error("Couldn't sample rendered position")
      let lastS = startAt.s,
        lastX = startAt.x,
        theta = startAt.heading,
        worst = 0,
        changes = 0,
        drive = 0
      const start = performance.now(),
        intervals = [],
        sizes = new Set()
      const progress = document.querySelector('.progress')
      const gaps = []
      const stretches = new Map()
      const slowest = [],
        resizes = []
      let bufferWidth = 0
      let wall = start
      let previous = start,
        held = '',
        jump = 11300
      // Short carves and jumps while holding a tuck. Exercise the same
      // input handlers as real keyboard play, including all particle layers.
      function send(type, code) {
        window.dispatchEvent(new KeyboardEvent(type, { code }))
      }
      while (performance.now() - start < 190000 && document.body.dataset.screen === 'run') {
        const now = await new Promise(requestAnimationFrame)
        const elapsed = now - start
        const real = performance.now()
        if (elapsed > 1000) {
          gaps.push(real - wall)
          intervals.push(now - previous)
        }
        wall = real
        sizes.add(canvas.width + ' × ' + canvas.height)
        previous = now
        const s = top + (parseFloat(progress.style.getPropertyValue('--progress')) * (length - top)) / 100
        if (bufferWidth !== canvas.width) {
          bufferWidth = canvas.width
          resizes.push({
            seconds: +(elapsed / 1000).toFixed(2),
            s: Math.round(s),
            width: bufferWidth,
            height: canvas.height,
          })
        }
        if (elapsed > 1000 && Number.isFinite(s)) {
          if (intervals.at(-1) > 22)
            slowest.push({
              s: Math.round(s),
              ms: +intervals.at(-1).toFixed(1),
              wall: +gaps.at(-1).toFixed(1),
              width: canvas.width,
            })
          const bin = Math.min(6, Math.floor(s / 500))
          if (!stretches.has(bin)) stretches.set(bin, [])
          stretches.get(bin).push(intervals.at(-1))
        }
        const x = window.testSkierX
        if (Number.isFinite(s) && s - lastS > 0.18) {
          theta = Math.atan2(x - lastX, s - lastS)
          lastX = x
          lastS = s
          worst = Math.max(worst, Math.abs(target[Math.round(s - top)] - x))
        }
        let code = held
        if (elapsed > drive) {
          drive = elapsed + 124
          const delta = Math.atan2(target[Math.round(s - top + 26)] - x, 26) - theta
          code = delta > 0.054 ? 'KeyD' : delta < -0.054 ? 'KeyA' : ''
        }
        if (code !== held) {
          changes++
          if (held) send('keyup', held)
          if (code) send('keydown', code)
          held = code
        }
        if (!glade && elapsed > jump) {
          send('keydown', 'Space')
          send('keyup', 'Space')
          jump += 17300
        }
      }
      if (held) send('keyup', held)
      const sorted = intervals.slice().sort((a, b) => a - b)
      gaps.sort((a, b) => a - b)
      const percentile = (q) => +sorted[Math.floor((sorted.length - 1) * q)].toFixed(2)
      return {
        renderer,
        steeringChanges: changes,
        maxDeviationMetres: +worst.toFixed(1),
        scene: document.body.dataset.screen,
        seconds: +((previous - start) / 1000).toFixed(2),
        resolution: [...sizes],
        frames: intervals.length,
        fps: +((1000 * intervals.length) / intervals.reduce((a, b) => a + b, 0)).toFixed(2),
        medianMs: percentile(0.5),
        p95Ms: percentile(0.95),
        p99Ms: percentile(0.99),
        longestMs: percentile(1),
        over22ms: intervals.filter((dt) => dt > 22).length,
        per500m: Array.from(
          stretches.values(),
          (times) => +((1000 * times.length) / times.reduce((x, y) => x + y)).toFixed(1),
        ),
        wallP99Ms: +gaps[Math.floor(gaps.length * 0.99)].toFixed(2),
        wallLongestMs: +gaps.at(-1).toFixed(2),
        wallOver33ms: gaps.filter((v) => v > 33.33).length,
        slowest: slowest.sort((a, b) => b.ms - a.ms).slice(0, 6),
        resizes,
      }
    },
    { glade: offline, target, length: slope.route.length, startAt, top },
  )
  const report = { name, origin: startAt.name, offline, evening, ...result, errors }
  console.log(report)
  const output = '.checks/lap-' + Date.now()
  await mkdir(output, { recursive: true })
  await writeFile(output + '/report.json', JSON.stringify(report, null, 2) + '\n')
  await page.keyboard.up('w')
  assert.equal(report.scene, 'arrival')
  assert(report.steeringChanges > 60 && report.maxDeviationMetres < 11)
  await page.waitForFunction(() => document.querySelector('#action').textContent === 'Trail board', null, {
    timeout: 30000,
  })
  await page.screenshot({ path: output + '/finish.jpg', quality: 93, scale: 'css' })
  if (offline) {
    await page.click('#split')
    assert.match(await page.locator('#paper canvas').getAttribute('aria-label'), /Fir Glade/)
    assert.match(await page.innerText('#history'), /gates.+km\/h/)
    await page.click('#closeMap')
    await page.click('#leftStop')
    await page.waitForFunction(() => document.querySelector('#action').textContent === 'Take a seat')
    await page.click('#action')
    await page.waitForTimeout(4050)
    await page.screenshot({ path: output + '/cafe.jpg', quality: 93, scale: 'css' })
    await page.click('#action')
    await page.click('#rightStop')
    await page.waitForFunction(() => document.querySelector('#action').textContent === 'Trail board')
  }
  await page.click('#rightStop')
  await page.waitForFunction(() => document.querySelector('#action').textContent === 'Ride gondola')
  await page.click('#action')
  await page.click('#liftSummit')
  await page.waitForFunction(() => document.body.dataset.screen === 'ride')
  await page.waitForFunction(() => document.body.dataset.screen === 'summit')
  await page.click('#returnMap')
  await page.click('#endMap')
  await page.waitForFunction(() => document.body.dataset.screen === 'done')
  assert.deepEqual(errors, [])
} finally {
  await server?.close()
  await browser.close()
}
