// Check the production build using only controls available to a player.
import { preview } from 'vite'
import { chromium, webkit } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const offline = process.argv.includes('--offline')
const url = offline ? pathToFileURL(resolve('Alps.html')).href : process.env.ALPS_URL
const out = '.checks/gondola-' + Date.now()
await mkdir(out)
const browser = process.argv.includes('--webkit')
  ? await webkit.launch()
  : await chromium.launch({
      channel: process.env.CHROME_CHANNEL || 'chrome',
      args: ['--enable-gpu', '--mute-audio'],
    })
let server
try {
  if (!url)
    server = await preview({ base: '/alps/', preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
  console.log(out, browser.browserType().name(), url || 'preview')
  for (const mobile of [false, true]) {
    const name = mobile ? 'touch' : 'desktop'
    const p = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 780 },
      hasTouch: mobile,
      isMobile: mobile,
      reducedMotion: mobile ? 'reduce' : 'no-preference',
    })
    const problems = []
    const panoramas = new Set()
    p.on('request', (request) => {
      const file = new URL(request.url()).pathname.split('/').pop()
      if (file === 'range.webp' || file === 'range-mobile.webp') panoramas.add(file)
    })
    p.setDefaultTimeout(25000)
    p.on('pageerror', (e) => problems.push(e.message))
    p.on('console', (e) => {
      if (e.type() === 'error') problems.push(e.text().slice(0, 200))
    })
    p.on('requestfailed', (r) => problems.push(r.url().slice(0, 100)))
    const screen = (s) => p.locator('body[data-screen="' + s + '"]').waitFor({ state: 'attached' })
    const press = (id) => (mobile ? p.tap('#' + id) : p.click('#' + id))
    const shot = (id) =>
      p.screenshot({ path: out + '/' + name + '-' + id + '.jpg', quality: 94, scale: 'css' })
    if (offline) await p.context().setOffline(true)
    await p.goto(url || server.resolvedUrls.local[0])
    await screen('title')
    if (!offline) assert.deepEqual([...panoramas], [mobile ? 'range-mobile.webp' : 'range.webp'])
    await p.evaluate(() => document.fonts.ready)
    await p.waitForTimeout(620)
    await shot('title')
    const home = p.getByRole('link', { name: 'Back to shahdad.ca' })
    assert(await home.isVisible())
    assert.equal(await home.getAttribute('href'), 'https://shahdad.ca/')
    assert.equal(await p.innerText('#rideDown'), 'Gondola to village')
    if (mobile) {
      await press('rideDown')
    } else {
      // macOS WebKit uses Option-Tab for buttons when full keyboard navigation is off.
      let next = 'Tab'
      await p.keyboard.press(next)
      if (
        browser.browserType() === webkit &&
        (await p.evaluate(() => document.activeElement === document.body))
      ) {
        await p.focus('body > canvas')
        next = 'Alt+Tab'
        await p.keyboard.press(next)
      }
      assert.equal(await p.evaluate(() => document.activeElement.id), 'ski')
      await p.keyboard.press(next)
      assert.equal(await p.evaluate(() => document.activeElement.id), 'startSummit')
      await p.keyboard.press(next)
      assert.equal(await p.evaluate(() => document.activeElement.id), 'rideDown')
      await p.keyboard.press('Enter')
      await screen('ride')
      assert.equal(await p.innerText('#action'), 'Skip ride')
      await press('pause')
      await screen('paused')
      assert.equal(await p.innerText('#restart'), 'Start ski')
      assert(await p.isHidden('#pauseEnd'))
      await press('resume')
      await screen('ride')
      await p.waitForTimeout(5200)
      await shot('crossing')
    }
    await screen('plaza')
    assert(await p.isHidden('#home'))
    assert.equal(await p.innerText('#boots'), 'Put on skis')
    assert.equal(await p.innerText('#split'), 'Trail map')
    assert.equal(await p.innerText('#endDay'), 'Back to start')
    await p.waitForTimeout(400)
    await shot('arrival')
    await press('split')
    await screen('board')
    assert.equal(await p.locator('#history article').count(), 0)
    assert((await p.isHidden('#endMap')) && (await p.isHidden('#lap')))
    await press('closeMap')
    await press('endDay')
    await screen('title')
    if (mobile) {
      await p.setViewportSize({ width: 568, height: 320 })
      await p.waitForTimeout(460)
      await shot('landscape')
    }
    await press('rideDown')
    if (!mobile) {
      await screen('ride')
      await press('action')
    }
    await screen('plaza')
    const rail = () => p.locator('.progress .railStop')
    const checkStart = async (place) => {
      await screen('run')
      await p.waitForFunction(() => Number(document.getElementById('kms').textContent) >= 18)
      assert(await rail().isVisible())
      const [track, marker, progress] = await Promise.all(
        ['.track', '.railStop', '.track i'].map((s) => p.locator('.progress ' + s).boundingBox()),
      )
      const fraction = (marker.y + 8 - track.y) / track.height
      assert(Math.abs(fraction - (place === 'Summit' ? 0.553 : 0.504)) < 0.012)
      const location = progress.height / track.height
      assert(place === 'Midstation' ? location > 0.48 && location < 0.54 : location < 0.04)
      assert(await p.isHidden('#midStop'))
      await shot(place + '-start')
      await press('trailMap')
      await screen('board')
      assert.match(await p.innerText('#history'), place === 'Midstation' ? /0 \/ 6 gates/ : /0 \/ 24 gates/)
      assert.equal(
        await p.innerText('#log h2'),
        place === 'Midstation' ? 'Expressway' : place === 'Summit' ? 'Summit Ridge' : 'Whiskey Jack',
      )
      await press('closeMap')
      await press('pause')
      await screen('paused')
      await press('pauseVillage')
      await screen('plaza')
      assert.equal(await p.innerText('#boots'), 'Put on skis')
      assert.equal(await p.innerText('#split'), 'Trail map')
      assert.equal(await p.innerText('#endDay'), 'Back to start')
    }
    for (const target of ['Midstation', 'Roundhouse', 'Summit']) {
      // Walk from the exit, choose a platform and start at its actual elevation.
      await p.keyboard.down('d')
      await p.getByRole('button', { name: 'Ride gondola', exact: true }).waitFor()
      await p.keyboard.up('d')
      await press('action')
      await screen('destinations')
      if (target === 'Midstation') {
        // Wait for the menu's fade-in before checking the visible choices.
        const menu = p.locator('#destinations')
        await menu.evaluate(async (el) => {
          await Promise.all(el.getAnimations().map((a) => a.finished))
        })
        assert.equal(await menu.evaluate((el) => getComputedStyle(el).opacity), '1')
        for (const stop of ['Midstation', 'Roundhouse', 'Summit']) {
          const choice = menu.getByRole('button', { name: stop, exact: true })
          assert(await choice.isVisible())
          const rect = await choice.boundingBox()
          const { width, height } = p.viewportSize()
          assert(
            rect &&
              rect.x >= 0 &&
              rect.y >= 0 &&
              rect.x + rect.width <= width &&
              rect.y + rect.height <= height,
          )
        }
        await shot('destinations')
        if (mobile) await press('stayVillage')
        else await p.keyboard.press('Escape')
        await screen('plaza')
        await press('action')
        await screen('destinations')
      }
      if (!mobile && target === 'Roundhouse') {
        await p.keyboard.press('ArrowRight')
        assert.equal(await p.evaluate(() => document.activeElement.id), 'liftRoundhouse')
        await p.keyboard.press('Enter')
      } else await press('lift' + target)
      if (!mobile) {
        await screen('ride')
        if (target === 'Roundhouse') await p.keyboard.press('Escape')
        else {
          await p.waitForTimeout(target === 'Midstation' ? 6890 : 12100)
          await shot(target + '-arrival')
        }
      }
      await screen(target.toLowerCase())
      assert.equal(await p.innerText('#action'), 'Start ski')
      await press('action')
      await checkStart(target)
    }
    await press('split')
    await screen('board')
    assert.equal(await p.locator('#history article').count(), 0)
    await press('closeMap')
    await press('endDay')
    if (mobile) await press('ski')
    else await p.keyboard.press('Space')
    await checkStart('Midstation')
    await press('endDay')
    await press('startSummit')
    await checkStart('Summit')
    assert.deepEqual(problems, [])
    console.log(
      name,
      'all three gondola destinations, both title starts, tracker, map and village shortcut passed',
    )
    await p.close()
  }
} finally {
  await server?.close()
  await browser.close()
}
