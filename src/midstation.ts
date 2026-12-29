import type { Group } from 'three'
import type { Shape } from './shape'
import { cedar, chaletRoof, glow, lantern, lights, pane, snow, steel, timber, wood } from './lodge'
import { sign, red } from './signs'
import { cableX, mid } from './whistler'

// A through station. The two open portals share one snow roof and a pair
// of outside platforms, leaving room between the doors and the posts.
export function midstation(a: Shape, root: Group) {
  const front = mid.halfLength
  const track = mid.cableHeight
  const deck = track - 3.92
  root.position.set(cableX(mid.s), mid.level, -mid.s)
  chaletRoof(a, 8.24, 0, 20.6, 18.65, 3.27)
  a.box([0, 7.23, 0], [17.36, 1.97, 15.95], cedar)
  a.box([0, 6.32, 0], [17.6, 0.45, 16.24], steel)
  a.box([0, 0.63, 0], [17.71, 2.17, 15.8], 0x545968)
  a.box([0, deck - 0.14, 0], [17.82, 0.28, 15.98], 0x858991)
  for (const side of [-1, 1]) {
    a.box([side * 4.36, deck + 0.01, 0], [0.19, 0.03, 15.94], 0xffb625)
    a.box([side * 2.45, track + 0.36, 0], [0.7, 0.39, 16.3], steel)
    for (let j = -6; j <= 6; j++) {
      const z = j * 1.28
      a.tube(
        [side * 2.45 - 0.48, track + 0.25, z],
        [side * 2.45 + 0.48, track + 0.25, z],
        0.27,
        0.27,
        0x404959,
        10,
      )
    }
    // Glazed waiting rooms with low amber windows and wooden mullions.
    const wall = side * 8.62
    a.box([wall, 4.65, 0], [0.48, 7.05, 16.07], timber)
    for (let j = 0; j < 5; j++) {
      const z = 3.14 * (j - 2)
      a.box([wall, 4.35, z], [0.51, 2.85, 2.83], j === 0 ? pane : glow)
      a.box([wall, 4.35, z], [0.56, 2.9, 0.1], steel)
      a.box([wall, 4.93, z], [0.57, 0.1, 2.88], steel)
      a.box([wall, 2.84, z], [0.86, 0.18, 3.12], wood)
      a.box([wall + side * 0.27, 2.97, z], [0.49, 0.12, 3.12], snow)
    }
    for (const z of [-5.95, 0, 5.95]) {
      a.box([wall + side * 0.4, 4.04, z], [0.32, 8.32, 0.33], timber)
      a.box([wall + side * 0.63, 5.23, z], [0.56, 0.12, 0.13], wood)
      lantern(a, wall + side * 0.84, 4.71, z, 1.23)
    }
    const z = side * front
    const yaw = side > 0 ? 0 : Math.PI
    // Deep gable, exposed truss and roofline of small, warm bulbs.
    a.box([0, 8.13, z], [18.12, 0.33, 0.52], timber)
    a.box([0, 9.68, z], [0.31, 3.04, 0.46], timber)
    for (const k of [-1, 1]) {
      a.tube([0, 8.23, z], [k * 4.8, 9.84, z], 0.16, 0.16, timber, 8)
      for (let j = 0; j < 3; j++)
        a.box([k * (2.3 + j * 1.08), 8.86, z - side * 0.21], [0.91, 0.87, 0.16], glow)
      lights(a, [0, 11.43, side * 9.18], [k * 9.87, 8.17, side * 9.18], 0.2, 20)
      for (const x of [4.96, 8.32]) {
        a.box([k * x, 4.89, z], [0.32, 6.69, 0.4], 0xb43221)
        a.box([k * x, 2.57, z], [0.44, 1.38, 0.51], 0xf09d25)
        a.tube([k * x, 5.18, z], [k * (x - 1.04), 6.41, z], 0.117, 0.117, timber)
      }
      lantern(a, k * 6.65, 5.54, z, 1.34)
      // Snow-dusted timber steps lead to both sides of the lift.
      for (let j = 0; j < 10; j++) {
        const h = (deck * (10 - j)) / 11
        const at = z + side * (0.15 + 0.31 * j)
        a.box([k * 6.67, h / 2, at], [3.14, h, 0.323], cedar)
        a.box([k * 6.67, h + 0.016, at], [3.18, 0.062, 0.34], j === 0 ? 0xf9b940 : snow)
      }
      for (const edge of [-1, 1]) {
        const x = k * 6.67 + edge * 1.48
        a.tube([x, deck + 1, z], [x, 1, z + 3.2 * side], 0.065, 0.065, steel)
        for (let j = 0; j < 3; j++) {
          const at = z + 1.52 * j * side
          a.tube([x, 0, at], [x, deck + 1 - 0.91 * j, at], 0.052, 0.052, steel)
        }
      }
    }
    a.box([0, 7.18, z + 0.22 * side], [13.22, 1.55, 0.31], 0x9f281a)
    a.box([0, 8.01, z + 0.41 * side], [13.34, 0.124, 0.43], snow)
    sign(root, 'MIDSTATION', 0, 7.18, z + 0.391 * side, 12.99, 1.46, red, '#fff8e8', yaw)
  }
}
