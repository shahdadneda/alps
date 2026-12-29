import * as T from 'three'
import { Lamps } from './lamps'
import { Terrain } from './terrain'
import { Forest } from './forest'
import { Landmarks } from './landmarks'
import { Air } from './air'
import { Shape, type Point } from './shape'
import { random } from './maths'
import { Mountain } from './mountain'
import { Whistler, end, returnViews, signS, starts } from './whistler'
import { mobile } from './display'
import { Gondola } from './gondola'
import { roundhouse, summitRidge, steel, timber, snow } from './lodge'
import { Cartography, sign, honey, moss, navy } from './signs'
import { Village } from './village'
import { Locals } from './locals'
import { Carvers, Lookouts } from './people'
import type { Day } from './day'
import type { Light } from './light'

function rock(seed: number) {
  const sh = new Shape(),
    rand = random(seed)
  const h = 0.36 + rand() * 0.53
  const a: Point[] = [],
    b: Point[] = [],
    c: Point[] = [],
    d: Point[] = []
  for (let i = 0; i < 8; i++) {
    const theta = i * 0.785398
    const x = Math.cos(theta) * (0.88 + rand() * 0.32),
      z = Math.sin(theta) * (0.64 + rand() * 0.33)
    const top = h * (0.9 + rand() * 0.16) + x * 0.11
    a.push([x, -0.69, z])
    b.push([x * 0.89, top * 0.38, z * 0.91])
    c.push([x * 0.91, top * 0.47, z * 0.95])
    d.push([x * 0.51 - 0.08, top, z * 0.58])
  }
  return sh.band(a, b, 0x425268).band(b, c, 0x697286).band(c, d, 0xd5e0ed).cap(d, true, 0xf3f7fc).geo()
}

function finish(m: Mountain, light: Light) {
  const sh = new Shape()
  const end = m.route.length
  const height = m.height(0, end) + 4.7
  for (const k of [-1, 1]) {
    const x = k * 10,
      y = m.height(x, end)
    sh.tube([x, y - 0.61, -end], [x, height + 0.44, -end], 0.124, 0.119, 0x5a3930)
    sh.tube([x, y + 0.81, -end], [x, height - 0.04, -end], 0.139, 0.13, 0xe64324)
    sh.ball([x, height + 0.4, -end], [0.19, 0.17, 0.19], 0xfaf9f2)
    // A pair of split-rail fences along the run-out.
    for (let i = 0; i < 7; i++) {
      const s = end - 17 + i * 3
      const a = k * (12 + i * 0.19),
        b = k * (12 + (i + 1) * 0.19)
      const h = m.height(a, s),
        H = m.height(b, s + 3)
      sh.box([a, h + 0.53, -s], [0.19, 1.4, 0.2], 0x704331)
      sh.box([a, h + 1.23, -s], [0.22, 0.112, 0.23], 0xf4f9fa)
      if (i < 6) {
        for (const j of [0.49, 0.95, 1.015])
          sh.tube([a, h + j, -s], [b, H + j, -s - 3], 0.086, 0.086, j > 1 ? 0xf4f8ff : 0x8a583c, 6)
      }
    }
  }
  const line = (x: number) => height - 0.65 * (1 - (x * x) / 100)
  for (let i = 0; i < 24; i++) {
    const a = -10 + (20 * i) / 24,
      b = a + 20 / 24
    sh.tube([a, line(a), -end], [b, line(b), -end], 0.026, 0.026, 0x33384b, 4)
    sh.tri(
      [a + 0.03, line(a), -end],
      [(a + b) / 2, line(a) - 0.82, -end + 0.21],
      [b - 0.03, line(b), -end],
      i % 2 ? 0xffda8a : 0xff4223,
    )
    sh.tri(
      [b - 0.03, line(b), -end],
      [(a + b) / 2, line(a) - 0.82, -end + 0.21],
      [a + 0.03, line(a), -end],
      i % 2 ? 0xffda8a : 0xff4223,
    )
  }
  return sh.mesh(light.prop)
}
function marker(color = 0xf64722) {
  return new Shape()
    .tube([0, -0.25, 0], [0, 1.98, 0], 0.052, 0.047, 0x563933)
    .tube([0, 1.33, 0], [0, 2.04, 0], 0.06, 0.061, 0xff552e)
    .tube([0, 1.62, 0], [0, 1.78, 0], 0.063, 0.063, 0xfff8d4)
    .box([0.28, 1.8, 0], [0.56, 0.34, 0.032], color)
    .geo()
}

function trailSigns(l: Light, m: Whistler) {
  const groups: T.Group[] = []
  function pole(s: number, offset: number, label: string, second = '', slow = false) {
    const g = new T.Group(),
      x = m.line(s) + offset,
      y = m.height(x, s)
    g.position.set(x, y, -s)
    const a = new Shape()
    const w = slow ? 4.6 : 6.63
    for (const k of [-1, 1])
      a.box([k * (w / 2 - 0.63), 1.61, 0], [0.227, 4.45, 0.243], slow ? 0xd66621 : timber)
    a.box([0, second ? 2.35 : 2.92, 0], [w + 0.125, second ? 2.47 : 1.36, 0.275], steel)
    a.box([0, 3.68, 0], [w + 0.22, 0.186, 0.412], snow)
    sign(g, label, 0, 2.945, 0.192, w, 1.166, slow ? honey : moss, slow ? navy : '#fffbe9')
    if (second) sign(g, second, 0, 1.785, 0.192, w, 1.107, '#205687')
    g.add(a.mesh(l.prop))
    groups.push(g)
  }
  pole(-92, -11.2, 'Roundhouse', 'Village    ↑')
  pole(113, -18, 'Village   ↗', 'Whiskey Jack')
  pole(1185, 19, '←   Village', 'Expressway')
  pole(1548, 16.65, 'Midstation', 'Gondola   115 m')
  pole(1680, 23.9, 'Village   ↑', 'Fir Glade   ↗')
  pole(signS, 15.1, '↖   Village', 'Fir Glade   ↗')
  pole(2270, -17, 'Village   ↗')
  pole(2499, 20, 'Village   ↑', 'Lower Olympic')
  pole(3194, 18, 'SLOW', '', true)
  pole(3194, -18, 'SLOW', '', true)
  // The bent cedar stands at the head of the tree island.
  const trunk = new Shape(),
    x = m.line(signS + 6) + 16,
    s = signS + 6
  const h = m.height(x, s)
  const rng = random(739)
  const joint = (t: number): Point => [x + 3.71 * t * t, h + 13.3 * t, -s]
  for (let j = 0; j < 16; j++) {
    const t = j / 16,
      P = joint(t)
    trunk.tube(P, joint(t + 0.0625), 0.396 * (1 - t) + 0.08, 0.348 * (1 - t) + 0.06, timber)
    if (j < 3) continue
    for (let k = 0; k < 9; k++) {
      const angle = k * 0.698 + j * 0.77,
        rad = (1 - t) * 3.76 * (0.79 + rng() * 0.25)
      const end: Point = [
        P[0] + Math.cos(angle) * rad,
        P[1] - 0.44 - rng() * 0.37,
        P[2] + Math.sin(angle) * rad,
      ]
      trunk.tube(P, end, 0.697 * (1 - t), 0.144, 0x194235, 6)
      trunk.tube(
        [P[0], P[1] + 0.31, P[2]],
        [end[0], end[1] + 0.18, end[2]],
        0.51 * (1 - t) + 0.03,
        0.089,
        snow,
        6,
      )
    }
  }
  const tree = new T.Group()
  tree.add(trunk.mesh(l.prop))
  return { groups, tree }
}

export class Valley extends T.Group {
  readonly map: Cartography
  readonly cable: Gondola
  private forest: Forest
  private places: Landmarks
  private carvers: Carvers
  private lookouts: Lookouts
  private locals: Locals
  private lamps: Lamps
  private air: Air
  private strip: Terrain
  private village: Village
  private ridge: T.Group
  private lodge: T.Group
  private signs: T.Group[]
  private accessories = new T.Group()
  constructor(m: Whistler, l: Light) {
    super()
    this.map = new Cartography(m)
    this.cable = new Gondola(m, l)
    // Retain the Roundhouse, glade and plaza sightlines for instant cuts.
    // On phones build the first view directly. The lift views can use the
    // existing incremental preparation instead of blocking the title.
    this.strip = new Terrain(m, l.ground, returnViews, mobile ? starts.midstation.s : 0)
    this.air = new Air(m, l.dusk)
    this.forest = new Forest(m, l.tree)
    this.places = new Landmarks(m, l)
    this.add(this.places)
    this.lodge = roundhouse(l, m)
    this.ridge = summitRidge(l, m)
    this.carvers = new Carvers(l, m)
    this.locals = new Locals(m, l)
    this.lookouts = new Lookouts(m, l)
    this.add(this.carvers, this.locals, this.lookouts)
    this.village = new Village(l, m, this.map)
    const { groups, tree } = trailSigns(l, m)
    this.signs = groups
    this.add(
      this.lodge,
      this.ridge,
      this.village,
      tree,
      ...groups,
      this.cable,
      this.strip,
      this.air,
      this.forest,
      finish(m, l),
      this.accessories,
    )
    const post = marker(),
      second = marker(0x1368ad),
      stones = [rock(3), rock(10), rock(5)]
    for (const flag of [post, second]) flag.userData.bulbs = [[0, 2.07, 0, 4]]
    const batches = new Map<string, T.Matrix4[]>()
    const mat = new T.Matrix4(),
      v = new T.Vector3()
    for (const p of m.props) {
      if (p.type === 'rock') {
        const key = (Math.floor(p.spin * 4) % 3) + '-' + Math.floor(p.s / 95)
        if (!batches.has(key)) batches.set(key, [])
        mat.makeRotationY(p.spin).scale(v.setScalar(p.size)).setPosition(p.x, p.y, -p.s)
        batches.get(key)!.push(mat.clone())
      } else if (p.type === 'pole') {
        const mesh = new T.Mesh(p.spin === 2 ? second : post, l.prop)
        if (p.s < 1050) mesh.scale.set(1.64, 1.42, 1.4)
        mesh.position.set(p.x, p.y, -p.s)
        mesh.rotation.y = p.spin > 0 ? 0 : Math.PI
        mesh.layers.enable(1)
        this.accessories.add(mesh)
      }
    }
    for (const [key, transforms] of batches) {
      const mesh = new T.InstancedMesh(stones[+key[0]], l.prop, transforms.length)
      const z = transforms[0].elements[14]
      mesh.position.z = z
      transforms.forEach((a, i) => {
        a.elements[14] -= z
        mesh.setMatrixAt(i, a)
      })
      mesh.layers.enable(1)
      this.accessories.add(mesh)
    }
    this.lamps = new Lamps(this, l)
    this.add(this.lamps)
  }
  update(day: Day, t: number, pixels: number, cam: T.PerspectiveCamera, lightSpace: T.Matrix4) {
    const { phase, subject: p } = day
    const s = phase === 'ride' ? day.trip.position(day.clock) : phase === 'done' ? end + 73 : p.s
    const around = s > end - 70 || phase === 'ride' || phase === 'station' || s < 32
    this.places.focus(s)
    this.strip.move(s, around)
    cam.updateMatrixWorld()
    this.strip.cull(cam)
    this.forest.move(cam, lightSpace)
    this.cable.tick(day, t, s, this.forest.passes)
    this.air.update(t, pixels)
    this.lamps.update(pixels)
    this.lodge.visible = s < 460
    this.ridge.visible = s < 75
    this.village.update(day, t, s, cam, this.forest.passes)
    this.carvers.update(day)
    this.lookouts.update(s, t)
    this.locals.update(day, t, pixels, this.forest.passes)
    for (const sign of this.signs) sign.visible = Math.abs(-sign.position.z - s) < 185
    for (const mesh of this.accessories.children)
      mesh.visible = Math.abs(-mesh.position.z - s) < (around ? 480 : 352)
  }
}
