import * as T from 'three'
import { Shape, type Point } from './shape'
import type { Light } from './light'
import { snow, steel, cedar, timber, wood, glow, lights } from './lodge'
import { fire } from './stroll'
import { random } from './maths'

function chair(a: Shape, x: number, z: number, yaw: number) {
  const at = (u: number, y: number, w: number): Point => [
    x + u * Math.cos(yaw) + w * Math.sin(yaw),
    y,
    z + w * Math.cos(yaw) - u * Math.sin(yaw),
  ]
  for (const k of [-1, 1]) {
    for (const w of [-0.24, 0.24]) a.box(at(0.91 * k, 0.27, w), [0.116, 0.56, 0.119], timber, 0, yaw)
    a.box(at(0.91 * k, 0.695, -0.314), [0.1, 0.868, 0.125], steel, -0.18, yaw)
    a.box(at(0.91 * k, 0.54, 0), [0.12, 0.19, 0.74], cedar, 0, yaw)
    a.box(at(0.91 * k, 0.74, 0.1), [0.147, 0.073, 0.66], wood, 0, yaw)
  }
  for (let j = 0; j < 6; j++) {
    a.box(at(0, 0.46, -0.278 + j * 0.111), [2.21, 0.116, 0.1], wood, 0, yaw)
    if (j < 4) a.box(at(0, 0.614 + j * 0.148, -0.232 - j * 0.027), [2.21, 0.13, 0.099], cedar, -0.18, yaw)
  }
  a.box(at(0, 1.149, -0.339), [2.26, 0.093, 0.178], snow, -0.18, yaw)
  a.box(at(0, 0.538, 0), [1.67, 0.06, 0.55], 0xad3625, 0, yaw)
  for (const k of [-1, 1]) a.box(at(0.722 * k, 0.573, 0), [0.06, 0.016, 0.55], 0xefb569, 0, yaw)
}

export class Hearth extends T.Group {
  private time = { value: 0 }
  constructor(l: Light) {
    super()
    this.position.set(fire.x, 0, fire.z)
    const a = new Shape(true),
      rng = random(245)
    chair(a, 2.24, 0, -Math.PI / 2)
    chair(a, -2.24, 0, Math.PI / 2)
    chair(a, 0, -2.28, 0)
    a.tube([0, -0.3, 0], [0, 0.044, 0], 3.54, 3.51, 0x5d5653, 32)
    // Sandstone pavers laid in concentric courses with a dark mortar joint.
    for (let j = 0; j < 6; j++) {
      const r = 1 + 0.414 * j,
        n = 17 + j * 5
      const v = (theta: number, R: number): Point => [R * Math.cos(theta), 0.048, R * Math.sin(theta)]
      for (let i = 0; i < n; i++) {
        const lo = ((i + 0.024 + j * 0.41) * Math.PI * 2) / n,
          hi = lo + (Math.PI * 1.905) / n
        a.quad(
          v(lo, r),
          v(hi, r),
          v(hi, r + 0.398),
          v(lo, r + 0.398),
          [0x9e9087, 0xb59c8f, 0xae9d8e, 0xa5968c][Math.floor(rng() * 4)],
        )
      }
    }
    a.tube([0, 0.046, 0], [0, 0.38, 0], 1, 0.95, steel, 22)
    for (let i = 0; i < 20; i++) {
      const angle = (i * Math.PI) / 10
      a.box(
        [0.888 * Math.sin(angle), 0.26, 0.888 * Math.cos(angle)],
        [0.26, 0.44, 0.318],
        i % 2 ? 0x76645b : 0x685654,
        0,
        angle,
      )
      a.box(
        [0.895 * Math.sin(angle), 0.492, 0.895 * Math.cos(angle)],
        [0.274, 0.086, 0.399],
        i % 3 ? 0xaa9280 : 0x9b806e,
        0,
        angle,
      )
      if (i % 2)
        a.ball(
          [0.635 * Math.sin(angle), 0.432, 0.635 * Math.cos(angle)],
          [0.14, 0.075, 0.1],
          0xd8460d,
          7,
          4,
        )
    }
    for (let j = 0; j < 8; j++) {
      const t = j * 2.4,
        r = 0.56 + rng() * 0.14
      const p: Point = [r * Math.sin(t), 0.49, r * Math.cos(t)],
        q: Point = [-0.45 * p[0], 0.56 + rng() * 0.21, -0.45 * p[2]]
      a.tube(p, q, 0.117, 0.096, 0x41221c, 8)
      a.tube([p[0] * 1.014, 0.49, p[2] * 1.014], p, 0.086, 0.084, 0x9b5030, 9)
    }
    // Border the nook with lanterns and a strand over the rear bench.
    for (const k of [-1, 1]) {
      const x = k * 2.74
      a.box([x, 1.88, -2.6], [0.146, 3.82, 0.146], timber)
      a.box([x, 3.81, -2.6], [0.21, 0.126, 0.21], snow)
      a.box([x, 1.76, -2.46], [0.26, 0.41, 0.287], glow)
      a.box([x, 1.99, -2.46], [0.33, 0.07, 0.35], steel)
      a.box([x, 1.528, -2.46], [0.31, 0.07, 0.35], steel)
      for (const d of [-1, 1]) a.box([x + d * 0.111, 1.766, -2.32], [0.024, 0.407, 0.034], steel)
    }
    lights(a, [-2.74, 3.64, -2.6], [2.74, 3.64, -2.6], 0.55, 13)
    this.add(a.mesh(l.prop))
    // Slow red coals, overlapping tongues of flame and tiny rising sparks
    // share one draw. The arcs are independent of frame rate and viewpoint.
    const seeds: number[] = []
    for (let i = 0; i < 108; i++)
      seeds.push(rng(), rng(), i < 18 ? -0.4 - rng() * 0.6 : i < 72 ? rng() : 1 + rng())
    const flame = new T.Points(
      new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(seeds, 3)),
      new T.ShaderMaterial({
        uniforms: { time: this.time },
        transparent: true,
        depthWrite: false,
        vertexShader: `
          uniform float time;
          varying vec3 tint;
          varying float alpha,skew;
          void main(){
            float a=position.x*6.283;
            float speed=position.y;
            float id=position.z;
            bool spark=id>=1.;
            bool coal=id<0.;
            float t=fract(time*(spark?.47+.32*speed:1.2+1.15*speed)+a);
            float r=coal?.32+.28*speed:.48*fract(id);
            vec2 centre=r*vec2(cos(a),sin(a));
            float y=.48;
            float size=.32;
            skew=0.;
            if(coal){
              y+=.051;
              size=.37;
              alpha=.61+.24*sin(time*7.4+a*2.);
              tint=vec3(1.,.24,.01);
            } else {
              float q=sin(5.*t+a*12.+time*2.12);
              centre=centre*(1.-.38*t)+vec2(.14*q+.15*cos(time*1.6+t*3.),.09*cos(a*5.+t*4.))*t;
              if(spark){
                y+=.198+t*(.91+1.44*speed);
                centre.x+=t*t*.47;
                size=.016+.014*speed;
                alpha=(1.-t*t)*smoothstep(.05,.32,t);
                tint=vec3(1.,.64+.25*speed,.15);
              } else {
                y+=t*(.53+.54*speed)*(1.-.54*r);
                size=.644*(1.-.74*t);
                skew=q*.19;
                alpha=(1.-t*t)*.85;
                tint=mix(vec3(1.,.96,.5),vec3(1.,.278,.027),smoothstep(.01,.65,t));
              }
            }
            vec4 v=modelViewMatrix*vec4(centre.x,y,centre.y,1.);
            gl_Position=projectionMatrix*v;
            gl_PointSize=clamp(size*1280./max(.33,-v.z),1.4,290.);
            if(-v.z<1.)alpha*=smoothstep(.26,1.,-v.z);
          }`,
        fragmentShader: `
          varying vec3 tint;
          varying float alpha,skew;
          void main(){
            vec2 p=gl_PointCoord-.5;
            p.x+=p.y*skew;
            float eta=length(vec2(p.x*(2.03-p.y*1.61),p.y));
            float glow=1.-smoothstep(.036,.49,eta);
            gl_FragColor=vec4(tint,alpha*glow);
          }`,
      }),
    )
    flame.frustumCulled = false
    flame.renderOrder = 3
    this.add(flame)
  }
  update(t: number) {
    this.time.value = t
  }
}
