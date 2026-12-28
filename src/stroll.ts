import { dock, end } from './whistler'
import { clamp } from './maths'

// Keep the snowbank and posts solid from all four sides. The extra ski
// length is allowed for when gliding, before stepping out of the bindings.
export const monument = { x: -23, s: end + 46, halfWidth: 4.16, halfDepth: 0.8 }
export function pastRings(x: number, s: number, X: number, S: number, onSkis = true) {
  const w = monument.halfWidth + (onSkis ? 0.56 : 0.31),
    h = monument.halfDepth + (onSkis ? 0.98 : 0.32)
  if (Math.abs(X - monument.x) >= w || Math.abs(S - monument.s) >= h) return { x: X, s: S }
  if (w - Math.abs(x - monument.x) < h - Math.abs(s - monument.s))
    X = monument.x + (Math.sign(x - monument.x) || 1) * (w + 0.00001)
  else S = monument.s + (Math.sign(s - monument.s) || 1) * (h + 0.00001)
  return { x: X, s: S }
}

export const snowman = { x: 8.45, z: -10.76 }
export const fire = { x: -6.27, z: -6.6 }
export const bear = { x: -0.64, z: -31.26 }
export const seats = [
  {
    kind: 'bear',
    name: 'Sit by the bear',
    x: bear.x + 3.46,
    s: dock - bear.z - 0.18,
    level: 0.21,
    yaw: Math.PI,
    view: -0.1,
    pan: -1.55,
  },
  {
    kind: 'bear',
    name: 'Sit by the bear',
    x: bear.x - 3.46,
    s: dock - bear.z - 0.18,
    level: 0.21,
    yaw: Math.PI,
    view: 0.1,
    pan: 1.55,
  },
  {
    kind: 'fire',
    name: 'Sit by the fire',
    x: fire.x + 2.24,
    s: dock - fire.z,
    level: 0.04,
    yaw: -Math.PI / 2,
    view: -0.31,
    pan: -1.62,
  },
] as const
export type Seat = (typeof seats)[number]

// The board, terrace, gondola steps, and storefronts bound the square. Coordinates
// here use the village model's local x,z axes, with the signboard at the origin.
type Rect = [number, number, number, number]
const blocks: Rect[] = [
  [-1.58, 1.58, -0.65, 0.65],
  [-32, -11.05, -31, 2.67],
  [17.05, 32, -31, 7.98],
  [15.5, 18, -21, 2.8],
  [-14.5, 0.36, -25.24, -10.7],
  [4.47, 18, -31, -14.8],
  [-11.8, -8.2, -1.81, -0.26],
  [8.1, 11.9, -1.81, -0.26],
  [-12.45, -10.84, -2.93, -0.58],
  [8.25, 9.75, -6.85, -5.15],
  [-2.73, -1.27, -23.8, -22.18],
  // Lounge seats face the fire. Leave both routes through the square open.
  [-4.76, -3.31, -8.02, -5.18],
  [-9.28, -7.86, -8.02, -5.18],
  [-7.95, -4.59, -9.65, -8.26],
  [-12, -5.78, -32, -25.23],
]
const posts = [
  [snowman.x, snowman.z, 1.13],
  [fire.x, fire.z, 1.34],
  [fire.x - 2.74, fire.z - 2.6, 0.43],
  [fire.x + 2.74, fire.z - 2.6, 0.43],
  [-10, -4, 0.48],
  [8, -4, 0.48],
  [15, 1, 0.48],
  [4, -19, 0.48],
  [-1, -23, 0.48],
  [0.64, -11.24, 0.62],
  [5.42, -11.24, 0.62],
]
// Minkowski sum of each footprint and the boot clearance. Retain
// the same flat faces while rounding the last step around a corner.
const radius = 0.32
const blocked = (x: number, z: number) =>
  blocks.some(([a, b, c, d]) => {
    if (x <= a || x >= b || z <= c || z >= d) return false
    const u = Math.max(a + radius - x, 0, x - b + radius),
      v = Math.max(c + radius - z, 0, z - d + radius)
    return u * u + v * v < radius * radius - 1e-10
  })
export function walkTo(x: number, s: number, dx: number, ds: number) {
  // Remove only inward motion when brushing a post. A glancing approach
  // follows the circumference instead of getting caught on a square corner.
  const slide = (nx: number, ns: number, r: number) => {
    const dist = Math.hypot(nx, ns)
    if (dist > r + 0.04 || dist < 1e-6) return
    const inward = (dx * nx + ds * ns) / dist
    const remove = Math.min(0, inward + Math.max(0, dist - r))
    dx -= (nx * remove) / dist
    ds -= (ns * remove) / dist
  }
  for (const [cx, z, r] of posts) slide(x - cx, s - dock + z, r)
  const z = dock - s
  for (const [a, b, c, d] of blocks) {
    if (x < a - 0.04 || x > b + 0.04 || z < c - 0.04 || z > d + 0.04) continue
    slide(x - clamp(x, a + radius, b - radius), clamp(z, c + radius, d - radius) - z, radius)
  }
  // Split resolution permits sliding along a wall or the edge of the deck.
  const X = clamp(x + dx, -29, 30),
    S = clamp(s + ds, end, dock + 28.8)
  const next = blocked(X, dock - s) ? x : X
  return pastRings(x, s, next, blocked(next, dock - S) ? s : S, false)
}

export function walkHeight(x: number, s: number) {
  // Pavers through the Stroll sit slightly above packed snow.
  const patio = 0.044 * clamp((3.76 - Math.hypot(x - fire.x, dock - s - fire.z)) * 2)
  return patio + 0.098 * clamp(s - dock - 2.8) * clamp(3.46 - Math.abs(x - 3 + (s - dock - 5) * 0.2))
}

// Clearance is sampled through a soft corridor around the sight line.
// A single ray popping past a shop corner made the lens pump out and in.
// Thin posts and moving visitors are handled by the cutaway shader.
const walls: Rect[] = [
  // The two-sided trail map has its own sight-line fade. Walking past
  // a thin board shouldn't change the camera distance.
  ...blocks.slice(1, 6),
  [-1.65, 0.37, -32.2, -30.2], // cedar bear
  [-5.6, 4.3, -32.1, -31.46],
  [
    monument.x - monument.halfWidth,
    monument.x + monument.halfWidth,
    dock - monument.s - 0.5,
    dock - monument.s + 0.5,
  ],
]
export function boomClearance(x: number, s: number, yaw: number, range: number) {
  const dx = -Math.sin(yaw),
    dz = Math.cos(yaw),
    z = dock - s
  let limit = range
  for (const [a, b, c, d] of walls) {
    if (x < a - range - 1 || x > b + range + 1 || z < c - range - 1 || z > d + range + 1) continue
    for (let r = 0.35; r < limit + 1; r += 0.25) {
      const X = x + dx * r,
        Z = z + dz * r
      const u = Math.max(a - X, 0, X - b),
        v = Math.max(c - Z, 0, Z - d)
      limit = Math.min(limit, r - 0.38 + 4 * (u * u + v * v))
    }
  }
  // Even with the avatar's back to a wall, keep the boots in frame.
  return Math.min(range, Math.max(2.52, limit))
}
