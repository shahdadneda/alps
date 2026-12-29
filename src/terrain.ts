import * as T from 'three'
import { Mountain, type Prop } from './mountain'

export const stepSize = 1.25
const rows = 64
const span = rows * stepSize
const columns: number[] = []
for (let i = 0; i <= 144; i++) columns.push(i * stepSize)
for (let x = 182; x < 1650; x += 2 + (x - 180) * 0.062) columns.push(x)
columns.unshift(
  ...columns
    .slice(1)
    .reverse()
    .map((x) => -x),
)
const width = columns.length

// Generate the topology only once for each resolution. The two shared
// boundary rows always keep every column. A triangle fan stitches each
// coarse cell to the finer samples, whatever detail its neighbour uses.
function layout(step: number) {
  const indices: number[] = [],
    offsets: number[] = [],
    samples: number[] = []
  const col: number[] = []
  // Columns outside the playable area already grow exponentially wider.
  // Decimating them again creates long spikes visible when looking sideways.
  for (let i = 0; i < width - 1; i++) if (i % step === 0 || Math.abs(columns[i]) > 294) col.push(i)
  const centerColumn =
    col.findIndex((i) => i >= Math.floor(width / 2)) -
    (col.find((i) => i >= Math.floor(width / 2))! - Math.floor(width / 2)) / step
  col.push(width - 1)
  for (let r = 0; r <= rows; r += step) {
    const start = samples.length
    offsets.push(start)
    if (r === 0 || r === rows) {
      for (let i = 0; i < width; i++) samples.push(i)
    } else samples.push(...col)
    if (r === 0) continue
    const prev = offsets[offsets.length - 2]
    for (let k = 1; k < col.length; k++) {
      const l = col[k - 1],
        h = col[k]
      const a = prev + (r === step ? l : k - 1),
        b = prev + (r === step ? h : k)
      const c = start + (r === rows ? l : k - 1),
        d = start + (r === rows ? h : k)
      for (let i = a; i < b; i++) indices.push(i, i + 1, c)
      for (let i = c; i < d; i++) indices.push(i, b, i + 1)
    }
  }
  offsets.push(samples.length)
  // Index across the mountain, independent of camera orientation. Every
  // triangle belongs to exactly one band, including boundary stitch fans.
  // This lets a narrow view submit part of a strip with one draw call.
  const groups = Array.from({ length: Math.ceil(width / 16) }, () => [] as number[])
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2]
    groups[Math.min(samples[a], samples[b], samples[c]) >> 4].push(a, b, c)
  }
  const ordered = new Uint16Array(indices.length)
  let cursor = 0
  const bands = groups
    .filter((group) => group.length)
    .map((group) => {
      let lo = width,
        hi = 0
      for (const index of group) {
        lo = Math.min(lo, samples[index])
        hi = Math.max(hi, samples[index])
      }
      const start = cursor
      ordered.set(group, start)
      cursor += group.length
      return { left: columns[lo], right: columns[hi], start, end: cursor }
    })
  return { step, centerColumn, indices: new Uint16Array(indices), ordered, bands, offsets, samples }
}
const layouts = [1, 2, 4, 8].map(layout)

// Accumulate the same area-weighted face normals as BufferGeometry, in
// batches. A high-detail strip has more than fifty thousand faces.
function* normalsFor(pos: Float32Array, indices: Uint16Array) {
  const out = new Float32Array(pos.length)
  for (let j = 0; j < indices.length; j += 3) {
    const a = indices[j] * 3,
      b = indices[j + 1] * 3,
      c = indices[j + 2] * 3
    const ux = pos[c] - pos[b],
      uy = pos[c + 1] - pos[b + 1],
      uz = pos[c + 2] - pos[b + 2]
    const vx = pos[a] - pos[b],
      vy = pos[a + 1] - pos[b + 1],
      vz = pos[a + 2] - pos[b + 2]
    const x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx
    for (let k = j; k < j + 3; k++) {
      const i = indices[k] * 3
      out[i] += x
      out[i + 1] += y
      out[i + 2] += z
    }
    if ((j & 4095) === 0) yield
  }
  for (let i = 0; i < out.length; i += 3) {
    const x = out[i],
      y = out[i + 1],
      z = out[i + 2]
    const inv = 1 / (Math.sqrt(x * x + y * y + z * z) || 1)
    out[i] = x * inv
    out[i + 1] = y * inv
    out[i + 2] = z * inv
    if ((i & 4095) === 0) yield
  }
  return new T.BufferAttribute(out, 3)
}

/** Rolling window of strips. Only the band immediately around the skis
 * needs a full 1.25 m lattice. Memory doesn't grow with the run length. */
export class Terrain extends T.Group {
  private active = new Map<number, { mesh: T.Mesh; level: number }>()
  private nearby = new Map<number, Prop[]>()
  private m: Mountain
  private material: T.Material
  private focus = -1e4
  private reverse = false
  private corner = new T.Vector3()
  private clip = new T.Matrix4()
  private view = new T.Frustum()
  private bounds = new T.Box3()
  // Keep the small set of views used for lift cuts. Each key encodes a strip
  // and one level of detail. The rest of the cache only spans the next 48 m.
  private fixed = new Set<number>()
  private ahead = new Set<number>()
  private standby = new Map<number, T.Mesh>()
  private jobs = new Map<number, Generator<void, T.Mesh>>()
  private forecastAt = -1e6
  private todo: number[] = []
  constructor(m: Mountain, material: T.Material, views: readonly number[] = [], initialS = 0) {
    super()
    this.m = m
    this.material = material
    for (const p of m.props) {
      if (p.type === 'pole' || Math.abs(p.x) > 181) continue
      for (let j = Math.floor((p.s - 13) / span); j <= Math.floor((p.s + 13) / span); j++) {
        if (!this.nearby.has(j)) this.nearby.set(j, [])
        this.nearby.get(j)!.push(p)
      }
    }
    for (const s of views) for (const key of this.layoutAt(s, true)) this.fixed.add(key)
    this.move(initialS, views.length > 0)
  }
  private *build(strip: number, level: number): Generator<void, T.Mesh> {
    const start = strip * span
    const { indices, ordered, samples, offsets, step, centerColumn } = layouts[level]
    let bottom = Infinity,
      top = -Infinity
    const pos = new Float32Array(samples.length * 3)
    const tint = new Float32Array(pos.length)
    const m = this.m
    for (let row = 0; row < offsets.length - 1; row++) {
      const s = start + row * stepSize * step
      const centre = m.line(s),
        branch = m.branch(s),
        trail = m.width(s) * 0.88
      for (let v = offsets[row]; v < offsets[row + 1]; v++) {
        const x = columns[samples[v]]
        pos[v * 3] = x
        const y = m.height(x, s)
        pos[v * 3 + 1] = y
        if (y < bottom) bottom = y
        if (y > top) top = y
        pos[v * 3 + 2] = -s
        // Signed distance to the groomed edges and transverse coordinate
        // along each turn. Preserve red for contact shadows.
        const lateral = x - centre
        tint[v * 3 + 1] = Math.min(Math.abs(lateral) - trail, Math.abs(lateral - branch) - 11.2)
        tint[v * 3 + 2] = lateral
      }
      if ((row & 1) === 1) yield
    }
    const spacing = step * stepSize
    for (const p of this.nearby.get(strip) ?? []) {
      const r = p.type === 'fir' ? p.size * 0.41 : p.radius * 1.8
      const lo = Math.max(0, Math.floor((p.s - r - start) / spacing))
      const hi = Math.min(rows / step, Math.ceil((p.s + r - start) / spacing))
      for (let j = lo; j <= hi; j++) {
        const stride = j === 0 || j === rows / step ? 1 : step
        const center =
          offsets[j] + (stride === 1 ? Math.floor(width / 2) : centerColumn) + p.x / (stepSize * stride)
        const reach = Math.ceil(r / (stride * stepSize)) + 1
        const a = Math.max(offsets[j], Math.floor(center - reach))
        const b = Math.min(offsets[j + 1], Math.ceil(center + reach))
        for (let i = a; i < b; i++) {
          const k = i * 3
          const t = 1 - ((pos[k] - p.x) ** 2 + (pos[k + 2] + p.s) ** 2) / (r * r)
          if (t > 0) tint[k] = Math.max(tint[k], t * t)
        }
      }
    }
    yield
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(pos, 3))
    g.setAttribute('tint', new T.BufferAttribute(tint, 3))
    g.setIndex(new T.BufferAttribute(ordered, 1))
    g.boundingBox = new T.Box3(
      new T.Vector3(columns[0], bottom - 0.02, -start - span),
      new T.Vector3(columns[width - 1], top + 0.02, -start),
    )
    const normal = yield* normalsFor(pos, indices)
    g.setAttribute('normal', normal)
    const n = new T.Vector3()
    for (const row of [0, rows / step]) {
      const s = start + row * spacing
      for (let i = 0; i < width; i++) {
        const x = columns[i],
          d = stepSize
        n.set(
          m.height(x - d, s) - m.height(x + d, s),
          d * 2,
          m.height(x, s + d) - m.height(x, s - d),
        ).normalize()
        normal.setXYZ(offsets[row] + i, n.x, n.y, n.z)
        if ((i & 127) === 127) yield
      }
    }
    // These thin strips extend for kilometres across the hill. The default
    // bounding sphere would submit the slopes behind us in almost every view.
    const mesh = new T.Mesh(g, this.material)
    mesh.frustumCulled = false
    return mesh
  }
  private *layoutAt(s: number, reverse: boolean) {
    // Leave a light uphill backdrop ready for a full-speed look back. Only
    // the near apron needs fine samples once a strip has passed the skier.
    reverse ||= this.fixed.size > 0
    const low = Math.floor(s / span) - (reverse ? 10 : 2),
      high = Math.floor((s + 1500) / span)
    for (let i = low; i <= high; i++) {
      const d = i * span - s
      const behind = -d - span
      const level =
        reverse && behind > 0
          ? behind < 42
            ? 0
            : behind < 120
              ? 1
              : behind < 270
                ? 2
                : 3
          : d < -80
            ? 2
            : d < 104
              ? 0
              : d < 283
                ? 1
                : d < 579
                  ? 2
                  : 3
      yield 4 * i + level
    }
  }
  private pending(key: number) {
    let job = this.jobs.get(key)
    if (!job) {
      job = this.build(Math.floor(key / 4), key & 3)
      this.jobs.set(key, job)
    }
    return job
  }
  private acquire(key: number) {
    const ready = this.standby.get(key)
    if (ready) {
      this.standby.delete(key)
      return ready
    }
    // A hard reset or a large seek can precede the background pass. Finish
    // the same generator now so the view never opens onto a missing slope.
    const job = this.pending(key)
    this.jobs.delete(key)
    for (;;) {
      const next = job.next()
      if (next.done) return next.value
    }
  }
  private forecast(s: number) {
    this.forecastAt = s
    this.ahead = new Set(this.layoutAt(s + 48, false))
    const wanted = new Set([...this.ahead, ...this.fixed])
    for (const key of this.jobs.keys()) if (!wanted.has(key)) this.jobs.delete(key)
    for (const [key, mesh] of this.standby)
      if (!wanted.has(key)) {
        mesh.geometry.dispose()
        this.standby.delete(key)
      }
    this.todo = Array.from(wanted).filter(
      (key) => !this.standby.has(key) && this.active.get(Math.floor(key / 4))?.level !== (key & 3),
    )
  }
  private prepare() {
    if (!this.todo.length) return
    const until = performance.now() + 0.7
    do {
      const key = this.todo[0]
      if (this.standby.has(key) || this.active.get(Math.floor(key / 4))?.level === (key & 3)) {
        this.todo.shift()
        continue
      }
      const next = this.pending(key).next()
      if (next.done) {
        this.standby.set(key, next.value)
        this.jobs.delete(key)
        this.todo.shift()
      }
    } while (this.todo.length && performance.now() < until)
  }
  // Project the eight corners of the camera volume onto the strip axis.
  // This never depends on movement direction and also works in the gondola.
  cull(camera: T.PerspectiveCamera) {
    let lo = Infinity,
      hi = -Infinity
    for (let i = 0; i < 8; i++) {
      const s = -this.corner.set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1).unproject(camera).z
      lo = Math.min(lo, s)
      hi = Math.max(hi, s)
    }
    this.view.setFromProjectionMatrix(
      this.clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    )
    for (const [i, entry] of this.active) {
      const { mesh, level } = entry
      mesh.visible = (i + 1) * span >= lo - 0.1 && i * span <= hi + 0.1
      if (!mesh.visible) continue
      const g = mesh.geometry,
        bands = layouts[level].bands
      this.bounds.copy(g.boundingBox!)
      let first = -1,
        last = 0
      for (const band of bands) {
        this.bounds.min.x = band.left - 0.02
        this.bounds.max.x = band.right + 0.02
        if (!this.view.intersectsBox(this.bounds)) continue
        if (first < 0) first = band.start
        last = band.end
      }
      if (first < 0) mesh.visible = false
      else g.setDrawRange(first, last - first)
    }
  }
  move(s: number, reverse = false) {
    if (Math.abs(this.focus - s) >= 1.5 || reverse !== this.reverse) {
      this.reverse = reverse
      this.focus = s
      const view = new Set(this.layoutAt(s, reverse))
      for (const [index, old] of this.active) {
        const key = index * 4 + old.level
        if (view.has(key)) continue
        this.remove(old.mesh)
        if (this.fixed.has(key)) this.standby.set(key, old.mesh)
        else old.mesh.geometry.dispose()
        this.active.delete(index)
      }
      for (const key of view) {
        const index = Math.floor(key / 4)
        if (this.active.has(index)) continue
        const mesh = this.acquire(key)
        this.active.set(index, { mesh, level: key & 3 })
        this.add(mesh)
      }
      if (this.fixed.size && Math.abs(this.forecastAt - s) > 7) this.forecast(s)
    }
    this.prepare()
  }
}
