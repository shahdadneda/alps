// Exercise close interactions with real input, including blocked steps,
// landmark orbits, and resuming the exact run behind a live trail map.
import { startTestServer } from './server.mjs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const server = await startTestServer()
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--mute-audio'] })
const dir = '.checks/village-' + Date.now()
await mkdir(dir)
console.log(dir)
const errors = []
async function check(phone) {
  const page = await browser.newPage({
    viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 810 },
    deviceScaleFactor: 1.25,
    hasTouch: phone,
    isMobile: phone,
    reducedMotion: phone ? 'reduce' : 'no-preference',
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text().slice(0, 480))
  })
  const name = phone ? 'phone-' : ''
  const snap = async (id, delay = 310) => {
    await page.waitForTimeout(delay)
    await page.screenshot({ path: dir + '/' + name + id + '.jpg', quality: 95, scale: 'css' })
  }
  const press = (k) => page.keyboard.press(k)
  const click = (id) => (phone ? page.tap('#' + id) : page.click('#' + id))
  const screen = (id) => page.waitForFunction((id) => document.body.dataset.screen === id, id)
  page.setDefaultTimeout(16000)
  await page.goto(server.resolvedUrls.local[0] + '?inspect')
  await click('ski')
  await screen('run')
  await page.evaluate(() => {
    let g = alps.game,
      p = g.player,
      m = g.mountain
    while (p.s < 1900 && p.elapsed < 162) {
      const lead = p.s + 24
      g.tick({
        tuck: 1,
        brake: 0,
        jump: false,
        turn: Math.max(
          -1,
          Math.min(1, (Math.atan2(m.line(lead) + m.branch(lead) - p.x, 24) - p.heading) * 3.7),
        ),
      })
    }
    g.chase.update(p, m, 0, 0, false, true)
  })
  const mapControl = page.getByRole('button', { name: 'Open trail map' })
  const button = await mapControl.boundingBox()
  assert(button && button.width >= 44 && button.height >= 44)
  assert(await mapControl.locator('.fold svg').isVisible())
  const endpoint = page.getByRole('img', { name: 'Village at the finish' })
  assert(await endpoint.locator('svg').isVisible())
  assert.equal(await mapControl.locator('.destination').count(), 0)
  const village = await endpoint.boundingBox()
  const rail = await mapControl.locator('.track').boundingBox()
  assert(Math.abs(village.y - rail.y - rail.height) < 1)
  assert(Math.abs(village.x + village.width / 2 - rail.x - rail.width / 2) < 1)
  assert(village.y >= button.y + button.height - 0.1)
  assert.equal(await endpoint.evaluate((el) => el.tabIndex), -1)
  assert.notEqual(await endpoint.evaluate((el) => getComputedStyle(el).cursor), 'pointer')
  if (phone) await endpoint.tap()
  else await endpoint.click()
  assert.equal(await page.locator('body').getAttribute('data-screen'), 'run')
  assert.equal(await page.evaluate(() => alps.game.player.air), 0)
  assert.equal(await mapControl.evaluate((el) => getComputedStyle(el).cursor), 'pointer')
  assert.equal(await mapControl.getAttribute('aria-keyshortcuts'), 'T')
  await snap('glade')
  if (phone) await mapControl.locator('.fold').tap()
  else {
    await mapControl.hover()
    await page.waitForFunction(
      () => getComputedStyle(document.querySelector('#trailMap .fold'), '::before').opacity === '1',
    )
    await mapControl.click({ position: { x: button.width / 2, y: button.height - 14 } })
  }
  await screen('board')
  const state = () =>
    page.evaluate(() => {
      const p = alps.game.player
      return [p.x, p.s, p.elapsed, p.speed, p.heading, alps.game.passed.length]
    })
  const stopped = await state()
  assert(stopped[1] > 1899 && stopped[1] < 2070)
  assert.match(await page.innerText('#log h2'), /Fir Glade/)
  assert.match(await page.locator('#paper canvas').getAttribute('aria-label'), /you are on Fir Glade/)
  assert(
    await page.evaluate(() => {
      const { x, s } = alps.game.player
      const [r, g, b] = document
        .querySelector('#paper canvas')
        .getContext('2d')
        .getImageData(
          491 + x * 2.73,
          146 + (959 * (s + 360)) / (alps.game.mountain.route.length + 360),
          1,
          1,
        ).data
      return r > 220 && g < 90 && b < 60
    }),
  )
  await snap('here')
  if (!phone) await page.keyboard.down('a')
  assert.deepEqual(await state(), stopped)
  if (!phone) await press('t')
  else await click('closeMap')
  await screen('run')
  await page.waitForFunction((t) => alps.game.player.s > t + 1, stopped[1])
  assert.equal((await state())[4], stopped[4])
  if (!phone) {
    await page.keyboard.up('a')
    await press('h')
    assert(!(await page.isVisible('#trailMap')))
    await press('h')
  }
  // Cut the long skiing interval. Use the actual finish logic and boots button.
  await page.evaluate(() => {
    const g = alps.game,
      p = g.player,
      m = g.mountain
    while (g.phase === 'run' && p.elapsed < 232) {
      const lead = p.s + 25
      g.tick({
        tuck: 1,
        brake: 0,
        jump: false,
        turn: Math.max(
          -1,
          Math.min(1, (Math.atan2(m.line(lead) + m.branch(lead) - p.x, 25) - p.heading) * 3.7),
        ),
      })
    }
    for (let i = 0; i < 2200; i++) g.tick({ tuck: 0, brake: 0, turn: 0, jump: false })
  })
  await screen('plaza')
  await click('boots')
  await page.waitForFunction(() => alps.game.player.walking)
  const lap = await page.evaluate(() => alps.game.last.seconds)
  const place = (x, s, heading = 0) =>
    page.evaluate(
      ({ x, s, heading }) => {
        const g = alps.game,
          p = g.player
        Object.assign(p, { x, s, y: g.mountain.height(x, s), heading })
        g.chase.update(p, g.mountain, 0, 0, false, true, true)
      },
      { x, s, heading },
    )
  const centred = () =>
    page.waitForFunction(() => {
      const { player: p, chase: c } = alps.game
      return (
        !c.orbit.active &&
        !alps.game.rest &&
        Math.cos(c.bearing - c.walkBearing) > 0.99999 &&
        p.speed === 0 &&
        c.eye.rotation.z === 0
      )
    })
  if (!phone) {
    for (const [x, s, yaw] of [
      [2.72, 3409.3, 0],
      [3.946, 3402.5, Math.PI * 0.39],
      [0.3, 3380.2, 0.02],
      [-23, 3344, 0],
    ]) {
      await place(x, s, yaw)
      for (const key of ['w', 's', 'w']) {
        await page.keyboard.down(key)
        await page.waitForTimeout(575)
        await page.keyboard.up(key)
        assert(
          await page.evaluate((yaw) => {
            const { chase: c, player: p } = alps.game
            return (
              Math.abs(c.bearing - yaw) < 0.001 &&
              Math.abs(p.heading - yaw) < 0.001 &&
              c.eye.rotation.z === 0
            )
          }, yaw),
        )
      }
      await centred()
      console.log('W/S/W', x, s, (await state()).slice(0, 2))
    }
  }
  for (const x of phone ? [2.8] : [2.8, -4.1, -2.48]) {
    const fire = x === -2.48
    const id = fire ? 'fire' : x > 0 ? 'bear-right' : 'bear-left'
    await place(x, fire ? 3388.2 : 3410.6, fire ? -1.48 : 0)
    await page.waitForFunction(
      (label) => document.querySelector('#action').textContent === label,
      fire ? 'Sit by the fire' : 'Sit by the bear',
    )
    await centred()
    await snap(id + '-approach')
    const origin = (await state()).slice(0, 2)
    await click('action')
    await page.waitForFunction(() => alps.game.rest?.progress === 1)
    await snap(id, 760)
    assert(await page.isVisible('#photo'))
    if (!phone && x > 0) {
      // Inspect a generated photo without writing to the system downloads folder.
      await page.evaluate(() => {
        const click = HTMLAnchorElement.prototype.click
        HTMLAnchorElement.prototype.click = function () {
          if (this.download) window.postcard = [this.download, this.href.slice(0, 23), this.href.length]
          else click.call(this)
        }
      })
      await click('photo')
      const photo = await page.evaluate(() => window.postcard)
      assert.match(photo[0], /^Alps-Whistler-evening-/)
      assert.equal(photo[1], 'data:image/jpeg;base64,')
      assert(photo[2] > 45000)
      await page.mouse.move(270, 355)
      await page.mouse.down()
      await page.mouse.move(852, 460, { steps: 15 })
      await snap('bench-orbit', 530)
      await page.mouse.up()
      await page.waitForFunction(() => !alps.game.chase.orbit.active)
      await press('Escape')
    } else if (phone) await click('action')
    else {
      await press('w')
      if (await page.evaluate(() => !alps.game.rest?.rising && !!alps.game.rest))
        await page.keyboard.down('w')
      await page.waitForFunction(() => alps.game.rest?.rising || !alps.game.rest)
      await page.keyboard.up('w')
    }
    await centred()
    const current = await state()
    assert(
      Math.hypot(origin[0] - current[0], origin[1] - current[1]) < 0.001,
      JSON.stringify({ origin, current }),
    )
    assert(!(await page.isVisible('#photo')))
  }
  await place(6.94, 3389.8, 0.51)
  await page.waitForFunction(() => alps.game.buildingSpot)
  for (let stage = 1; stage <= 3; stage++) {
    await snap('snow-' + stage)
    await click('action')
    await page.waitForFunction(
      (stage) => alps.game.snowmanStage === stage && alps.game.buildTime === 1,
      stage,
    )
  }
  await snap('snow-built')
  await place(-11.54, 3378.48, -0.65)
  if (!phone) {
    await page.mouse.move(488, 293)
    await page.mouse.down()
    await page.mouse.move(604, 340, { steps: 5 })
    await page.mouse.up()
    await page.waitForTimeout(185)
  }
  const view = await page.evaluate(() => [alps.game.chase.bearing, alps.game.chase.eye.rotation.x])
  await snap('terrace')
  await page.waitForFunction(() => alps.game.nearby === 'cafe')
  await click('action')
  await screen('cafe')
  await page.waitForFunction(() => alps.game.clock > 3.35)
  await snap('coffee', 120)
  if (!phone) {
    await page.mouse.move(795, 398)
    await page.mouse.down()
    await page.mouse.move(578, 375, { steps: 14 })
    await snap('terrace-look', 440)
    assert(await page.evaluate(() => Math.abs(alps.game.chase.orbit.yaw) > 0.85))
    await page.mouse.up()
    await page.waitForFunction(() => !alps.game.chase.orbit.active)
  }
  // Aim at the two surfaces by projecting their real positions into the
  // viewport, independently of the hit-test used by the game.
  const hit = async (x, z) => {
    const [u, v] = await page.evaluate(
      ({ x, z }) => {
        const eye = alps.game.chase.eye
        const point = eye.position
          .clone()
          .set(x, -1176 + 0.969, z - 3382)
          .project(eye)
        return [((1 + point.x) * innerWidth) / 2, ((1 - point.y) * innerHeight) / 2]
      },
      { x, z },
    )
    if (phone) await page.touchscreen.tap(u, v)
    else await page.mouse.click(u, v)
  }
  await hit(-20.49, 0.26)
  await screen('board')
  await click('closeMap')
  await screen('cafe')
  if (phone) await click('sip')
  else await hit(-21.04, 0.32)
  await page.waitForFunction(() => alps.game.sip > 0.97)
  await snap('sip', 20)
  await page.waitForFunction(() => alps.game.sip === 0)
  await click('action')
  await screen('plaza')
  await page.waitForTimeout(580)
  const after = await page.evaluate(() => [alps.game.chase.bearing, alps.game.chase.eye.rotation.x])
  assert(Math.abs(view[0] - after[0]) < 0.0001 && Math.abs(view[1] - after[1]) < 0.0001)
  assert.equal(await page.evaluate(() => alps.game.player.elapsed), lap)
  assert.deepEqual(errors, [])
  console.log(phone ? 'Touch' : 'Mouse', 'passed')
  await page.close()
}
try {
  await check(false)
  await check(true)
} finally {
  if (errors.length) console.log(errors)
  await browser.close()
  await server.close()
}
