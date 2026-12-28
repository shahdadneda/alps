import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Forest } from '../src/forest'
import { Whistler, returnViews } from '../src/whistler'
import { Terrain } from '../src/terrain'
import type { Prop } from '../src/mountain'

const m = new Whistler()
const trees = m.props.filter((p) => p.type === 'fir')
const material = new T.MeshBasicMaterial()
const forest = new Forest(m, material)
const cam = new T.PerspectiveCamera(65, 1.7, 0.09, 2200)
const sun = new T.OrthographicCamera(-59, 59, 59, -59, 0.5, 280)
const light = new T.Matrix4()
function shadows(p: Prop) {
  sun.position.set(p.x + 110, p.y + 46, -p.s - 74)
  sun.lookAt(p.x, p.y, -p.s)
  sun.updateMatrixWorld()
  return light.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse)
}
function aim(t: Prop, distance: number, side = 0) {
  cam.position.set(t.x + Math.sin(side) * distance, t.y + distance * 0.29, -t.s + Math.cos(side) * distance)
  cam.lookAt(t.x, t.y + t.size * 0.45, -t.s)
  cam.updateMatrixWorld()
  forest.move(cam, light)
}
function batches(layer = 0) {
  return (forest.children as T.InstancedMesh[]).filter((mesh) => mesh.layers.isEnabled(layer))
}
function locate(t: Prop) {
  const results = []
  for (const batch of batches()) {
    const a = batch.instanceMatrix.array
    for (let i = 0; i < batch.count * 16; i += 16) {
      if (a[i + 12] === Math.fround(t.x) && a[i + 14] === Math.fround(-t.s))
        results.push({
          model: batch.geometry.id,
          matrix: a.slice(i, i + 16),
          paint: batch.geometry.getAttribute('tint').array.slice(),
        })
    }
  }
  assert.equal(results.length, 1)
  return results[0]
}
test('a tree keeps its silhouette, colour attributes and transform when approached, passed, culled and revisited', () => {
  for (let i = 100; i < trees.length; i += 1379) {
    const t = trees[i]
    shadows(t)
    aim(t, 190)
    const before = locate(t)
    for (const distance of [109, 107, 76, 38, 36, 17, 4, -8, -52]) {
      aim(t, Math.abs(distance), distance > 0 ? 0 : Math.PI)
      assert.deepEqual(locate(t), before)
    }
    aim(t, 1500)
    assert(
      !batches().some((mesh) => {
        const a = mesh.instanceMatrix.array
        for (let j = 0; j < mesh.count * 16; j += 16)
          if (a[j + 12] === Math.fround(t.x) && a[j + 14] === Math.fround(-t.s)) return true
      }),
    )
    aim(t, 21, 0.7)
    assert.deepEqual(locate(t), before)
  }
})
test('dense slopes have no draw cap holes and rotating the camera never switches off a tree shadow', () => {
  const t = trees.find((a) => a.s >= 1845 && a.s < 1855 && Math.abs(a.x) < 90)!
  shadows(t)
  const snapshot = () => batches(1).map((b) => b.instanceMatrix.array.slice(0, b.count * 16))
  const visible = new T.Frustum(),
    clip = new T.Matrix4(),
    point = new T.Vector3()
  let peak = 0,
    reference
  for (let i = 0; i < 14; i++) {
    aim(t, 7, (i * Math.PI) / 7)
    const current = snapshot()
    if (!reference) reference = current
    assert.deepEqual(current, reference)
    visible.setFromProjectionMatrix(clip.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
    const s = new Set<number>()
    for (const b of batches()) {
      const a = b.instanceMatrix.array
      for (let j = 0; j < b.count * 16; j += 16) s.add(a[j + 12] + a[j + 14] * 10000)
    }
    peak = Math.max(peak, s.size)
    for (const fir of trees) {
      point.set(fir.x, fir.y + fir.size * 0.45, -fir.s)
      if (point.distanceToSquared(cam.position) > 735 ** 2 || !visible.containsPoint(point)) continue
      assert(s.has(Math.fround(fir.x) + Math.fround(-fir.s) * 10000))
    }
  }
  assert(peak > 6900)
  assert(reference!.some((list) => list.length > 0))
})
test('the rear terrain window stays bounded and uphill views do not trigger strip rebuilds', () => {
  const world = new Terrain(m, material, returnViews)
  world.move(1700)
  const meshes = world.children.slice()
  assert(meshes.length <= 30)
  cam.position.set(0, m.height(0, 1700) + 5, -1700)
  for (const [i, dir] of [1, -1, 1, -1].entries()) {
    cam.rotation.set(0, dir === 1 ? 0 : Math.PI, 0, 'YXZ')
    cam.updateMatrixWorld()
    world.cull(cam)
    const shown = (world.children as T.Mesh[]).filter((mesh) => mesh.visible)
    assert.deepEqual(
      world.children.map((o) => o.id),
      meshes.map((o) => o.id),
    )
    assert(shown.length === (i % 2 === 0 ? meshes.length - 10 : 11))
    for (const mesh of shown) {
      const start = -mesh.geometry.getAttribute('position').getZ(0)
      assert(dir > 0 ? start + 80 > 1700 : start < 1700)
    }
  }
})

test('terrain band clipping leaves every potentially visible triangle intact around the plaza', () => {
  const world = new Terrain(m, material)
  const camera = new T.PerspectiveCamera(58, 1.55, 0.04, 1700)
  const view = new T.Frustum(),
    clip = new T.Matrix4()
  const p = new T.Vector3()
  const s = m.route.length + 75
  world.move(s, true)
  camera.position.set(-9, m.height(-9, s) + 2.1, -s)
  for (const yaw of [0, 0.31, 1.01, Math.PI * 0.5, 2.33, Math.PI, 4.75, 5.8]) {
    camera.rotation.set(-0.154, yaw, 0, 'YXZ')
    camera.updateMatrixWorld()
    world.cull(camera)
    view.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    let original = 0,
      drawn = 0
    for (const obj of world.children as T.Mesh[]) {
      const g = obj.geometry,
        index = g.index!,
        pos = g.getAttribute('position')
      const start = obj.visible ? g.drawRange.start : 0,
        end = obj.visible ? start + g.drawRange.count : 0
      original += index.count
      drawn += end - start
      assert.equal(start % 3, 0)
      assert.equal(end % 3, 0)
      // A triangle outside the draw must be entirely beyond at least
      // one clip plane. This includes coarse-to-fine transition triangles.
      for (let i = 0; i < index.count; i += 3) {
        if (i === start && end > start) i = end
        if (i === index.count) break
        let clipped = false
        for (const plane of view.planes) {
          if (plane.distanceToPoint(p.fromBufferAttribute(pos, index.getX(i))) >= 0) continue
          if (plane.distanceToPoint(p.fromBufferAttribute(pos, index.getX(i + 1))) >= 0) continue
          if (plane.distanceToPoint(p.fromBufferAttribute(pos, index.getX(i + 2))) >= 0) continue
          clipped = true
          break
        }
        assert(clipped, 'clipped terrain at camera yaw ' + yaw)
      }
    }
    assert(drawn > 0 && drawn < original)
  }
})
