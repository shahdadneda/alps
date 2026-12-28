import * as T from 'three'
import { Shape, type Point, type Tint } from './shape'
import type { Light } from './light'
import { sign } from './signs'

const paint = 0xd42d20,
  lip = 0xf54826,
  lower = 0x96211c,
  cream = 0xfff3d7
const rubber = 0x111e28,
  steel = 0x293942,
  silver = 0x87939b
// Negative red selects the panorama reflection for glazing.
const pane: Point = [-1, 0.27, 0.44]

// Loft a series of rounded rectangles. The upright sections stay flat at
// the doors so the sliding leaves and the basket fit the cabin side.
function ring(y: number, scale: number, n: number) {
  const points: Point[] = []
  for (let k = 0; k < 4; k++)
    for (let j = 0; j <= n; j++) {
      const a = (k + j / n) * Math.PI * 0.5
      points.push([
        (Math.cos(a) * 0.5 + (k === 0 || k === 3 ? 0.86 : -0.86)) * scale,
        y,
        (Math.sin(a) * 0.5 + (k < 2 ? 0.73 : -0.73)) * scale,
      ])
    }
  return points
}
function hanger(a: Shape, detailed: boolean) {
  // Cast grip, trunnion, curved double hanger and roof mount.
  a.box([0, -0.034, 0], [0.29, 0.265, 0.94], steel)
  for (const side of [-1, 1]) {
    const z = side * 0.295
    a.tube([-0.16, 0, z], [0.14, 0, z], 0.147, 0.147, rubber, 8)
    a.tube([0.13, 0, z], [0.21, 0, z], 0.096, 0.096, silver, 8)
    const path: Point[] = [
      [0, -0.12, z],
      [0.46, -0.29, z],
      [0.61, -0.495, z],
      [0.61, -0.83, z],
      [0.49, -0.997, z],
      [0.03, -1.16, z],
    ]
    for (let j = 1; j < path.length; j++) a.tube(path[j - 1], path[j], 0.061, 0.061, steel, 6)
    if (detailed) {
      a.box([0.595, -0.661, z], [0.08, 0.183, 0.095], silver)
      a.tube([-0.41, -0.14, z], [0.02, -0.14, z], 0.044, 0.044, steel)
      a.tube([-0.42, -0.14, z], [-0.35, -0.14, z], 0.098, 0.098, rubber)
      a.box([0, -1.208, z], [1.13, 0.071, 0.095], steel)
    }
  }
  a.tube([0, -1.157, -0.44], [0, -1.157, 0.44], 0.1, 0.1, steel)
  a.box([0, -1.218, 0], [0.53, 0.13, 0.78], rubber)
}

export function cabin(occupied = false) {
  const shell = new Shape(true),
    glass = new Shape(true),
    n = occupied ? 6 : 3
  hanger(shell, occupied)
  const rows: [number, number, Tint][] = [
    [-3.774, 0.747, rubber],
    [-3.726, 0.842, steel],
    [-3.653, 0.926, lower],
    [-3.545, 0.971, paint],
    [-3.422, 0.989, paint],
    [-3.118, 1, lip],
    [-3.08, 1, cream],
    [-3.033, 0.999, rubber],
    [-2.958, 0.996, pane],
    [-2.31, 1.004, pane],
    [-1.747, 0.976, rubber],
    [-1.672, 0.979, cream],
    [-1.623, 0.987, paint],
    [-1.506, 0.978, lip],
    [-1.395, 0.913, lower],
    [-1.352, 0.891, 0xe1edf4],
    [-1.295, 0.819, 0xf0f4fd],
    [-1.261, 0.624, 0xf8fbff],
  ]
  const rings = rows.map(([y, r]) => ring(y, r, n))
  shell.cap(rings[0], false, rubber)
  shell.cap(rings.at(-1)!, true, 0xf6fbff)
  for (let i = 1; i < rows.length; i++) {
    const bottom = rings[i - 1],
      top = rings[i],
      tint = rows[i - 1][2]
    const windows = tint === pane
    if (!windows) {
      shell.band(bottom, top, tint)
      continue
    }
    const mesh = occupied ? glass : shell
    const normals = (row: Point[]) =>
      row.map(([x, y, z]): Point => {
        const angle = Math.atan2(z - Math.sign(z) * 0.73, x - Math.sign(x) * 0.86)
        return [Math.cos(angle), (y + 2.3) * 0.194, Math.sin(angle)]
      })
    // The left face contains the opening and its two independent doors.
    mesh.band(bottom, top, pane, normals(bottom), normals(top), occupied ? 2 * n + 1 : -1)
  }
  for (const k of [-1, 1]) {
    // Window gaskets and slim mullions follow the rake of the glass.
    for (const d of [-1, 1]) {
      const x = d * 0.865
      shell.tube([x, -3.008, k * 1.225], [x * 0.978, -1.701, k * 1.201], 0.035, 0.037, rubber, 6)
      shell.tube([d * 1.355, -3.004, k * 0.73], [d * 1.328, -1.68, k * 0.711], 0.041, 0.043, rubber, 6)
    }
    shell.tube([0, -3.025, k * 1.227], [0, -1.719, k * 1.203], 0.031, 0.029, rubber, 6)
    shell.box([0, -1.936, k * 1.226], [1.758, 0.032, 0.029], rubber)
    shell.box([0, -1.8, k * 1.212], [1.54, 0.114, 0.031], steel)
    if (!occupied || k > 0) shell.box([k * 1.357, -2.354, 0], [0.044, 1.326, 0.069], steel)
    if (occupied) {
      for (let j = -6; j <= 6; j++) shell.box([j * 0.108, -1.8, k * 1.234], [0.064, 0.073, 0.02], rubber)
      for (const d of [-1, 1]) {
        shell.ball([d * 0.902, -3.34, k * 1.229], [0.059, 0.05, 0.018], cream, 8, 4)
        shell.box([d * 1.352, -3.205, k * 0.599], [0.03, 0.043, 0.206], cream)
      }
    }
  }
  if (occupied) {
    // Seat, warm ceiling, rider visible through the door and rear pane.
    shell.box([0, -2.995, 0], [2.2, 0.1, 1.95], rubber)
    shell.box([0.63, -2.38, 0], [0.17, 1.23, 1.93], 0x253843)
    shell.box([-0.105, -2.939, 0], [1.62, 0.19, 1.77], 0x3d5664)
    shell.box([0, -1.78, 0], [1.98, 0.071, 1.83], 0xffdea2)
    const x = -0.544,
      z = 0.224
    shell.profile(
      [x, -2.877, z],
      [
        [0, 0.263, 0.26],
        [0.32, 0.25, 0.235],
        [0.455, 0.199, 0.203],
      ],
      0xff5716,
    )
    shell.ball([x, -2.317, z], [0.185, 0.185, 0.185], 0xb9714e)
    for (const k of [-1, 1])
      shell.ball([x - 0.174, -2.314, z + k * 0.061], [0.012, 0.017, 0.013], 0x342126, 6, 4)
    shell.ball([x - 0.183, -2.35, z], [0.021, 0.021, 0.021], 0xc17659, 7, 4)
    shell.ball([x - 0.171, -2.385, z], [0.007, 0.006, 0.027], 0x7d382e, 7, 3)
    shell.profile(
      [x, -2.27, z],
      [
        [0, 0.205, 0.205],
        [0.092, 0.21, 0.21],
        [0.174, 0.112, 0.112],
      ],
      cream,
      16,
    )
    shell.ball([x, -2.066, z], [0.067, 0.067, 0.067], lip)
    shell.tube([x, -2.504, z], [x, -2.405, z], 0.223, 0.201, 0xfbb028)
    shell.tube([x, -2.224, z], [x, -2.184, z], 0.207, 0.201, lip, 14)
    shell.box([x - 0.212, -2.296, z], [0.022, 0.056, 0.276], 0x86b7ca)
    for (const k of [-1, 1]) {
      const elbow: Point = [x + 0.04, -2.708, z + k * 0.259],
        hand: Point = [x - 0.257, -2.756, z + k * 0.18]
      shell.tube([x, -2.516, z + k * 0.198], elbow, 0.102, 0.081, 0xff6817)
      shell.tube(elbow, hand, 0.088, 0.071, 0xef4410)
      shell.ball(hand, [0.093, 0.069, 0.083], rubber, 7, 4)
      shell.tube(
        [x - 0.11, -2.575, z + k * 0.19],
        [x - 0.14, -2.671, z + k * 0.197],
        0.038,
        0.038,
        0x294859,
      )
    }
    shell.box([-1.517, -3.356, 0.5], [0.398, 0.498, 0.78], steel)
    shell.box([-1.53, -3.119, 0.5], [0.425, 0.048, 0.839], silver)
    for (let k = -1; k <= 1; k++) shell.box([-1.721, -3.35, 0.5 + k * 0.228], [0.031, 0.419, 0.032], silver)
  }
  return { shell: shell.geo(), glass: occupied ? glass.geo() : undefined }
}

export function ridingCabin(l: Light, root: T.Group) {
  const body = cabin(true)
  const shell = new T.Mesh(body.shell, l.cabin)
  shell.layers.enable(1)
  root.add(shell, new T.Mesh(body.glass, l.glass))
  for (const side of [-1, 1])
    sign(root, 'WHISTLER', 0, -3.304, side * 1.242, 1.551, 0.299, '', '#fff7e3', side > 0 ? 0 : Math.PI)
  return [-1, 1].map((k) => {
    const leaf = new T.Group(),
      frame = new Shape(true),
      window = new Shape(true)
    for (const h of [-1, 1]) {
      frame.box([0, h * 0.605, 0], [0.073, 0.073, 0.724], steel)
      frame.box([0, 0, h * 0.339], [0.072, 1.24, 0.047], rubber)
    }
    frame.box([-0.049, 0.382, 0], [0.038, 0.045, 0.69], steel)
    frame.tube([-0.073, -0.21, -k * 0.263], [-0.073, 0.065, -k * 0.263], 0.021, 0.021, cream)
    window.box([0, 0, 0], [0.024, 1.16, 0.659], pane)
    leaf.add(frame.mesh(l.cabin), window.mesh(l.glass, false))
    root.add(leaf)
    return leaf
  })
}
