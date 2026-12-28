import * as T from 'three'
import { Shape } from './shape'
import { snow } from './lodge'
import type { Light } from './light'
import { dock } from './whistler'
import { monument } from './stroll'

const radius = 1.16,
  half = 0.109,
  spacing = 1.327
const top = 3.46,
  lower = 2.176
const tau = 2 * Math.PI

// Round an irregular cross section of snow along an upward-facing arc.
// Inner shelves collect a smaller pillow than the three exposed crowns.
function pillow(g: T.Group, l: Light, center: number, y: number, inside: boolean, index: number) {
  const pts: number[] = [],
    tri: number[] = []
  const count = 56,
    sides = 12
  for (let i = 0; i <= count; i++) {
    const u = i / count
    const theta = (inside ? Math.PI : 0) + 0.258 + u * (Math.PI - 0.516)
    const cx = Math.cos(theta),
      cy = Math.sin(theta)
    const R = radius + (inside ? -1 : 1) * (half - 0.012)
    const x = center + cx * R
    const v = y + cy * R
    const end = Math.sin(Math.PI * u) ** 0.62
    const wave = 1 + 0.137 * Math.sin(theta * 6.74 + index) + 0.053 * Math.cos(theta * 14.79 - index)
    const height = (inside ? 0.187 : 0.322) * end * wave
    for (let j = 0; j < sides; j++) {
      const a = (tau * j) / sides
      const z =
        (0.197 + 0.038 * end + 0.008 * Math.sin(x * 13.7 + index)) *
        (0.19 + 0.81 * end ** 0.41) *
        Math.cos(a)
      const rise = height * (0.289 + 0.708 * Math.sin(a))
      pts.push(x + (inside ? 0 : 0.059 * cx * end), v + rise, z)
      if (i > 0) {
        const k = (i - 1) * sides + j,
          b = (i - 1) * sides + ((j + 1) % sides)
        tri.push(k, b, k + sides, k + sides, b, b + sides)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setIndex(tri)
  geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  geo.computeVertexNormals()
  const tint = new Float32Array(pts.length)
  for (let k = 0; k < tint.length; k += 3) {
    const n = geo.getAttribute('normal')
    if (inside) n.setXYZ(k / 3, -n.getX(k / 3), -n.getY(k / 3), -n.getZ(k / 3))
    tint.set([0.969, 0.996, 1], k)
  }
  if (inside) {
    for (let j = 0; j < tri.length; j += 3) [tri[j], tri[j + 1]] = [tri[j + 1], tri[j]]
    geo.setIndex(tri)
  }
  geo.setAttribute('tint', new T.BufferAttribute(tint, 3))
  const sh = new T.Mesh(geo, l.prop)
  sh.layers.enable(1)
  g.add(sh)
}

// Modelled after the user's winter reference. A flat enamel face with a
// narrow bevel, thick returns, three white standards and banked snow.
export function rings(l: Light) {
  const g = new T.Group()
  g.position.set(monument.x, 0, dock - monument.s)
  const base = new Shape()
  for (const x of [-2.55, 0, 2.55]) {
    base.box([x, 1.13, 0.025], [0.128, 2.312, 0.154], 0xf9faff)
    base.ball([x, 0.06, 0], [0.62, 0.283, 0.631], snow, 16, 7)
    for (const k of [-1, 1]) {
      base.box([x, 0.084, k * 0.57], [0.34, 0.122, 0.194], 0x374958)
      base.box([x, 0.145, k * 0.57], [0.28, 0.028, 0.119], [2.84, 1.54, 0.66])
    }
  }
  for (let i = 0; i < 14; i++)
    base.ball(
      [(i - 6.5) * 0.525, 0.004, 0.17 * Math.cos(i * 4.2)],
      [0.91, 0.147 + 0.06 * Math.sin(i * 4.77), 0.576],
      snow,
      14,
      6,
    )
  g.add(base.mesh(l.prop))
  const profile = new T.Shape(),
    cut = new T.Path()
  profile.absarc(0, 0, radius + half, 0, tau, false)
  cut.absarc(0, 0, radius - half, 0, tau, true)
  profile.holes.push(cut)
  const hoop = new T.ExtrudeGeometry(profile, {
    depth: 0.326,
    curveSegments: 68,
    bevelThickness: 0.01,
    bevelSize: 0.009,
    bevelSegments: 2,
  })
  hoop.translate(0, 0, -0.163)
  const tint = new Float32Array(hoop.getAttribute('position').count * 3)
  for (let j = 0; j < tint.length; j += 3) tint.set([0.044, 0.536, 0.426], j)
  hoop.setAttribute('tint', new T.BufferAttribute(tint, 3))
  for (let i = -2; i <= 2; i++) {
    const high = i % 2 === 0,
      x = i * spacing,
      y = high ? top : lower
    const mesh = new T.Mesh(hoop, l.metal)
    mesh.position.set(x, y, high ? -0.012 : 0.012)
    mesh.layers.enable(1)
    g.add(mesh)
    if (high) pillow(g, l, x, y, false, i)
    pillow(g, l, x, y, true, i)
  }
  return g
}
