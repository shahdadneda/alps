import * as T from 'three'
import type { Mountain } from './mountain'
import { random } from './maths'
import { dock, floor } from './whistler'

/** Strands of chimney smoke, and spindrift carried across exposed slopes.
 * Each point expands in world units and fades out before wrapping. */
function wisps(m: Mountain, smoke: boolean, evening: T.IUniform<number>) {
  const rand = random(m.route.seed)
  const vertices: number[] = [],
    phase: number[] = []
  if (smoke) {
    // One stove per occupied lodge, aligned with the roof stacks.
    for (const [X, Y, Z, n, f, yaw, side] of [
      [-19, -1, -8, 7, 1, 0.38, 1],
      [-21, floor, -dock - 6.3, 6, 2, 0.105, -1],
      [-6.66, floor, -dock - 14, 4, 2, 0.17, 1],
      [14, floor, -dock - 18, 6, 3, -0.145, 1],
      [44, floor, -dock + 2, 6, 3, -0.86, -1],
      [-38, floor, -dock + 2, 6, 4, 0.83, -1],
    ]) {
      const dx = n * 3.15 * 0.31 * side,
        y = Y + 2.85 * f + 8.182
      const x = X + dx * Math.cos(yaw) - 1.7 * Math.sin(yaw)
      const z = Z - dx * Math.sin(yaw) - 1.7 * Math.cos(yaw)
      for (let i = 0; i < 32; i++) {
        vertices.push(x, y, z)
        phase.push(i / 32, rand(), rand())
      }
    }
    for (const p of m.props) {
      if (p.type !== 'hut') continue
      const x = p.x - (2 * Math.cos(p.spin) + 0.9 * Math.sin(p.spin)) * p.size
      const z = -p.s + (2 * Math.sin(p.spin) - 0.9 * Math.cos(p.spin)) * p.size
      for (let i = 0; i < 32; i++) {
        vertices.push(x, p.y + 7.14 * p.size, z)
        phase.push(i / 32, rand(), rand())
      }
    }
  } else {
    for (let s = 82; s < m.route.length - 80; s += 98 + rand() * 140) {
      const center = m.line(s)
      for (let i = 0; i < 56; i++) {
        const x = center + rand() * 24 - 12,
          at = s + rand() * 12
        vertices.push(x, m.height(x, at) + rand() * 0.58, -at)
        phase.push(i / 56, rand(), rand())
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('phase', new T.Float32BufferAttribute(phase, 3))
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { evening, time: { value: 0 }, pixels: { value: 900 }, climate: { value: m.route.sky } },
    defines: smoke ? { SMOKE: 1 } : {},
    vertexShader: `
      attribute vec3 phase;
      uniform float time,pixels,climate;
      varying float alpha;
      void main(){
        vec3 p=position;
        float f=fract(phase.x+time*.126);
        #ifdef SMOKE
          p.y+=f*9.;
          p.x+=f*f*8.+sin(f*10.+time)*f+f*(phase.y-.5)*3.;
          p.z+=(phase.z-.5)*f*4.;
          float size=.52+f*4.;
          alpha=.176*(1.-smoothstep(.04,.91,f));
        #else
          p.x+=f*36.-18.;
          p.y+=sin(f*4.+phase.y*5.+time*.4)*.45;
          float size=1.9+phase.z*4.;
          alpha=(climate==1.?.071:.048)*sin(f*3.14159);
        #endif
        vec4 mv=viewMatrix*vec4(p,1.);
        alpha*=smoothstep(2.,9.,-mv.z)*(1.-smoothstep(120.,365.,-mv.z));
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(size*pixels/max(1.,-mv.z),1.,290.);
      }`,
    fragmentShader: `
      uniform float evening;
      varying float alpha;
      void main(){
        vec2 p=gl_PointCoord-.5;
        #ifndef SMOKE
          p.y*=2.7;
        #endif
        float d=length(p)*2.;
        gl_FragColor=vec4(mix(vec3(.969,.984,1.),vec3(.958,.773,.798),evening),alpha*pow(1.-smoothstep(.06,1.,d),2.));
      }`,
  })
  const mesh = new T.Points(geo, mat)
  mesh.renderOrder = 2
  mesh.frustumCulled = false
  return mesh
}

// Each bird banks around a thermal. The inner and outer sections of the
// wing beat with a phase offset, then lock flat for a longer glide.
function choughs(m: Mountain) {
  const rand = random(m.route.seed + 1)
  const pts: number[] = [],
    paths: number[] = [],
    seeds: number[] = []
  for (let s = 103; s < m.route.length; s += 430 + rand() * 433) {
    const x = m.line(s)
    const h = m.height(x, s) + 43
    for (let i = 0; i < 5; i++) {
      const seed = rand(),
        height = h + rand() * 5
      const vertex = (a: number, b: number, c: number) => {
        pts.push(a, b, c)
        paths.push(x, height, -s)
        seeds.push(i, seed, s === 103 ? 0.54 : s * 0.02)
      }
      for (const sign of [-1, 1]) {
        vertex(0, 0, -0.3)
        vertex(0.53 * sign, 0.12, -0.14)
        vertex(0, 0, 0.25)
        vertex(0, 0, 0.25)
        vertex(0.53 * sign, 0.12, -0.14)
        vertex(0.57 * sign, 0.12, 0.09)
        vertex(0.53 * sign, 0.12, -0.14)
        vertex(1.18 * sign, 0, 0.17)
        vertex(0.57 * sign, 0.12, 0.09)
        vertex(0, 0, -0.37)
        vertex(0.102 * sign, 0, 0.39)
        vertex(0, 0.047, 0.18)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  g.setAttribute('path', new T.Float32BufferAttribute(paths, 3))
  g.setAttribute('seed', new T.Float32BufferAttribute(seeds, 3))
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { time: { value: 0 } },
    vertexShader: `
      attribute vec3 seed,path;
      uniform float time;
      varying float dist;
      void main(){
        float phase=seed.z+time*.102+seed.x*.109+seed.y*.086;
        float t=time+seed.y*31.;
        vec3 p=position;
        float flap=smoothstep(.57,.84,sin(t*1.42));
        p.y+=abs(p.x)*(.043+flap*.37*sin(t*13.-abs(p.x)))+p.x*(.21+.11*sin(t*1.74));
        float s=sin(phase),c=cos(phase);
        p*=.74+seed.y*.26;
        p.xz=mat2(s,-c,-c,-s)*p.xz;
        p+=path+vec3(65.*s-37.,1.8*sin(phase*3.)+seed.x*.74,47.*c+seed.x*3.4);
        vec4 v=viewMatrix*vec4(p,1.);
        dist=length(v.xyz);
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader: `
      varying float dist;
      void main(){gl_FragColor=vec4(mix(vec3(.109,.167,.23),vec3(.66,.75,.84),smoothstep(25.,300.,dist)),1.);}
    `,
  })
  return new T.Mesh(g, mat)
}

export class Air extends T.Group {
  private birds: ReturnType<typeof choughs>
  private steam: ReturnType<typeof wisps>
  private drift: ReturnType<typeof wisps>
  constructor(m: Mountain, evening: T.IUniform<number>) {
    super()
    this.birds = choughs(m)
    this.steam = wisps(m, true, evening)
    this.drift = wisps(m, false, evening)
    this.add(this.birds, this.steam, this.drift)
  }
  update(t: number, pixels: number) {
    this.birds.material.uniforms.time.value = t
    for (const x of [this.steam, this.drift]) {
      x.material.uniforms.time.value = t
      x.material.uniforms.pixels.value = pixels
    }
  }
  dispose() {
    for (const obj of [this.birds, this.steam, this.drift]) obj.material.dispose()
  }
}
