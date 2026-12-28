import * as T from 'three'
import type { Light } from './light'
import type { Bulb } from './shape'
import { dock, floor } from './whistler'

// A single-channel light map of the village floor. The same lanterns
// illuminate moving people, the snow and the timber along the Stroll.
export function lamplight() {
  const n = 192
  const map = new T.DataTexture(new Uint8Array(n * n), n, n, T.RedFormat)
  map.magFilter = map.minFilter = T.LinearFilter
  return map
}

export class Lamps extends T.Points<T.BufferGeometry, T.ShaderMaterial> {
  constructor(
    world: T.Group,
    private light: Light,
  ) {
    const geo = new T.BufferGeometry()
    super(
      geo,
      new T.ShaderMaterial({
        uniforms: { evening: light.dusk, pixels: { value: 960 } },
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        vertexShader: `
        uniform float evening,pixels;
        attribute float kind;
        varying vec3 energy;
        varying float narrow;
        void main(){
          vec4 eye=viewMatrix*vec4(position,1.);
          float dist=-eye.z;
          float size=kind==1.?1.26:kind==2.?4.8:kind==3.?4.6:kind==4.?1.57:1.37;
          float reach=kind==3.?310.:kind==4.?175.:145.;
          eye.z+=size*.083;
          gl_Position=projectionMatrix*eye;
          gl_PointSize=clamp(pixels*size/max(.13,dist),1.,236.);
          float lit=smoothstep(.35,2.,dist)*(1.-smoothstep(reach*.53,reach,dist))*evening;
          energy=vec3(1.,.473,.137)*(kind==3.?.155:kind==2.?.71:.54);

          if(kind==4.) energy=vec3(1.,.465,.13)*.83;
          energy*=lit;
          narrow=kind==3.?0.:1.;
        }`,
        fragmentShader: `
        varying vec3 energy;
        varying float narrow;
        void main(){
          vec2 p=gl_PointCoord-.5;
          float d=dot(p,p)*4.;
          float falloff=.52*exp(-5.*d)+narrow*(.59*exp(-32.*d)+.94*exp(-247.*d));
          gl_FragColor=vec4(energy,falloff);
        }`,
      }),
    )
    this.frustumCulled = false
    this.renderOrder = 4
    const pts: number[] = [],
      kind: number[] = []
    const p = new T.Vector3()
    const map = light.lanterns,
      size = map.image.width
    const lights = new Float32Array(size * size)
    world.updateMatrixWorld(true)
    world.traverse((node) => {
      if (!(node instanceof T.Mesh)) return
      const bulbs: Bulb[] | undefined = node.geometry.userData.bulbs
      if (!bulbs) return
      for (const [x, y, z, k] of bulbs) {
        p.set(x, y, z).applyMatrix4(node.matrixWorld)
        pts.push(p.x, p.y, p.z)
        kind.push(k)
        if (Math.abs(dock + p.z) > 62 || Math.abs(p.x) > 62 || p.y > floor + 6 || k >= 4) continue
        const cx = (p.x / 128 + 0.5) * size - 0.5,
          cy = ((dock + p.z) / 128 + 0.5) * size - 0.5
        const r = ((k === 1 ? 2.7 : k === 2 ? 4.15 : 5.6) * size) / 128
        const gain = k === 1 ? 0.052 : k === 2 ? 0.446 : 0.19
        for (let row = Math.max(0, Math.floor(cy - 2 * r)); row < Math.min(size, cy + 2 * r); row++)
          for (let col = Math.max(0, Math.floor(cx - 2 * r)); col < Math.min(size, cx + 2 * r); col++)
            lights[row * size + col] += gain * Math.exp(-((cx - col) ** 2 + (cy - row) ** 2) / (r * r))
      }
    })
    for (let i = 0; i < lights.length; i++)
      map.image.data![i] = Math.round(255 * (1 - Math.exp(-lights[i])))
    map.needsUpdate = true
    geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
    geo.setAttribute('kind', new T.Float32BufferAttribute(kind, 1))
  }
  update(pixels: number) {
    this.visible = this.light.dusk.value > 0.001
    this.material.uniforms.pixels.value = pixels
  }
}
