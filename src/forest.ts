import * as T from 'three'
import { mobile } from './display'
import { random } from './maths'
import type { Mountain, Prop } from './mountain'

// Snow-laden firs along the cut. Each bough has a rounded centre rib,
// two side shoots and a fringe of needles hanging below the snow. Share
// the vertices of a bough so light wraps across a single pillow of snow.
function alpineFir(seed: number) {
  const r = random(7901 + seed)
  const verts: number[] = [],
    tints: number[] = [],
    tri: number[] = []
  const point = (x: number, y: number, z: number, load: number, occlusion: number) => {
    tints.push(load, occlusion, 0)
    return verts.push(x, y, z) / 3 - 1
  }
  const width = 0.146 + r() * 0.062,
    lean = (r() - 0.5) * 0.104
  const lift = 0.092 + r() * 0.115,
    tiers = mobile ? 8 + (seed % 2) : 11 + (seed % 4)
  const cap = 0.76 + 0.24 * r(),
    density = 0.78 + 0.22 * r()
  for (let i = 0; i < 7; i++) {
    const a = (i * Math.PI) / 3
    const v = point(0.016 * Math.cos(a), -0.08, 0.016 * Math.sin(a), 0, 0.48)
    point(lean, 0.989, 0, 0.06, 0.5)
    if (i) tri.push(v - 2, v - 1, v)
  }
  for (let j = 0; j < tiers; j++) {
    const u = j / tiers
    const y = lift + (1 - lift) * u
    const scale = (1 - u) ** 0.764
    const base = width * scale * (0.83 + 0.24 * r()) * (j === 0 ? 0.86 : 1)
    const count = (j === tiers - 1 ? 5 : mobile ? 6 : 7) + Math.floor(r() * 3)
    const start = r() * Math.PI * 2
    for (let k = 0; k < count; k++) {
      const a = start + ((k + r() * 0.4) * Math.PI * 2) / count
      const dx = Math.cos(a),
        dz = Math.sin(a)
      const spread = base * (0.67 + 0.53 * r())
      const drop = (0.04 + r() * 0.049) * (0.4 + 0.6 * scale)
      const h = y + (r() - 0.5) * 0.056 * scale
      const thick = (0.013 + 0.026 * scale) * (0.66 + 0.54 * r())
      const occl = (0.77 + u * 0.17) * density * (0.85 + 0.23 * r())
      const snow = cap * (0.81 + 0.23 * r())
      const v = (f: number, w: number, z: number, load: number, tone: number) => {
        const Y = h + z - f * drop
        return point(
          lean * Y + spread * (dx * f - dz * w),
          Y,
          spread * (dz * f + dx * w),
          load,
          occl * tone,
        )
      }
      const tip = j === tiers - 1 ? 1.015 - h : 0.024 + 0.035 * r()
      const root = v(0, 0, tip, snow * 0.64, 0.84)
      const middle = v(0.54, 0, thick * 0.98, snow, 1.23)
      if (mobile) {
        // Keep a lit ridge and dark underside on every bough, without
        // the small lobes and individual needle sprays of the full mesh.
        const left = v(0.45, 0.36, thick * 0.28, snow * 0.8, 0.89)
        const right = v(0.45, -0.36, thick * 0.28, snow * 0.8, 0.89)
        const end = v(1.04, 0, -thick * 0.4, snow * 0.68, 1.08)
        const underside = v(0.35, 0, -thick * 1.42, 0.02, 0.64)
        tri.push(root, left, middle, root, middle, right, middle, left, end, middle, end, right)
        tri.push(underside, end, left, underside, right, end)
        continue
      }
      const lobe = v(0.914, 0, thick * 0.41, snow * 0.98, 1.15)
      const L = v(0.38, 0.343, thick * 0.32, snow * 0.77, 0.89)
      const R = v(0.38, -0.34, thick * 0.32, snow * 0.77, 0.89)
      const a1 = v(0.76, 0.244, -0.16 * thick, snow * 0.94, 1.16)
      const a2 = v(0.78, -0.244, -0.16 * thick, snow * 0.92, 1.17)
      const T = v(1, 0, -thick * 0.28, snow * 0.66, 1.13)
      tri.push(
        root,
        L,
        middle,
        root,
        middle,
        R,
        middle,
        L,
        a1,
        middle,
        a1,
        lobe,
        middle,
        lobe,
        a2,
        middle,
        a2,
        R,
        lobe,
        a1,
        T,
        lobe,
        T,
        a2,
      )
      // Leave an occasional needle spray just beyond the snow cap.
      const spurL = v(0.845, 0.325, -thick * (1.11 + r() * 0.49), 0.03, 0.79)
      const spurR = v(0.905, -0.348, -thick * (1.09 + r() * 0.67), 0.03, 0.78)
      const end = v(1.064, 0.013, -thick * (0.9 + r() * 0.52), 0.025, 0.81)
      const core = v(0.275, 0, -thick * 1.36, 0.015, 0.63)
      const split = v(0.861, 0.008, -thick * 0.69, 0.015, 0.81)
      tri.push(
        L,
        spurL,
        a1,
        a2,
        spurR,
        R,
        a1,
        spurL,
        split,
        split,
        spurR,
        a2,
        a1,
        split,
        T,
        T,
        split,
        a2,
        split,
        end,
        T,
        core,
        spurL,
        L,
        core,
        R,
        spurR,
        core,
        split,
        spurL,
        core,
        spurR,
        split,
      )
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  g.setAttribute('tint', new T.Float32BufferAttribute(tints, 3))
  g.setIndex(tri)
  g.computeVertexNormals()
  return g
}

// Permanent silhouettes for trail-edge firs, woodland and the unplayable
// ridges. R and G encode snow load and occlusion.
function fir(seed: number, grove: number) {
  if (grove === 2) return alpineFir(seed)
  const r = random(seed + 550)
  const width = 0.141 + r() * 0.057,
    lean = (r() - 0.5) * 0.087
  const snow = 0.78 + r() * 0.19,
    scale = 0.82 + r() * 0.17
  const tiers = mobile ? (grove ? 5 : 3) : grove ? 7 + (seed % 2) : 6
  const k = mobile ? (grove ? 6 : 4) : grove ? 12 : 5
  const lift = 0.064 + r() * 0.093
  // The other two woodland models are seen in their thousands. Index
  // each tier around a common spine, including the underside of the skirt.
  const pts: number[] = [],
    rgb: number[] = [],
    indices: number[] = []
  const vertex = (x: number, y: number, z: number, c: number, v: number) => {
    rgb.push(c, v, 0)
    return pts.push(x + lean * y, y, z) / 3 - 1
  }
  if (grove) {
    const tip = vertex(0, 0.923, 0, 0, 0.64)
    for (let i = 0; i < 4; i++) {
      const k = vertex(0.021 * Math.cos(i * 2.094), -0.08, 0.021 * Math.sin(i * 2.094), 0, 0.53)
      if (i) indices.push(k - 1, tip, k)
    }
  }
  for (let j = 0; j < tiers; j++) {
    const h = j / tiers,
      base = lift + h * (0.965 - lift)
    const spread = (1 - h) ** 0.71 * width * (0.82 + r() * 0.29) * (j ? 1 : 0.86)
    const phi = r() * 6.28,
      tint = scale * (0.8 + 0.22 * h)
    const peak = vertex(0, j === tiers - 1 ? 1.015 : base + 0.014 + 1 / tiers, 0, snow, 0.92 * tint)
    const lower = vertex(0, !grove && !j ? -0.055 : base - 0.093, 0, 0.01, 0.45 * tint)
    const ring: number[] = [],
      fringe: number[] = []
    for (let i = 0; i < k; i++) {
      const a = phi + ((i + r() * 0.21) * 6.283) / k
      const fork = grove && i % 2
      const rad = spread * (fork ? 0.46 + r() * 0.21 : 0.75 + r() * 0.48)
      const y = base + (fork ? 0.036 : -0.02) + (r() - 0.5) * 0.07
      const x = Math.cos(a) * rad,
        z = Math.sin(a) * rad
      ring.push(
        vertex(
          x,
          y,
          z,
          snow * ((grove && !fork ? 0.509 : 0.782) + 0.244 * r()),
          tint * (0.87 + r() * 0.22),
        ),
      )
      fringe.push(vertex(x, y, z, grove && !fork ? 0.27 : 0.105, 0.738 * tint))
    }
    for (let i = 0; i < k; i++) {
      const next = (i + 1) % k
      indices.push(peak, ring[next], ring[i], lower, fringe[i], fringe[next])
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  g.setAttribute('tint', new T.Float32BufferAttribute(rgb, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

// Pick the model once, entirely from the planting site. Crossing a cell
// boundary, changing the camera or leaving and returning cannot change it.
function species(m: Mountain, p: Prop) {
  const offset = p.x - m.line(p.s)
  const margin = Math.min(Math.abs(offset) - m.width(p.s), Math.abs(offset - m.branch(p.s)) - 11.2)
  const edge = p.s > -45 && p.s < 3450 && margin < 17 + Math.sin(p.spin * 13) * 4
  const grove = edge ? 2 : Math.abs(p.x) < 164 && p.s > -65 && p.s < 3460 ? 1 : 0
  return grove * 3 + (Math.floor(p.spin * 33) % (grove === 2 ? 6 : 3))
}

type Patch = { box: T.Box3; matrices: Float32Array; visible: number }

// Each pass has its own compact instance list. Trees behind the player can
// still cast onto the piste. Turning the camera cannot change that list.
class Stand {
  readonly meshes: T.InstancedMesh[] = []
  private patches: Patch[] = []
  private nearby: Patch[] = []
  private band = Infinity
  constructor(trees: Prop[], geometry: T.BufferGeometry, material: T.Material) {
    const cells = new Map<string, Prop[]>()
    for (const p of trees) {
      const id = Math.floor(p.x / 20) + ':' + Math.floor(p.s / 20)
      if (!cells.has(id)) cells.set(id, [])
      cells.get(id)!.push(p)
    }
    geometry.computeBoundingBox()
    const mat = new T.Matrix4(),
      scale = new T.Vector3(),
      bounds = new T.Box3()
    for (const cell of cells.values()) {
      const box = new T.Box3(),
        matrices = new Float32Array(16 * cell.length)
      for (const [i, p] of cell.entries()) {
        const girth = p.size * (p.size < 5 ? 1.27 : 0.97 + 0.237 * Math.sin(p.spin * 5))
        mat
          .makeRotationY(p.spin)
          .scale(scale.set(girth, p.size, girth))
          .setPosition(p.x, p.y, -p.s)
        mat.toArray(matrices, 16 * i)
        box.union(bounds.copy(geometry.boundingBox!).applyMatrix4(mat))
      }
      this.patches.push({ box, matrices, visible: 0 })
    }
    for (const layer of [0, 1]) {
      const mesh = new T.InstancedMesh(geometry, material, trees.length)
      mesh.layers.set(layer)
      mesh.count = 0
      mesh.frustumCulled = false
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      this.meshes.push(mesh)
    }
  }
  select(eye: T.Frustum, sun: T.Frustum, position: T.Vector3, changed: number) {
    // Refresh the broad selection once per 80 m. Far-away patches never
    // enter the per-frame visibility checks or the GPU instance lists.
    const band = Math.floor(position.z / 80)
    let dirty = 0
    if (band !== this.band) {
      this.band = band
      this.nearby = this.patches.filter(
        ({ box }) => box.max.z >= band * 80 - 740 && box.min.z <= band * 80 + 820,
      )
      dirty = changed = 3
    }
    for (const patch of this.nearby) {
      const b = patch.box
      let mask = patch.visible & ~changed
      if (changed & 1 && eye.intersectsBox(b) && b.distanceToPoint(position) < 740) mask |= 1
      if (changed & 2 && sun.intersectsBox(b)) mask |= 2
      dirty |= mask ^ patch.visible
      patch.visible = mask
    }
    for (let i = 0; i < 2; i++) {
      const bit = 1 << i
      if (!(dirty & bit)) continue
      const mesh = this.meshes[i]
      const attr = mesh.instanceMatrix
      let length = 0
      for (const patch of this.nearby) {
        if (!(patch.visible & bit)) continue
        attr.array.set(patch.matrices, length)
        length += patch.matrices.length
      }
      mesh.count = length / 16
      if (length) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, length)
        attr.needsUpdate = true
      }
    }
  }
}

export class Forest extends T.Group {
  private stands: Stand[] = []
  // Both frusta also cull the moving cabins and the village crowd.
  readonly passes = [new T.Frustum(), new T.Frustum()] as const
  private clip = new T.Matrix4()
  private previousView = new T.Matrix4()
  private previousLight = new T.Matrix4()
  private cold = true
  constructor(m: Mountain, material: T.Material) {
    super()
    const groups = Array.from({ length: 12 }, (): Prop[] => [])
    for (const p of m.props) if (p.type === 'fir') groups[species(m, p)].push(p)
    for (const [i, trees] of groups.entries()) {
      if (!trees.length) continue
      const stand = new Stand(
        trees,
        fir((i >= 6 ? i - 6 : i % 3) * 145, Math.min(2, Math.floor(i / 3))),
        material,
      )
      this.stands.push(stand)
      this.add(...stand.meshes)
    }
  }
  move(camera: T.PerspectiveCamera, lightSpace: T.Matrix4) {
    const [eye, sun] = this.passes
    // The sun can stay on the same snapped texel for many frames, and
    // standing still in the square leaves the camera stationary too.
    this.clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    const changed =
      (this.cold || !this.previousView.equals(this.clip) ? 1 : 0) |
      (this.cold || !this.previousLight.equals(lightSpace) ? 2 : 0)
    if (!changed) return
    this.cold = false
    if (changed & 1) eye.setFromProjectionMatrix(this.previousView.copy(this.clip))
    if (changed & 2) sun.setFromProjectionMatrix(this.previousLight.copy(lightSpace))
    for (const stand of this.stands) stand.select(eye, sun, camera.position, changed)
  }
  dispose() {
    for (const stand of this.stands) {
      stand.meshes[0].geometry.dispose()
      for (const mesh of stand.meshes) mesh.dispose()
    }
  }
}
