import * as T from 'three'
import { mobile } from './display'

export type Point = [number, number, number]
// Small static light sources carried along with the batched architecture.
export type Bulb = [number, number, number, number]
export type Tint = number | Point
export const color = (c: Tint): Point =>
  typeof c === 'number' ? [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255] : c
export const shade = (c: Tint, s: number): Point => {
  const a = color(c)
  return [a[0] * s, a[1] * s, a[2] * s]
}
export const vec = (p: Point) => new T.Vector3(...p)
const tau = Math.PI * 2
const up = new T.Vector3(0, 1, 0)

/** Batch small, hand-modelled solids into one draw per moving part.
 * Rings run counterclockwise when viewed from below. */
export class Shape {
  constructor(private rounded = false) {}
  private bulbs: Bulb[] = []
  vertices: number[] = []
  colors: number[] = []
  normals: number[] = []
  tri(a: Point, b: Point, c: Point, paint: Tint) {
    const n = vec(b)
      .sub(vec(a))
      .cross(vec(c).sub(vec(a)))
      .normalize()
    const rgb = color(paint)
    this.vertices.push(...a, ...b, ...c)
    this.colors.push(...rgb, ...rgb, ...rgb)
    for (let i = 0; i < 3; i++) this.normals.push(n.x, n.y, n.z)
    return this
  }
  quad(a: Point, b: Point, c: Point, d: Point, paint: Tint) {
    return this.tri(a, b, c, paint).tri(a, c, d, paint)
  }
  // Share normals around turned shapes, keeping the ends and all boards
  // sharp. This is computed once on the CPU, with no extra triangles.
  private ringNormals(ring: Point[], top: Point[], bottom: Point[]) {
    const n = ring.length
    return ring.map((_, i) =>
      vec(top[i])
        .sub(vec(bottom[i]))
        .cross(vec(ring[(i + 1) % n]).sub(vec(ring[(i + n - 1) % n])))
        .normalize()
        .toArray(),
    )
  }
  band(bottom: Point[], top: Point[], paint: Tint, low?: Point[], high?: Point[], opening = -1) {
    for (let i = 0; i < bottom.length; i++) {
      if (i === opening) continue
      const j = (i + 1) % bottom.length
      this.quad(bottom[i], top[i], top[j], bottom[j], paint)
      if (low && high) {
        let index = this.normals.length - 18
        for (const p of [low[i], high[i], high[j], low[i], high[j], low[j]]) {
          this.normals[index++] = p[0]
          this.normals[index++] = p[1]
          this.normals[index++] = p[2]
        }
      }
    }
    return this
  }
  cap(ring: Point[], top: boolean, paint: Tint) {
    for (let i = 2; i < ring.length; i++)
      this.tri(ring[0], ring[top ? i : i - 1], ring[top ? i - 1 : i], paint)
    return this
  }
  // y, x radius, z radius, optional offset in x and z
  profile(center: Point, sections: [number, number, number, number?, number?][], paint: Tint, sides = 10) {
    const rings: Point[][] = []
    for (const [y, rx, rz, x = 0, z = 0] of sections) {
      const next: Point[] = []
      for (let i = 0; i < sides; i++) {
        const a = (tau * (i + 0.5)) / sides
        next.push([center[0] + x + Math.cos(a) * rx, center[1] + y, center[2] + z + Math.sin(a) * rz])
      }
      rings.push(next)
    }
    this.cap(rings[0], false, paint)
    const normals = this.rounded
      ? rings.map((r, i) => this.ringNormals(r, rings[i + 1] ?? r, rings[i - 1] ?? r))
      : undefined
    for (let i = 1; i < rings.length; i++)
      this.band(rings[i - 1], rings[i], paint, normals?.[i - 1], normals?.[i])
    this.cap(rings[rings.length - 1], true, paint)
    return this
  }
  ball(p: Point, r: Point, paint: Tint, n = 10, k = 6) {
    if (Array.isArray(paint) && paint[0] > 1.8) this.bulbs.push([...p, r[0] > 0.15 ? 2 : 1])
    // Small rounded details repeat across the village and the ski crowds.
    // Keep their smooth normals, centres and the associated lights.
    if (mobile && Math.max(...r) < 0.32) {
      n = Math.min(n, 8)
      k = Math.min(k, 4)
    }
    const rings: [number, number, number][] = []
    for (let j = 0; j <= k; j++) {
      const t = (j / k - 0.5) * Math.PI,
        a = Math.max(0.035, Math.cos(t))
      rings.push([Math.sin(t) * r[1], r[0] * a, r[2] * a])
    }
    return this.profile(p, rings, paint, n)
  }
  tube(a: Point, b: Point, r: number, R: number, paint: Tint, sides = 8) {
    if (mobile && Math.max(r, R) < 0.125) sides = Math.min(sides, 5)
    const d = vec(b).sub(vec(a)).normalize()
    const ref = Math.abs(d.y) > 0.95 ? new T.Vector3(0, 0, 1) : up
    const x = ref.clone().cross(d).normalize(),
      z = x.clone().cross(d)
    const lo: Point[] = [],
      hi: Point[] = []
    for (let i = 0; i < sides; i++) {
      const t = (i * tau) / sides
      const v = x.clone().multiplyScalar(Math.cos(t)).addScaledVector(z, Math.sin(t))
      lo.push(vec(a).addScaledVector(v, r).toArray())
      hi.push(vec(b).addScaledVector(v, R).toArray())
    }
    const normals = this.rounded ? this.ringNormals(lo, hi, lo) : undefined
    return this.band(lo, hi, paint, normals, normals).cap(lo, false, paint).cap(hi, true, paint)
  }
  box(p: Point, d: Point, paint: Tint, rx = 0, ry = 0, rz = 0) {
    if (Array.isArray(paint) && paint[0] > 1.8) this.bulbs.push([...p, 3])
    const rot = new T.Euler(rx, ry, rz, 'YXZ')
    const ring = (sign: number) =>
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([x, z]) =>
        new T.Vector3(x * d[0] * 0.5, sign * d[1] * 0.5, z * d[2] * 0.5)
          .applyEuler(rot)
          .add(vec(p))
          .toArray(),
      )
    const a = ring(-1),
      b = ring(1)
    return this.band(a, b, paint).cap(a, false, paint).cap(b, true, paint)
  }
  geo() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.vertices, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3))
    g.setAttribute('tint', new T.Float32BufferAttribute(this.colors, 3))
    if (this.bulbs.length) g.userData.bulbs = this.bulbs
    return g
  }
  mesh(material: T.Material, shadow = true) {
    const m = new T.Mesh(this.geo(), material)
    if (shadow) m.layers.enable(1)
    return m
  }
}
