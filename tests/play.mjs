// Run real browser input and rendering through the same module entry point
// as the website. Development builds expose simulation state for assertions.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { startTestServer } from './server.mjs'
import { mkdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
const server = await startTestServer()
const url = server.resolvedUrls.local[0] + '?inspect'
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  headless: true,
  args: ['--enable-gpu', '--mute-audio'],
})
const problems = []
const output = '.checks/browser-' + Date.now()
await mkdir(output, { recursive: true })
console.log(output)
async function make(options = {}, where = url, noStorage = false) {
  const page = await browser.newPage(options)
  if (where.startsWith('file:')) await page.context().setOffline(true)
  page.setDefaultTimeout(9000)
  page.on('pageerror', (e) => problems.push(String(e)))
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text().slice(0, 800))
  })
  page.on('requestfailed', (r) => problems.push(r.url().slice(0, 95) + ' ' + r.failure()?.errorText))
  if (noStorage)
    await page.addInitScript(() =>
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new Error('Storage denied')
        },
      }),
    )
  await page.goto(where)
  await screen(page, 'title')
  await page.waitForTimeout(550)
  return page
}
const screen = (p, name) => p.waitForFunction((v) => document.body.dataset.screen === v, name)
async function capture(p, name) {
  await p.waitForTimeout(330)
  await p.screenshot({ path: output + '/' + name + '.jpg', quality: 94, scale: 'css' })
}

// Use the live renderer, including the shadow pass, at the Midstation title.
// A phone-size window with a mouse must keep the desktop settings.
async function checkDisplay(p, mobile) {
  const stats = await p.evaluate(() => {
    const { renderer, light } = window.alps.game
    const { width, height } = renderer.domElement
    return {
      width,
      height,
      shadow: light.ground.uniforms.lightDepth.value.image.width,
      panorama: light.sky.material.uniforms.range.value.image.width,
      triangles: renderer.info.render.triangles,
    }
  })
  assert.equal(stats.panorama, mobile ? 4096 : 8192)
  assert.equal(stats.shadow, mobile ? 1024 : 2048)
  if (mobile) {
    assert(stats.width * stats.height < 655000)
    assert(stats.triangles > 0 && stats.triangles < 700000)
  }
}

// Advance the same simulation for the long intervals between stops. The
// steering and interaction checks use real keyboard, pointer and touch input.
async function skiTo(p, s, glade = false) {
  await p.evaluate(
    ({ s, glade }) => {
      const g = window.alps.game
      const rider = g.player
      while (g.phase === 'run' && rider.s < s && rider.elapsed < 250) {
        const ahead = rider.s + 25,
          x = g.mountain.line(ahead) + (glade ? g.mountain.branch(ahead) : 0)
        const err = Math.atan2(x - rider.x, 25) - rider.heading
        g.tick({ turn: Math.min(1, Math.max(-1, err * 3.7)), brake: 0, tuck: 0, jump: false })
        if (rider.s > s - 50) g.chase.update(rider, g.mountain, 1 / 120, rider.elapsed, false)
      }
      if (rider.s < s) throw Error('Did not reach ' + s)
    },
    { s, glade },
  )
  await p.waitForTimeout(110)
}
async function coast(p, n = 1700) {
  await p.evaluate((n) => {
    const g = window.alps.game
    while (n-- > 0) g.tick({ turn: 0, brake: 0, tuck: 0, jump: false })
  }, n)
  await p.waitForTimeout(145)
}
const action = (p, name) =>
  p.waitForFunction((name) => document.getElementById('action').textContent === name, name)

async function descend(p, lap, glade = false, send = undefined) {
  await screen(p, 'run')
  await skiTo(p, 750)
  await skiTo(p, 1610)
  if (glade) {
    await skiTo(p, 1718)
    if (send) {
      await send('touchStart', 174, 376)
      await send('touchMove', 262, 376)
    } else await p.keyboard.down('ArrowRight')
    await p.waitForFunction(() => window.alps.game.player.s >= 1738)
    if (send) await send('touchEnd')
    else await p.keyboard.up('ArrowRight')
  }
  await skiTo(p, 1965, glade)
  assert.equal(await p.evaluate(() => window.alps.game.player.glade), glade)
  if (glade && lap <= 2) await capture(p, send ? 'phone-glade' : 'glade')
  await skiTo(p, 2780, glade)
  if (lap === 1) await capture(p, send ? 'phone-reveal' : 'reveal')
  await skiTo(p, 3245)
  await skiTo(p, 3300)
  await screen(p, 'arrival')
  const info = await p.evaluate(() => {
    const g = window.alps.game
    return [g.laps.length, g.last.name, g.last.seconds]
  })
  assert.equal(info[0], lap)
  assert.equal(info[1], glade ? 'Fir Glade' : 'Village Run')
  if (lap === 1) await capture(p, send ? 'phone-line' : 'line')
  await coast(p)
  await screen(p, 'plaza')
  await action(p, 'Trail board')
  assert.equal(await p.evaluate(() => window.alps.game.player.elapsed), info[2])
  assert.equal(await p.evaluate(() => window.alps.game.laps.length), lap)
}

async function glide(p, direction, stop, touch = false) {
  const selector = '#' + direction + 'Stop'
  if (touch) await p.tap(selector)
  else await p.click(selector)
  await p.waitForFunction(() => window.alps.game.travelling !== undefined)
  await coast(p, 1050)
  await action(p, stop)
  assert.equal(await p.evaluate(() => window.alps.game.player.speed), 0)
}
async function look(p, button = 'left', distance = 393, name = 'look-around') {
  const before = await p.evaluate(() => [alps.game.player.heading, alps.game.player.float])
  await p.mouse.move(421, 307)
  await p.mouse.down({ button })
  await p.mouse.move(421 + distance, 360, { steps: 8 })
  await p.waitForFunction(() => alps.game.chase.orbit.holding && Math.abs(alps.game.chase.orbit.yaw) > 1.5)
  await capture(p, name)
  const held = await p.evaluate(() => [
    alps.game.chase.orbit.yaw,
    alps.game.chase.orbit.tilt,
    alps.game.player.heading,
    alps.game.player.float,
  ])
  assert(held[1] > 0.04)
  assert.equal(before[0], held[2])
  assert.equal(before[1], held[3])
  await p.mouse.up({ button })
  await p.waitForTimeout(195)
  const returning = await p.evaluate(() => Math.abs(alps.game.chase.orbit.yaw))
  assert(returning > 0.2 && returning < Math.abs(held[0]))
  await p.waitForFunction(() => !alps.game.chase.orbit.active)
  assert.equal(await p.evaluate(() => alps.game.chase.orbit.yaw), 0)
}
async function centred(p) {
  await p.waitForFunction(() => {
    const { player, chase } = alps.game
    const e = chase.eye,
      angle = (player.walking ? chase.walkBearing : player.heading) + e.rotation.y
    return (
      Math.abs(Math.sin(angle)) < 0.0001 &&
      Math.cos(angle) > 0.999 &&
      !chase.orbit.active &&
      e.rotation.z === 0
    )
  })
}
async function zoom(p) {
  await p.mouse.move(732, 422)
  const zoom = () => p.evaluate(() => alps.game.chase.zoom)
  const wheel = async (dy) => {
    const old = await zoom()
    await p.mouse.wheel(0, dy)
    await p.waitForFunction((v) => alps.game.chase.zoom !== v && !alps.game.chase.zooming, old)
  }
  await wheel(160)
  assert((await zoom()) > 0.1 && (await zoom()) < 0.25)
  await wheel(2001)
  assert.equal(await zoom(), 1)
  assert.equal(await p.evaluate(() => alps.game.chase.eye.fov), 65)
  await wheel(-2001)
  assert.equal(await zoom(), 0)
  assert.equal(await p.evaluate(() => alps.game.chase.eye.fov), 62)
  await centred(p)
}
async function stroll(p) {
  const keys = p.keyboard
  const lap = await p.evaluate(() => alps.game.player.elapsed)
  await keys.press('e')
  await p.waitForFunction(() => alps.game.player.walking)
  assert(!(await p.locator('#rightStop').isVisible()))
  await capture(p, 'on-foot')
  const bearing = () => p.evaluate(() => alps.game.chase.bearing)
  const initial = await bearing()
  const pan = async (dx, dy, button, name) => {
    await p.mouse.move(710, 388)
    await p.mouse.down({ button })
    await p.mouse.move(710 + dx, 388 + dy, { steps: 10 })
    await p.waitForTimeout(1000)
    const held = await bearing()
    await p.mouse.up({ button })
    await p.waitForTimeout(515)
    assert(Math.abs((await bearing()) - held) < 0.0002)
    if (name) await capture(p, name)
    await centred(p)
  }
  await pan(601, 53, 'right', 'uphill')
  assert(Math.abs((await bearing()) - initial) > 2.5)
  await pan(-601, -53, 'left')
  assert(Math.abs((await bearing()) - initial) < 0.001)
  await keys.down('d')
  await p.waitForFunction(() => alps.game.player.x > 3.08)
  await keys.up('d')
  await p.waitForFunction(() => alps.game.player.speed === 0)
  await centred(p)
  assert(Math.abs((await bearing()) - initial) < 0.001)
  assert(
    await p.evaluate(
      () => Math.abs(Math.sin(alps.game.player.heading - alps.game.chase.bearing) - 1) < 0.001,
    ),
  )
  await pan(-350, 75, 'left', 'walk-look')
  await pan(350, -75, 'right')
  await capture(p, 'walk-right')
  await zoom(p)
  // W stays screen-forward after D. Walk right of the board towards the Stroll.
  await keys.down('Shift')
  await keys.down('w')
  await p.waitForFunction(() => alps.game.player.speed > 4.58)
  await p.waitForFunction(() => alps.game.player.s > 3373)
  await keys.up('Shift')
  await p.waitForFunction(() => alps.game.player.speed < 2.69)
  await keys.up('w')
  await centred(p)
  await keys.press('w')
  await p.waitForTimeout(85)
  await keys.down('w')
  await p.waitForFunction(() => alps.game.player.speed > 4.58)
  await p.waitForFunction(() => alps.game.player.s > 3384)
  await capture(p, 'walking')
  await p.waitForFunction(() => alps.game.player.s > 3394)
  await keys.up('w')
  await centred(p)
  await capture(p, 'stroll')
  assert(!(await p.locator('#boots').isVisible()))
  await keys.press('e')
  assert(await p.evaluate(() => alps.game.player.walking))
  await keys.down('s')
  await p.waitForFunction(() => alps.game.player.speed > 2.55)
  assert(await p.evaluate(() => alps.game.player.speed < 2.63))
  await p.waitForFunction(() => alps.game.player.s < 3372.5, null, { timeout: 13000 })
  await keys.up('s')
  await centred(p)
  await p.click('#boots')
  await p.waitForFunction(() => !alps.game.player.walking)
  assert.equal(await p.evaluate(() => alps.game.player.elapsed), lap)
}
// Hold only the local mountain texture. The load screen otherwise passes
// too quickly to check layout or the author credit on a warm cache.
async function loading() {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 })
  let release
  const ready = new Promise((resolve) => {
    release = resolve
  })
  await p.route('**/range.webp*', async (route) => {
    await ready
    await route.continue()
  })
  try {
    await p.goto(url, { waitUntil: 'domcontentloaded' })
    await screen(p, 'loading')
    await p.locator('#loading img').waitFor()
    await p.evaluate(() => document.querySelector('#loading img').decode())
    const logo = await p.locator('#loading img').boundingBox()
    const by = await p.locator('#loading .byline').boundingBox()
    assert.equal(await p.innerText('#loading .byline'), 'by shahdad')
    assert(by.y >= logo.y + logo.height)
    assert(Math.abs(by.x + by.width / 2 - (logo.x + logo.width / 2)) < 1)
    await capture(p, 'loading')
  } finally {
    release()
  }
  await screen(p, 'title')
  await checkDisplay(p, false)
  await p.close()
}
async function play() {
  const p = await make({ viewport: { width: 1440, height: 932 }, deviceScaleFactor: 2 })
  await checkDisplay(p, false)
  const keys = p.keyboard
  await capture(p, 'summit')
  assert.equal(await p.locator('#light, #lightName, #measure').count(), 0)
  assert.deepEqual(await p.locator('.byline').allTextContents(), ['by shahdad', 'by shahdad'])
  assert.equal((await p.innerText('#ski')).trim(), 'Start ski')
  await keys.press('l')
  assert.equal(await p.evaluate(() => alps.game.light.dusk.value), 1)
  await look(p, 'left', 415, 'summit-view')
  assert.equal(await p.innerText('#name'), 'Inspired by Whistler, BC')
  assert.equal(await p.locator('#next,#prev').count(), 0)
  await keys.press('Tab')
  assert.equal(await p.evaluate(() => document.activeElement?.id), 'ski')
  await p.click('#controls')
  await screen(p, 'help')
  await p.locator('#sensitivity').fill('95')
  assert.equal(await p.evaluate(() => alps.game.chase.orbit.sensitivity), 0.95)
  await capture(p, 'controls')
  await keys.press('Escape')
  await p.click('#sound')
  await screen(p, 'sound')
  for (const id of ['fx', 'music']) {
    await p.locator('#' + id).fill('42')
    assert.equal(await p.evaluate((k) => window.alps.sound[k], id), 0.42)
  }
  await p.click('#mute')
  assert(await p.evaluate(() => window.alps.sound.muted))
  await keys.press('Escape')
  await keys.press('m')
  assert.equal(await p.evaluate(() => localStorage.getItem('alps.mute')), '0')
  assert.equal(await p.evaluate(() => alps.game.origin), 'midstation')
  await p.click('#startSummit')
  await screen(p, 'run')
  assert(await p.evaluate(() => alps.game.player.s < -350))
  await keys.down('w')
  await p.waitForFunction(() => window.alps.game.player.tuck > 0.8)
  assert(await p.locator('#trailMap.hint').isVisible())
  await look(p, 'left', 390, 'on-snow')
  assert(
    await p.evaluate(
      () => Number(document.getElementById('kms').textContent) === Math.round(alps.game.player.speed * 2.5),
    ),
  )
  assert.deepEqual(
    await p.evaluate(() => [alps.game.player.x, alps.game.player.heading, alps.game.chase.eye.rotation.z]),
    [0, 0, 0],
  )
  await keys.up('w')
  await keys.down('ArrowRight')
  await p.waitForFunction(() => window.alps.game.player.heading > 0.23)
  await keys.up('ArrowRight')
  const heading = await p.evaluate(() => alps.game.player.heading)
  await keys.down('w')
  await p.waitForTimeout(390)
  assert.equal(await p.evaluate(() => alps.game.player.heading), heading)
  await keys.up('w')
  await keys.press('Space')
  await p.waitForFunction(() => window.alps.game.player.air > 0.15)
  await capture(p, 'jump')
  await p.waitForFunction(() => window.alps.game.player.float > 0)
  assert(
    await p.evaluate(
      () =>
        alps.game.jumpMetres >= 5 &&
        document.getElementById('gateTally').textContent === alps.game.jumpMetres + ' m jump',
    ),
  )
  assert(!(await p.locator('#trailMap.hint').isVisible()))
  await keys.down('a')
  await p.waitForFunction(() => window.alps.game.player.edge < -0.9)
  await keys.up('a')
  await keys.press('c')
  assert(await p.evaluate(() => window.alps.game.chase.wide))
  await keys.press('c')
  await keys.down('s')
  await p.waitForFunction(() => alps.game.player.speed === 0)
  await zoom(p)
  // Check both discovery paths after the short first-run label is gone.
  const label = (opacity) =>
    p.waitForFunction(
      (value) => getComputedStyle(document.querySelector('#trailMap .fold'), '::before').opacity === value,
      opacity,
    )
  await label('0')
  await p.locator('#trailMap .fold').hover()
  await label('1')
  await p.mouse.move(720, 460)
  await label('0')
  await keys.press('Tab')
  assert.equal(await p.evaluate(() => document.activeElement.id), 'trailMap')
  await label('1')
  await keys.press('Enter')
  await screen(p, 'board')
  await keys.up('s')
  await keys.press('t')
  await screen(p, 'run')
  await keys.press('Escape')
  await screen(p, 'paused')
  const at = await p.evaluate(() => window.alps.game.player.s)
  await capture(p, 'paused')
  assert.equal(await p.locator('#light').count(), 0)
  assert.equal(await p.evaluate(() => localStorage.getItem('alps.evening')), null)
  assert.equal(at, await p.evaluate(() => window.alps.game.player.s))
  await p.click('#recover')
  await screen(p, 'run')
  assert(
    await p.evaluate(() => Math.abs(alps.game.player.x - alps.game.mountain.line(alps.game.player.s)) < 2),
  )
  assert.equal(await p.evaluate(() => alps.game.light.dusk.value), 1)
  await p.mouse.move(330, 410)
  await p.mouse.down()
  await p.mouse.move(491, 450)
  await p.evaluate(() => window.dispatchEvent(new Event('blur')))
  await screen(p, 'paused')
  await p.mouse.up()
  assert(!(await p.evaluate(() => alps.game.chase.orbit.holding)))
  await keys.press('Enter')
  await screen(p, 'run')
  await keys.press('r')
  assert(await p.evaluate(() => window.alps.game.player.s < 1))
  // Turn while looking away, then countersteer during the return.
  await p.mouse.move(711, 402)
  await p.mouse.down()
  await p.mouse.move(948, 427, { steps: 8 })
  await p.waitForTimeout(590)
  const heldBearing = await p.evaluate(() => alps.game.chase.bearing)
  await keys.down('d')
  await p.waitForFunction(() => alps.game.player.heading > 0.43)
  await keys.up('d')
  assert(Math.abs((await p.evaluate(() => alps.game.chase.bearing)) - heldBearing) < 0.005)
  await p.mouse.up()
  await keys.down('a')
  await p.waitForFunction(() => alps.game.player.heading < 0.22)
  await keys.up('a')
  await centred(p)
  assert(await p.evaluate(() => alps.game.player.heading > 0.05))
  await capture(p, 'turn-return')
  await keys.press('r')
  await p.evaluate(() => window.dispatchEvent(new Event('blur')))
  await screen(p, 'paused')
  await p.click('#pauseMap')
  await screen(p, 'board')
  assert.equal(await p.locator('#endMap').isVisible(), false)
  await p.click('#closeMap')
  await p.click('#change')
  await screen(p, 'title')
  await p.waitForFunction(() => window.alps.sound.mix.source.currentTime > 0)
  await p.waitForFunction(
    () =>
      window.alps.sound.mix.contact.buffer?.duration > 1 &&
      window.alps.sound.mix.crowd.buffer?.duration > 15,
  )
  await p.click('#startSummit')
  await keys.press('h')
  await p.waitForFunction(
    () =>
      document.body.classList.contains('quiet') &&
      ['nav', '#hud'].every((s) => getComputedStyle(document.querySelector(s)).opacity === '0'),
  )
  const memory = []
  for (let i = 1; i <= 5; i++) {
    await descend(p, i, i % 2 === 0)
    await p.waitForFunction(() => window.alps.game.valley.village.visible)
    const usage = await p.evaluate(() => {
      const g = window.alps.game
      return {
        ...g.renderer.info.memory,
        trees: g.valley.forest.children.reduce((s, b) => s + (b.layers.isEnabled(0) ? b.count : 0), 0),
      }
    })
    assert(usage.trees > 80)
    memory.push(usage)
    if (i === 1) {
      await capture(p, 'plaza')
      await keys.press('h')
      await stroll(p)
      await keys.press('Enter')
      await screen(p, 'board')
      await capture(p, 'board')
      await p.click('#closeMap')
      await glide(p, 'left', 'Take a seat')
      await keys.press('Enter')
      await screen(p, 'cafe')
      await p.waitForFunction(() => window.alps.sound.cup)
      await capture(p, 'cafe')
      await p.click('#action')
      await screen(p, 'plaza')
      assert.equal(await p.evaluate(() => window.alps.game.nearby), 'cafe')
      await glide(p, 'right', 'Trail board')
    }
    if (i === 5) break
    if (i === 3) {
      await p.click('#split')
      await p.click('#lap')
      await screen(p, 'run')
      continue
    }
    await glide(p, 'right', 'Ride gondola')
    await p.click('#action')
    await screen(p, 'destinations')
    await p.click('#liftRoundhouse')
    await screen(p, 'ride')
    if (i === 1) {
      await capture(p, 'boarding')
      await p.evaluate(() => window.dispatchEvent(new Event('blur')))
      await screen(p, 'paused')
      const t = await p.evaluate(() => window.alps.game.clock)
      await p.waitForTimeout(190)
      assert.equal(await p.evaluate(() => window.alps.game.clock), t)
      await p.click('#resume')
      await screen(p, 'ride')
      await p.waitForFunction(() => window.alps.game.clock > 5)
      await capture(p, 'island')
      await p.waitForFunction(() => window.alps.game.clock > 10.65)
      await capture(p, 'unload')
      await keys.down('w')
      await screen(p, 'roundhouse')
      await keys.up('w')
    } else if (i === 2) await p.click('#action')
    else {
      // Exercise visibilitychange separately from the blur handler.
      await p.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, value: true })
        document.dispatchEvent(new Event('visibilitychange'))
      })
      await screen(p, 'paused')
      await p.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, value: false })
        document.dispatchEvent(new Event('visibilitychange'))
      })
      await p.click('#resume')
      await p.click('#action')
    }
    await screen(p, 'roundhouse')
    await p.waitForTimeout(260)
    assert.deepEqual(
      await p.evaluate(() => {
        const g = window.alps.game,
          p = g.player
        return [g.laps.length, p.x, p.s, p.speed, p.tuck, p.elapsed, g.valley.lodge.visible]
      }),
      [i, 0, 0, 0, 0, 0, true],
    )
    await keys.press('Enter')
  }
  console.log('Plaza resources after each lap', memory)
  for (const key of ['geometries', 'textures']) assert(memory[4][key] <= memory[1][key] + 1)
  await p.click('#action')
  await screen(p, 'board')
  assert.equal(await p.locator('#history article').count(), 5)
  const row = p.locator('#history article')
  assert.equal(await p.locator('#history small').count(), 0)
  assert.doesNotMatch(
    await p.innerText('#history'),
    /Whiskey Jack|Expressway|Lower Olympic|Fir Glade|Best|\d+:\d+/,
  )
  assert.match(
    await row.first().innerText(),
    /Run 5 · Roundhouse\s+\d+\/24 gates.+Jump height [\d.]+ m.+km\/h/,
  )
  const mapLabel = () => p.locator('#paper canvas').getAttribute('aria-label')
  assert.match(await mapLabel(), /run 5 via Village Run/)
  await row.nth(1).click()
  assert.match(await mapLabel(), /run 4 via Fir Glade/)
  await row.first().focus()
  await p.keyboard.press('Enter')
  assert.match(await mapLabel(), /run 5 via Village Run/)
  await capture(p, 'five')
  await p.click('#endMap')
  await screen(p, 'done')
  assert.equal(await p.innerText('#duration'), '5')
  assert.match(await p.innerText('#record'), /^\d+ minutes( \d+ seconds?)? on snow$/)
  assert.equal(await p.innerText('#drop'), '6,025 m')
  assert.equal(
    await p.innerText('#top'),
    await p.evaluate(() => Math.round(Math.max(...alps.game.laps.map((l) => l.top)) * 2.5) + ' km/h'),
  )
  await p.waitForTimeout(1550)
  await capture(p, 'done')
  await p.click('#back')
  await screen(p, 'board')
  await p.click('#closeMap')
  await p.click('#again')
  await screen(p, 'title')
  assert.equal(await p.evaluate(() => window.alps.game.laps.length), 0)
  const records = () =>
    p.evaluate(() =>
      ['village', 'fir'].map((key) => Number(localStorage.getItem('alps.best.whistler.v4.' + key))),
    )
  const times = await records()
  assert(times.every((t) => t > 0))
  // Even old preferences should not change the evening scene.
  await p.evaluate(() => localStorage.setItem('alps.evening', '0'))
  await p.reload()
  await screen(p, 'title')
  assert.deepEqual(await records(), times)
  assert(await p.evaluate(() => alps.game.light.dusk.value === 1))
  assert.equal(await p.evaluate(() => window.alps.sound.music), 0.42)
  assert.equal(await p.evaluate(() => alps.game.chase.orbit.sensitivity), 0.95)
  await p.close()
}

async function touch() {
  const p = await make(
    {
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
    },
    url,
    true,
  )
  assert(await p.evaluate(() => window.alps.game.chase.reduced))
  await checkDisplay(p, true)
  await capture(p, 'phone')
  assert(await p.evaluate(() => alps.game.light.dusk.value === 1))
  await capture(p, 'evening-phone')
  await p.tap('#controls')
  assert(await p.locator('#help .touch').isVisible())
  await p.tap('#closeHelp')
  await p.tap('#ski')
  await screen(p, 'run')
  const session = await p.context().newCDPSession(p)
  const send = (type, x, y) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x, y }] : [] })
  await send('touchStart', 171, 520)
  await send('touchMove', 98, 431)
  await p.waitForFunction(() => window.alps.game.player.edge < -0.76 && window.alps.game.player.tuck > 0.56)
  await send('touchEnd')
  await p.touchscreen.tap(220, 366)
  await p.waitForFunction(() => window.alps.game.player.air > 0.12)
  await p.tap('#pause')
  await p.tap('#restart')
  await descend(p, 1, true, send)
  await p.tap('#boots')
  await p.waitForFunction(() => alps.game.player.walking)
  const finger = (id, x, y) => ({ id, x, y })
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [finger(1, 86, 398)] })
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [finger(1, 86, 398), finger(2, 157, 306)],
  })
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [finger(1, 86, 398), finger(2, 343, 306)],
  })
  await p.waitForFunction(() => alps.game.chase.orbit.yaw > 1.7)
  await capture(p, 'phone-orbit')
  const held = await p.evaluate(() => alps.game.chase.bearing)
  await send('touchEnd')
  await p.waitForFunction(() => !alps.game.chase.orbit.active)
  await p.waitForTimeout(670)
  assert(Math.abs((await p.evaluate(() => alps.game.chase.walkBearing)) - held) < 0.0001)
  await send('touchStart', 142, 526)
  await send('touchMove', 238, 526)
  await p.waitForFunction(() => alps.game.player.speed > 2.35)
  await send('touchEnd')
  await p.waitForFunction(() => alps.game.player.speed === 0)
  assert(Math.abs((await p.evaluate(() => alps.game.chase.bearing)) - held) < 0.0001)
  await p.tap('#boots')
  await glide(p, 'left', 'Take a seat', true)
  await p.tap('#action')
  await screen(p, 'cafe')
  await coast(p, 550)
  await capture(p, 'phone-terrace')
  await p.tap('#action')
  await glide(p, 'right', 'Trail board', true)
  await glide(p, 'right', 'Ride gondola', true)
  await p.tap('#action')
  await screen(p, 'destinations')
  await p.tap('#liftSummit')
  await screen(p, 'summit')
  await p.tap('#returnMap')
  await screen(p, 'board')
  await capture(p, 'still-ride')
  await p.tap('#closeMap')
  await screen(p, 'summit')
  await p.setViewportSize({ width: 844, height: 390 })
  await p.tap('#action')
  await screen(p, 'run')
  await descend(p, 2)
  await capture(p, 'landscape')
  await p.tap('#split')
  await capture(p, 'landscape-map')
  await p.tap('#closeMap')
  await p.tap('#endDay')
  await screen(p, 'done')
  await p.close()
}
async function midstation(touch) {
  const p = await make({
    viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 780 },
    isMobile: touch,
    hasTouch: touch,
    reducedMotion: touch ? 'reduce' : 'no-preference',
  })
  const press = (id) => (touch ? p.tap('#' + id) : p.click('#' + id))
  const approach = async () => {
    await screen(p, 'run')
    assert(await p.isHidden('#midStop'))
    await skiTo(p, 1570)
    await p.locator('#midStop').waitFor()
  }
  const tag = touch ? 'touch-' : ''
  await press('startSummit')
  await approach()
  await capture(p, tag + 'approach')
  if (touch) await press('midStop')
  else await p.keyboard.press('e')
  await screen(p, 'station')
  const state = () =>
    p.evaluate(() => {
      const g = window.alps.game,
        r = g.player
      return [r.x, r.s, r.heading, r.speed, r.elapsed, g.gateCount]
    })
  const stopped = await state()
  await capture(p, tag + 'midstation')
  await press('pause')
  await press('pauseMap')
  assert.match(await p.innerText('#daySum'), /5[12345]% down/)
  await press('closeMap')
  await press('resume')
  await screen(p, 'station')
  assert.deepEqual(await state(), stopped)
  await press('keepSkiing')
  await screen(p, 'run')
  await p.waitForFunction((s) => window.alps.game.player.s > s, stopped[1])
  if (touch) await press('midStop')
  else await p.keyboard.press('Enter')
  await screen(p, 'station')
  await press('toSummit')
  if (!touch) {
    await screen(p, 'ride')
    assert.equal(await p.evaluate(() => window.alps.game.trip.lane), -1)
    await capture(p, 'midstation-up')
    await p.keyboard.press('Escape')
  }
  await screen(p, 'summit')
  assert.equal(await p.innerText('#action'), 'Start ski')
  await press('action')
  await approach()
  await press('midStop')
  await press('toVillage')
  if (!touch) {
    await screen(p, 'ride')
    assert.equal(await p.evaluate(() => window.alps.game.trip.lane), 1)
    await capture(p, 'midstation-down')
  }
  await p.locator('body[data-screen="plaza"]').waitFor({ state: 'attached', timeout: 18000 })
  assert.equal(await p.innerText('#boots'), 'Put on skis')
  assert.equal(await p.innerText('#endDay'), 'Back to start')
  assert.equal(await p.evaluate(() => window.alps.game.laps.length), 0)
  await press('endDay')
  await press('ski')
  await screen(p, 'run')
  assert(
    await p.evaluate(
      () => alps.game.origin === 'midstation' && alps.game.player.s >= 1630 && alps.game.gateTotal === 6,
    ),
  )
  assert(await p.isHidden('#midStop'))
  await skiTo(p, 3300)
  await p.waitForFunction(() => window.alps.game.laps.length === 1)
  await p.keyboard.press('r')
  await screen(p, 'run')
  assert(await p.evaluate(() => alps.game.origin === 'midstation' && alps.game.player.s >= 1630))
  await skiTo(p, 1990)
  if (touch) await p.setViewportSize({ width: 568, height: 320 })
  await press('pause')
  await screen(p, 'paused')
  await capture(p, tag + 'pause-village')
  const rect = await p.locator('#pauseVillage').boundingBox()
  assert(rect && rect.y >= 0 && rect.y + rect.height <= p.viewportSize().height)
  await press('pauseVillage')
  await screen(p, 'plaza')
  assert.equal(await p.innerText('#boots'), 'Put on skis')
  assert.equal(await p.innerText('#split'), 'Trail map')
  await press('split')
  await screen(p, 'board')
  assert.equal(await p.locator('#history article').count(), 1)
  await press('closeMap')
  await press('endDay')
  await screen(p, 'done')
  assert.equal(await p.innerText('#duration'), '1')
  await p.close()
}
async function offline() {
  const p = await make({}, pathToFileURL(resolve('Alps.html')).href)
  assert.equal(await p.innerText('#name'), 'Inspired by Whistler, BC')
  assert.equal(await p.locator('#light').count(), 0)
  await p.click('#ski')
  await p.keyboard.down('ArrowUp')
  await p.waitForFunction(() => Number(document.getElementById('kms').textContent) > 25)
  await capture(p, 'standalone')
  await p.keyboard.press('Escape')
  await screen(p, 'paused')
  assert(await p.evaluate(() => !('alps' in window)))
  await p.close()
}
try {
  await loading()
  await play()
  await touch()
  await midstation(false)
  await midstation(true)
  if (process.argv.includes('--offline')) await offline()
  assert.deepEqual(problems, [])
  console.log('Browser checks passed. Captures in ' + output)
} finally {
  await browser.close()
  await server.close()
}
