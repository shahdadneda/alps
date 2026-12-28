import { stepSize } from './terrain'
import * as T from 'three'
import { clamp, mix, random } from './maths'
import type { Light } from './light'
import type { Skier } from './skier'
import type { Mountain } from './mountain'

// Match the exact triangles in the near terrain mesh, including the diagonal.
// This keeps a 2 cm groove from hovering over the crest of a roller.
function meshHeight(m: Mountain, x: number, s: number) {
  const step = stepSize
  const a = Math.floor(x / step) * step,
    b = Math.floor(s / step) * step
  const u = (x - a) / step,
    v = (s - b) / step
  const A = m.height(a, b),
    B = m.height(a + step, b),
    C = m.height(a, b + step)
  if (u + v <= 1) return A + (B - A) * u + (C - A) * v
  const D = m.height(a + step, b + step)
  return D + (C - D) * (1 - u) + (B - D) * (1 - v)
}

const segments = 288
export class Tracks extends T.Mesh {
  private pos = new T.BufferAttribute(new Float32Array(segments * 8 * 3), 3)
  private last = new T.Vector3(0, 0, 1e4)
  private prev: T.Vector3[] = []
  private cursor = 0
  constructor(l: Light) {
    const g = new T.BufferGeometry()
    super(
      g,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        forceSinglePass: true,
        uniforms: { evening: l.dusk, grain: { value: l.grain } },
        vertexShader: `
        varying float across,dist;
        varying vec2 ground;
        void main(){
          ground=position.xz;
          across=uv.x;
          vec4 p=viewMatrix*vec4(position,1.);
          dist=-p.z;
          gl_Position=projectionMatrix*p;
        }`,
        fragmentShader: `
        varying float across,dist;
        varying vec2 ground;
        uniform float evening;
        uniform sampler2D grain;
        void main(){
          vec2 r=texture2D(grain,ground*.47).rg-.5;
          float x=across+r.x*.16+r.y*.09;
          float a=abs(x);
          float bank=smoothstep(.32,.7,a);
          vec3 trough=mix(vec3(.245,.425,.65),vec3(.183,.204,.423),evening);
          vec3 lip=mix(vec3(1.),vec3(1.,.819,.703),evening);
          float ridge=exp(-pow(abs(x-.28)*6.,2.));
          vec3 col=mix(trough,lip,bank);
          float opacity=(.291+.183*ridge+.189*r.x+.17*r.y)*(1.-smoothstep(.61,1.,a));
          gl_FragColor=vec4(col,opacity*(1.-smoothstep(13.,51.,dist)));
        }`,
      }),
    )
    this.renderOrder = 1
    this.frustumCulled = false
    const uvs = [],
      idx = []
    for (let i = 0; i < segments * 2; i++) {
      const k = i * 4
      idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
      uvs.push(-1, 0, 1, 0, -1, 1, 1, 1)
    }
    this.pos.setUsage(T.DynamicDrawUsage)
    g.setAttribute('position', this.pos)
    g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
    g.setIndex(idx)
  }
  reset() {
    this.pos.array.fill(0)
    this.pos.needsUpdate = true
    this.prev = []
    this.cursor = 0
    this.last.z = 1e4
  }
  mark(p: Skier, m: Mountain) {
    if (!p.grounded || p.walking) {
      this.prev = []
      return
    }
    if ((p.x - this.last.x) ** 2 + (p.s - this.last.z) ** 2 < 0.068) return
    const points: T.Vector3[] = []
    const theta = p.heading + p.skid,
      cos = Math.cos(theta),
      sin = Math.sin(theta)
    this.last.set(p.x, 0, p.s)
    const span = 0.17 + 0.094 * Math.abs(p.edge) + p.brake * 0.112 + p.tuck * 0.046
    const wide = 0.111 + 0.058 * p.powder + p.brake * 0.091 + 0.062 * Math.abs(p.edge)
    for (const side of [-1, 1])
      for (const sign of [-1, 1]) {
        const off = side * span + wide * sign
        const x = p.x + cos * off - sin * 0.43,
          s = p.s - sin * off - cos * 0.43
        points.push(new T.Vector3(x, meshHeight(m, x, s) + 0.014, -s))
      }
    if (this.prev.length) {
      const k = this.cursor * 8
      for (let i = 0; i < 4; i++) {
        const start = k + Math.floor(i / 2) * 4 + (i % 2)
        const a = this.prev[i],
          b = points[i]
        this.pos.setXYZ(start, a.x, a.y, a.z)
        this.pos.setXYZ(start + 2, b.x, b.y, b.z)
      }
      this.cursor = (this.cursor + 1) % segments
      this.pos.needsUpdate = true
    }
    this.prev = points
  }
}

const max = 1540
// Birth positions, launch velocity and lifetimes stay on the GPU between
// bursts. Small crystals fly ballistically through a slower cloud of powder.
export class Spray extends T.Points<T.BufferGeometry, T.ShaderMaterial> {
  private pos = new T.BufferAttribute(new Float32Array(max * 3), 3)
  private launch = new T.BufferAttribute(new Float32Array(max * 4), 4)
  private attrs = new T.BufferAttribute(new Float32Array(max * 3), 3)
  private i = 0
  private debt = new WeakMap<Skier, number>()
  private rand = random(7729)
  constructor(l: Light) {
    const g = new T.BufferGeometry()
    super(
      g,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { ...l.prop.uniforms, time: { value: 0 }, height: { value: 900 } },
        vertexShader: `
      attribute vec4 launch;
      attribute vec3 attrs;
      uniform float time,height;
      uniform highp sampler2DShadow lightDepth;
      uniform mat4 lightSpace;
      uniform float evening;
      varying vec3 tint;
      varying float cloud,alpha;
      varying vec2 swirl;
      void main(){
        float t=time-launch.w;
        float life=t/max(.01,attrs.y);
        if(life>=1.||t<0.||attrs.y<=0.) {
          gl_PointSize=0.;
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        cloud=step(.075,attrs.x);
        vec3 p=position+launch.xyz*t*(1.-cloud*life*.44);
        p.y-=(4.86-cloud*3.21)*t*t;
        p.x+=cloud*.47*t*t;
        vec4 eye=viewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(height*attrs.x*(1.+life*cloud*2.34)/max(.1,-eye.z),1.,258.);
        alpha=attrs.z*(1.-smoothstep(.018,1.,life))*smoothstep(1.22,3.95,-eye.z);
        vec3 uv=(lightSpace*vec4(p,1.)).xyz*.5+.5;
        float lit=texture(lightDepth,uv-vec3(0.,0.,.00038));
        vec3 sky=mix(vec3(.691,.813,1.),vec3(.464,.537,.811),evening);
        vec3 ice=mix(vec3(1.,1.,1.),vec3(1.,.794,.695),evening);
        tint=mix(sky,ice,lit*.88)+(.11-.08*cloud)+life*.057;
        swirl=position.xz*.164+vec2(.034,.007)*life;
      }`,
        fragmentShader: `
      varying vec3 tint;
      varying vec2 swirl;
      varying float cloud,alpha;
      uniform sampler2D grain;
      void main(){
        vec2 u=gl_PointCoord-.5;
        float d2=dot(u,u)*4.;
        if(d2>=1.) discard;
        float shape=1.-smoothstep(.16,1.,d2);
        float sparkle=.06;
        if(cloud>.5){
          float n=texture2D(grain,swirl+u*.351).r;
          float flecks=texture2D(grain,swirl+u*.83).r;
          shape*=exp(-d2*2.4)*smoothstep(.024,.67,n*.7+flecks*.5);
          sparkle=-.064*u.y+.11*(n-.4);
        }
        gl_FragColor=vec4(tint+sparkle,alpha*shape);
      }`,
      }),
    )
    this.frustumCulled = false
    this.renderOrder = 2
    g.setAttribute('position', this.pos.setUsage(T.DynamicDrawUsage))
    g.setAttribute('launch', this.launch.setUsage(T.DynamicDrawUsage))
    g.setAttribute('attrs', this.attrs.setUsage(T.DynamicDrawUsage))
  }
  reset() {
    this.attrs.array.fill(0)
    this.attrs.needsUpdate = true
    this.debt = new WeakMap()
  }
  frame(t: number, height: number) {
    this.material.uniforms.time.value = t
    this.material.uniforms.height.value = height
  }
  emit(p: Skier, dt: number, t: number, scale = 1) {
    if (dt <= 0 || !p.grounded || p.walking || p.speed < 0.6) return
    const rand = this.rand,
      speed = clamp(p.speed / 21)
    const edge = Math.abs(p.edge),
      burst = clamp(p.landing * 1.6 + p.hit * 1.1)
    const pressure = clamp(edge * 0.81 + p.brake + Math.abs(p.skid) * 0.47 + burst)
    const loose = p.powder
    let count =
      (this.debt.get(p) ?? 0) +
      dt * scale * (178 + 280 * loose + 863 * pressure + 286 * burst) * Math.max(speed, burst)
    this.debt.set(p, count % 1)
    const cos = Math.cos(p.heading),
      sin = Math.sin(p.heading)
    const stride = p.speed * Math.cos(p.pitch)
    // Spread births over the section travelled since the last frame.
    // More weight on the outside ski, then fan particles across the turn.
    while (count >= 1) {
      count--
      const i = this.i
      const side = rand() > 0.5 + p.edge * 0.327 ? 1 : -1
      const ago = dt * rand(),
        behind = 0.18 + rand() * 0.6 + stride * ago
      const offset = (0.173 + 0.095 * edge + 0.101 * p.brake + rand() * 0.077) * side - p.skid * 0.43
      const cloud = rand() < 0.307 + 0.091 * loose
      const power = rand() * (0.82 + pressure * 4.31 + burst * 1.62 + 0.99 * loose) * (0.23 + 0.77 * speed)
      const sideways = (power * (0.54 + rand() * 0.82) + 0.19) * side - p.edge * 2.97 * speed
      const forward = (cloud ? 0.13 + 0.32 * rand() : 0.12 + 0.51 * rand()) * stride
      this.pos.setXYZ(
        i,
        p.x + offset * cos - behind * sin,
        p.y + 0.035 - Math.tan(p.pitch) * behind + Math.sin(p.cross) * offset,
        -p.s + offset * sin + behind * cos,
      )
      this.launch.setXYZW(
        i,
        cos * sideways + sin * forward,
        0.26 + power * (cloud ? 0.69 : 1.11) * (0.37 + rand() * 0.89) + Math.tan(p.pitch) * forward,
        sin * sideways - cos * forward,
        t - ago,
      )
      this.attrs.setXYZ(
        i,
        cloud ? 0.19 + rand() * 0.39 + loose * 0.108 : 0.007 + rand() ** 2 * 0.046,
        cloud ? 0.47 + rand() * 0.48 + loose * 0.27 : 0.205 + rand() * 0.55,
        cloud ? 0.206 + pressure * 0.247 + 0.121 * loose : 0.63 + rand() * 0.37,
      )
      this.i = (i + 1) % max
    }
    this.pos.needsUpdate = this.launch.needsUpdate = this.attrs.needsUpdate = true
  }
}
class Flakes extends T.Points<T.BufferGeometry, T.ShaderMaterial> {
  constructor() {
    const r = random(530),
      vertices = []
    for (let j = 0; j < 2100; j++) vertices.push(r(), r(), r())
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    super(
      g,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { time: { value: 0 }, height: { value: 900 }, speed: { value: 0 } },
        vertexShader: `
        uniform float time,height,speed;
        varying float alpha;
        void main(){
          float seed=position.x*61.;
          vec3 wind=vec3(time*.74+cos(time*.79+seed),-time*(.66+position.z*.65),sin(time*.93+seed)*.7);
          vec3 p=mod(position*32.+wind-cameraPosition+16.,32.)-16.;
          vec3 v=mat3(viewMatrix)*p;
          gl_Position=projectionMatrix*vec4(v,1.);
          gl_PointSize=clamp((.014+.029*position.y)*height/max(1.,-v.z),1.,10.);
          alpha=smoothstep(.65,2.6,-v.z)*(1.-smoothstep(10.,16.,length(v)))*(.4+.52*position.z)*(1.-.4*speed);
        }`,
        fragmentShader: `
        varying float alpha;
        void main() {
          float d=length(gl_PointCoord-.5)*2.;
          gl_FragColor=vec4(vec3(1.),alpha*(1.-smoothstep(.12,1.,d)));
        }`,
      }),
    )
    this.renderOrder = 3
    this.frustumCulled = false
  }
}
export class Snow extends T.Group {
  readonly tracks: Tracks
  private spray: Spray
  private flakes = new Flakes()
  constructor(l: Light) {
    super()
    this.tracks = new Tracks(l)
    this.spray = new Spray(l)
    this.add(this.tracks, this.spray, this.flakes)
  }
  reset() {
    this.tracks.reset()
    this.spray.reset()
  }
  update(p: Skier, route: number, t: number, dt: number, height: number, reduced: boolean) {
    this.spray.frame(t, height)
    this.spray.emit(p, dt, t)
    const u = this.flakes.material.uniforms
    u.time.value = t
    u.height.value = height
    u.speed.value = clamp(p.speed / 31)
    this.flakes.geometry.setDrawRange(0, Math.round(mix([384, 2100, 381][route], 0, +reduced)))
  }
}
