import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Mountain } from '../src/mountain'
import { Terrain } from '../src/terrain'
import { Whistler, returnViews } from '../src/whistler'

test('the detail window is bounded, with matching heights and normals on every shared edge', () => {
  const m = new Mountain(1)
  const world = new Terrain(m, new T.MeshBasicMaterial())
  for (const s of [0, 81, 106.7, 402, 890, 1050, 1850, 0]) {
    world.move(s)
    assert(world.children.length <= 23)
    const strips = (world.children as T.Mesh[])
      .map((mesh) => {
        const g = mesh.geometry
        const pos = g.getAttribute('position'),
          norm = g.getAttribute('normal')
        const last = pos.count - 1
        let count = 0
        while (pos.getZ(count) === pos.getZ(0)) count++
        assert(g.index && g.index.count % 3 === 0 && pos.count < 65536)
        for (let i = 0; i < g.index.count; i += 53) assert(g.index.getX(i) < pos.count)
        return { start: -pos.getZ(0), end: -pos.getZ(last), pos, norm, count }
      })
      .sort((a, b) => a.start - b.start)
    for (let j = 1; j < strips.length; j++) {
      const a = strips[j - 1],
        b = strips[j]
      assert.equal(a.end, b.start)
      assert.equal(a.count, b.count)
      for (let i = 0; i < a.count; i++) {
        const k = a.pos.count - a.count + i
        assert.equal(a.pos.getX(k), b.pos.getX(i))
        assert.equal(a.pos.getY(k), b.pos.getY(i))
        assert.equal(a.norm.getX(k), b.norm.getX(i))
        assert.equal(a.norm.getY(k), b.norm.getY(i))
        assert.equal(a.norm.getZ(k), b.norm.getZ(i))
      }
    }
  }
})

test('incremental terrain lighting matches reference normals and keeps scenery through lift cuts', () => {
  const m = new Whistler()
  const world = new Terrain(m, new T.MeshBasicMaterial(), returnViews)
  let saved: T.BufferGeometry | undefined
  for (const [j, s] of [0, 515, 1440, 1711, 2505, 3240, 3371, 1716, 1685, 25, 0].entries()) {
    world.move(s, s < 32 || s > 3230 || j >= 7)
    assert(world.children.length <= 32)
    const meshes = world.children as T.Mesh[]
    const g = meshes.find((o) => {
      const p = o.geometry.getAttribute('position')
      return -p.getZ(0) <= s && -p.getZ(p.count - 1) > s
    })!.geometry
    if (j === 0) saved = g
    if (j === 10) assert.equal(g, saved, 'Roundhouse should reuse its prepared strip')
    const reference = g.clone()
    reference.computeVertexNormals()
    const pos = g.getAttribute('position'),
      normals = g.getAttribute('normal')
    const truth = reference.getAttribute('normal')
    const bottom = pos.getZ(0),
      top = pos.getZ(pos.count - 1)
    // Seam normals intentionally use the shared finite difference.
    for (let i = 0; i < pos.count; i += 13) {
      if (pos.getZ(i) === bottom || pos.getZ(i) === top) continue
      assert(Math.abs(normals.getX(i) - truth.getX(i)) < 0.000001)
      assert(Math.abs(normals.getY(i) - truth.getY(i)) < 0.000001)
      assert(Math.abs(normals.getZ(i) - truth.getZ(i)) < 0.000001)
    }
    reference.dispose()
  }
})
