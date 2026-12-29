// Optional smoke check with the Playwright WebKit binary.
import { preview } from 'vite'
import { webkit } from 'playwright-core'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import fs from 'node:fs'
import sharp from 'sharp'
const b = await webkit.launch({ headless: true })
const dir = '.checks/webkit-' + Date.now()
fs.mkdirSync(dir, { recursive: true })
let server
console.log(dir, b.version())
try {
  server = await preview({ base: '/alps/', preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
  for (const [which, url] of [
    ['hosted', server.resolvedUrls.local[0]],
    ['offline', pathToFileURL(resolve('Alps.html')).href],
  ]) {
    const p = await b.newPage({ viewport: { width: 1280, height: 812 }, deviceScaleFactor: 2 })
    const errors = []
    p.on('pageerror', (m) => errors.push(String(m).slice(0, 200)))
    p.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text().slice(0, 350))
    })
    if (which === 'offline') await p.context().setOffline(true)
    try {
      await p.addInitScript(() => {
        try {
          localStorage.setItem('alps.mute', '1')
        } catch {}
      })
      await p.goto(url)
      await p.waitForFunction(() => document.body.dataset.screen === 'title', null, { timeout: 16000 })
      assert(!(await p.evaluate(() => !!window.alps)))
      console.log(
        which,
        await p.evaluate(() => [
          document.querySelector('canvas').width,
          document.querySelector('canvas').height,
        ]),
      )
      assert.equal(await p.locator('#light').count(), 0)
      // The title phase starts before WebKit makes its crossfade visible.
      await p.waitForFunction(
        () =>
          getComputedStyle(document.getElementById('title')).opacity === '1' &&
          getComputedStyle(document.getElementById('loading')).visibility === 'hidden',
      )
      assert.equal(await p.innerText('h1 .byline'), 'by shahdad')
      await p.screenshot({ path: dir + '/' + which + '.jpg', quality: 93, scale: 'css' })
      assert.equal(await p.evaluate(() => localStorage.getItem('alps.mute')), '1')
      await p.keyboard.press('Space')
      await p.keyboard.down('ArrowUp')
      await p.waitForTimeout(1880)
      await p.keyboard.down('ArrowRight')
      await p.waitForTimeout(665)
      await p.keyboard.up('ArrowRight')
      await p.screenshot({ path: dir + '/' + which + '-run.jpg', quality: 94, scale: 'css' })
      await p.keyboard.press('Escape')
      await p.waitForFunction(() => document.body.dataset.screen === 'paused')
      await p.click('#pauseMap')
      await p.screenshot({ path: dir + '/' + which + '-map.jpg', quality: 93, scale: 'css' })
      await p.click('#closeMap')
      await p.click('#resume')
      await p.waitForFunction(() => document.body.dataset.screen === 'run')
      console.log('resumed', await p.evaluate(() => document.getElementById('kms').textContent))
      // Exercise the release build as a black box. Compare small colour
      // samples from the world while stopped, held sideways and settled.
      await p.keyboard.up('ArrowUp')
      await p.keyboard.down('s')
      await p.waitForFunction(() => document.getElementById('kms').textContent === '0')
      await p.waitForTimeout(900)
      const picture = async (name) => {
        const data = await p.screenshot({
          path: dir + '/' + which + '-' + name + '.jpg',
          quality: 91,
          scale: 'css',
        })
        return sharp(data).resize(72, 45).removeAlpha().raw().toBuffer()
      }
      const before = await picture('steady')
      await p.mouse.move(334, 345)
      await p.mouse.down({ button: 'right' })
      await p.mouse.move(810, 363, { steps: 15 })
      await p.waitForTimeout(961)
      const held = await picture('held')
      await p.mouse.up({ button: 'right' })
      await p.waitForTimeout(2760)
      const settled = await picture('centred')
      const difference = (b) => b.reduce((sum, v, i) => sum + Math.abs(before[i] - v), 0) / before.length
      const sideways = difference(held),
        after = difference(settled)
      console.log(which, 'WebKit camera pixel differences', sideways.toFixed(1), after.toFixed(1))
      assert(sideways > 12 && after < sideways * 0.32)
      await p.keyboard.up('s')
      assert.deepEqual(errors, [])
    } finally {
      console.log('errors', errors)
      await p.close()
    }
  }
} finally {
  await server?.close()
  await b.close()
}
