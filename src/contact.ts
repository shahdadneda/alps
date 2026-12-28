import * as T from 'three'
import type { Day } from './day'
import { tableSeat } from './terrace'
import type { People } from './people'
import { dock, floor } from './whistler'
import { bear, fire, snowman } from './stroll'

// Broad contact patches ground the furniture and boots even in shadow,
// where a second directional light would wash out the evening palette.
// Per-instance colour carries softness, opacity and falloff.
export class Contact extends T.InstancedMesh {
  private transformPatch = new T.Matrix4()
  private fixed = 0
  constructor() {
    super(
      new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        vertexShader: `varying vec2 radius;varying vec2 strength;
        void main(){radius=position.xz;strength=instanceColor.rg;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
        fragmentShader: `varying vec2 radius;varying vec2 strength;
        void main(){float a=1.-smoothstep(strength.y,1.,length(radius));gl_FragColor=vec4(.043,.04,.076,a*a*strength.x);}`,
      }),
      192,
    )
    this.frustumCulled = false
    this.renderOrder = 1
    this.count = 0
    const { x, z } = fire
    this.patch(x, 0.052, z, 1.91, 1.91, 0.62, 0.34)
    this.patch(x, 0.009, z, 4.32, 4.32, 0.4, 0.68)
    for (const k of [-1, 1]) {
      this.patch(x + k * 2.22, 0.052, z, 1.18, 1.84, 0.47)
      this.patch(bear.x + k * 3.46, 0.222, bear.z, 2.05, 1.06, 0.61)
      this.patch(bear.x + k * 3.46, 0.009, bear.z, 2.96, 2.26, 0.39)
      this.patch(bear.x + k * 3.46, 0.222, bear.z + 0.73, 0.54, 0.4, 0.41)
      for (const d of [-1, 1]) {
        this.patch(x + k * 2.24, 0.055, z + d * 0.91, 0.54, 0.42, 0.5)
        this.patch(x + 0.91 * d, 0.055, z - 2.28, 0.43, 0.59, 0.46)
      }
      this.patch(k * 1.19, 0.008, 0, 1.14, 1.37, 0.52)
      this.patch(3.03 + k * 2.39, 0.099, -11.24, 1.35, 1.3, 0.38)
    }
    this.patch(x, 0.052, z - 2.28, 1.83, 1.16, 0.43)
    this.patch(snowman.x, 0.01, snowman.z, 1.85, 1.38, 0.6)
    this.patch(bear.x, 0.009, bear.z, 2.98, 2.71, 0.68, 0.32)
    for (const X of [-27, -20.8, -14]) {
      this.patch(X, 0.243, 0.17, 1.53, 1.88, 0.47)
      for (const k of [-1, 1]) {
        const [cx, cz] = tableSeat(X, k)
        this.patch(cx, 0.244, cz, 0.79, 0.7, 0.61)
      }
    }
    for (const [X, Z] of [
      [-10, -4],
      [8, -4],
      [15, 1],
      [4, -19],
      [-6.6, -31],
      [-11.7, -2],
      [9, -6],
      [15.4, -4],
      [-2, -23],
    ]) {
      this.patch(X, 0.012, Z, 1.87, 1.81, 0.42)
    }
    for (const [X, Z] of [
      [-31, -1],
      [-10, -1],
      [10, -1],
      [-17, 1],
    ])
      this.patch(X, X === -17 ? 0.246 : 0.01, Z, 3.43, 1.12, 0.53, 0.15)
    this.patch(0, 0.011, 0, 3.4, 1.51, 0.53)
    this.patch(-21, 0.007, 2.1, 15.5, 1.45, 0.43, 0.42)
    this.fixed = this.count
  }
  private tint = new T.Color()
  private patch(x: number, y: number, z: number, w: number, h: number, opacity: number, inside = 0) {
    this.transformPatch.makeScale(w, 1, h).setPosition(x, y, z)
    this.setMatrixAt(this.count, this.transformPatch)
    this.setColorAt(this.count++, this.tint.setRGB(opacity, inside, 0))
  }
  update(day: Day, people: People) {
    this.count = this.fixed
    for (const guest of people.walkers) {
      const { x, y, z } = guest.position
      if (!guest.visible || z > 53) continue
      this.patch(
        x,
        y > 0.9 ? 1.322 : y > 0.15 ? 0.245 : z < -3 && x > 0 ? 0.1 : 0.009,
        z,
        0.59,
        0.46,
        0.42 * guest.coverage,
      )
    }
    const p = day.player
    if (day.phase === 'plaza' && p.walking && !day.rest)
      this.patch(p.x, p.y - floor + 0.011, dock - p.s, 0.46, 0.46, 0.38)
    this.instanceMatrix.needsUpdate = true
    this.instanceColor!.needsUpdate = true
  }
}
