// Compare the same street-level views at Retina resolution. The frame timer
// includes the browser and system load. Draw and triangle counts come from
// the renderer, averaged over frames with and without a shadow pass.
import { chromium } from 'playwright-core'
import { resolve } from 'node:path'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const root = process.env.ALP_ROOT || '.'
const server = await createServer({
  root,
  server: {
    host: '127.0.0.1',
    port: 0,
    fs: { allow: [resolve(root), resolve('node_modules')] },
    hmr: false,
    watch: null,
  },
  logLevel: 'error',
})
await server.listen()
const dir = '.checks/plaza-' + Date.now()
await mkdir(dir, { recursive: true })
console.log(dir)
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--mute-audio'] })
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 932 }, deviceScaleFactor: 2 })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 500))
  })
  await p.goto(server.resolvedUrls.local[0] + '?inspect' + (process.env.ALP_ROOT ? '&light=evening' : ''))
  await p.click('#ski')
  await p.keyboard.press('h')
  const scenes = [
    ['square', 0, 71, 0],
    ['stroll', 2.6, 96, 0.02],
    ['fire', -1.95, 88, -1.49],
    ['slope', 0, 87, Math.PI],
    ['cafe', -15, 75, -1.25],
    ['bear', -0.55, 108, 0],
    ['gondola', 16, 75, 1.48],
  ]
  const logs = []
  for (const scene of scenes) {
    const report = await p.evaluate(async ([id, x, offset, yaw]) => {
      const g = alps.game,
        c = g.chase,
        m = g.mountain,
        w = g.player
      const s = m.route.length + offset
      Object.assign(w, { x, s, heading: yaw, speed: 0, walking: true, y: m.height(x, s), elapsed: 155 })
      g.phase = 'plaza'
      g.time = 18.42
      g.clock = 9
      c.update(w, m, 0, 0, false, true, true)
      const next = () => new Promise(requestAnimationFrame)
      for (let i = 0; i < 15; i++) await next()
      const cpu = [],
        dt = [],
        calls = [],
        tris = [],
        sizes = new Set()
      let shadows = 0
      const original = g.draw.bind(g),
        pass = g.light.drawShadows.bind(g.light)
      g.draw = (...args) => {
        const begin = performance.now()
        original(...args)
        cpu.push(performance.now() - begin)
        calls.push(g.renderer.info.render.calls)
        tris.push(g.renderer.info.render.triangles)
        sizes.add(g.renderer.domElement.width)
      }
      g.light.drawShadows = (...args) => {
        shadows++
        pass(...args)
      }
      let last = await next()
      for (let i = 0; i < 120; i++) {
        const now = await next()
        dt.push(now - last)
        last = now
      }
      g.draw = original
      g.light.drawShadows = pass
      const mean = (a) => a.reduce((v, x) => v + x, 0) / a.length
      const q = (a, f) => +a.sort((a, b) => a - b)[Math.floor(a.length * f)].toFixed(2)
      return {
        id,
        frames: dt.length,
        fps: +(1000 / mean(dt)).toFixed(2),
        frameP95: q(dt, 0.95),
        slow: dt.filter((d) => d > 22).length,
        cpu: q(cpu, 0.5),
        cpuP95: q(cpu, 0.95),
        widths: [...sizes],
        calls: Math.round(mean(calls)),
        triangles: Math.round(mean(tris)),
        shadows,
      }
    }, scene)
    console.log(JSON.stringify(report))
    logs.push(report)
    await p.screenshot({ path: dir + '/' + scene[0] + '.jpg', quality: 93, scale: 'css' })
  }
  await writeFile(dir + '/report.json', JSON.stringify({ root, logs, errors }, null, 2))
  assert.deepEqual(errors, [])
  assert(logs.every((r) => r.calls > 0 && r.triangles > 0 && r.shadows > 0))
} finally {
  await browser.close()
  await server.close()
}
