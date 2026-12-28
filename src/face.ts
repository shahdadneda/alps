import type { Shape } from './shape'

// Match the small eyes, cold cheeks and wool ear warmers of the terrace guests.
// The player faces local -Z, walkers face +Z.
export function winterFace(a: Shape, y: number, z = 0, front = 1, wool = 0x553a32) {
  const skin = 0xdfa078
  const at = (x: number, h: number, d: number): [number, number, number] => [x, y + h, z + front * d]
  a.ball(at(0, 0, 0), [0.151, 0.174, 0.16], skin, 14, 8)
  for (const side of [-1, 1]) {
    a.ball(at(side * 0.057, 0.008, 0.148), [0.012, 0.016, 0.011], 0x361e21, 6, 4)
    a.ball(at(side * 0.087, -0.024, 0.126), [0.029, 0.014, 0.012], 0xcf7964, 7, 3)
    a.ball(at(side * 0.147, 0.006, -0.017), [0.027, 0.064, 0.054], wool, 7, 4)
  }
  a.ball(at(0, -0.022, 0.155), [0.022, 0.021, 0.024], skin, 8, 4)
  a.ball(at(0, -0.059, 0.149), [0.024, 0.005, 0.006], 0x8b423c, 8, 3)
}
