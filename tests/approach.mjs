// Inspect the actual forest batches and paint shader in Chrome. Isolate the
// chosen tree from its neighbours and keep its projected size constant, so
// changes in RGB or in the silhouette can be measured across the old seams.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { startTestServer } from './server.mjs'

const server = await startTestServer()
const output = '.checks/approach-' + Date.now()
await mkdir(output)
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--mute-audio'] })
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } })
  const problems = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error') problems.push(e.text().slice(0, 260))
  })
  await page.goto(server.resolvedUrls.local[0] + '?inspect')
  await page.waitForSelector('#ski')
  await page.click('#ski')
  const distances = [110, 106, 39, 35, 18, 8, 39]
  const shots = await page.evaluate((distances) => {
    const game = alps.game,
      m = game.mountain,
      forest = game.valley.forest,
      r = game.renderer
    game.draw = () => {}
    game.advance = () => {}
    r.setSize(224, 420, false)
    r.setClearColor(0x000000)
    const trees = m.props.filter((t) => t.type === 'fir')
    const subjects = [
      trees.find((t) => t.s > 1530 && t.size > 16 && Math.abs(t.x - m.line(t.s)) < m.width(t.s) + 6),
      trees.find((t) => t.s > 1900 && t.size < 4 && Math.abs(t.x) < 100),
      trees.find((t) => t.s > 2650 && t.size > 11 && Math.abs(t.x) > 168),
      trees.find((t) => t.s > 3350 && Math.abs(t.x) < 35),
    ]
    return subjects.map((t) => {
      if (!t) throw Error('No tree at measuring site')
      const cam = game.chase.eye.clone(),
        mat = cam.matrixWorld.clone()
      cam.rotation.set(0, 0, 0)
      const h = t.size * 0.63,
        w = (h * 224) / 420
      cam.projectionMatrix.makeOrthographic(-w, w, h, -h, 0.01, 400)
      return distances.map((d) => {
        cam.position.set(t.x, t.y + t.size * 0.5, -t.s + d)
        cam.updateMatrixWorld()
        const light = game.light.aim(t.x, t.y + d * 0.27, t.s - d, 0, false)
        forest.move(cam, light)
        for (const mesh of forest.children) {
          if (!mesh.layers.isEnabled(0)) continue
          const a = mesh.instanceMatrix.array
          for (let i = 0; i < mesh.count; i++) {
            if (a[i * 16 + 12] !== Math.fround(t.x) || a[i * 16 + 14] !== Math.fround(-t.s)) continue
            const one = new mesh.constructor(mesh.geometry, mesh.material, 1)
            mesh.getMatrixAt(i, mat)
            one.setMatrixAt(0, mat)
            one.frustumCulled = false
            r.render(one, cam)
            const frame = r.domElement.toDataURL('image/png')
            one.dispose()
            return frame
          }
        }
        throw Error('Tree missing at ' + d)
      })
    })
  }, distances)
  assert.deepEqual(problems, [])
  console.log(output)
  const panels = []
  const readings = []
  for (const [id, captures] of shots.entries()) {
    const decoded = await Promise.all(
      captures.map(async (src, i) => {
        const input = Buffer.from(src.split(',')[1], 'base64')
        if (i < 6) panels.push({ input, left: i * 224, top: id * 420 })
        return sharp(input).removeAlpha().raw().toBuffer()
      }),
    )
    for (const [a, b] of [
      [0, 1],
      [2, 3],
      [3, 4],
      [4, 5],
      [2, 6],
    ]) {
      let rgb = 0,
        silhouette = 0,
        count = 0
      for (let j = 0; j < decoded[a].length; j += 3) {
        const A = decoded[a],
          B = decoded[b]
        if (!A[j + 2] && !B[j + 2]) continue
        count++
        if (!!A[j + 2] !== !!B[j + 2]) silhouette++
        for (let c = 0; c < 3; c++) rgb += Math.abs(A[j + c] - B[j + c])
      }
      assert(count > 5000)
      const mean = rgb / (count * 3)
      readings.push({
        subject: id,
        from: distances[a],
        to: distances[b],
        mean: +mean.toFixed(3),
        silhouette,
        count,
      })
    }
  }
  await sharp({ create: { width: 224 * 6, height: 420 * shots.length, channels: 3, background: '#000' } })
    .composite(panels)
    .png()
    .toFile(output + '/firs.png')
  await writeFile(output + '/readings.json', JSON.stringify(readings, null, 2))
  console.table(readings)
  assert(readings.every((sample) => sample.silhouette < sample.count * 0.001 && sample.mean < 3))
  assert(readings.filter((s) => s.from <= 39).every((sample) => sample.mean < 0.1))
} finally {
  await browser.close()
  await server.close()
}
