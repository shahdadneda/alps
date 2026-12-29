import * as T from 'three'
import { cableX, end, gates, lips, mid, peak, type Whistler } from './whistler'
import type { Day, Lap } from './day'
import { random, smooth } from './maths'
export const navy = '#132f42',
  moss = '#146553',
  red = '#c53b22',
  honey = '#ffcd59'
function sheet(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d')!
}
export function texture(c: HTMLCanvasElement) {
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
export function panel(
  parent: T.Object3D,
  map: T.Texture,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  ry = 0,
  rx = 0,
) {
  const face = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      alphaTest: 0.06,
      polygonOffset: true,
      polygonOffsetUnits: -2,
      polygonOffsetFactor: -0.75,
      toneMapped: false,
    }),
  )
  face.position.set(x, y, z)
  face.rotation.set(rx, ry, 0, 'YXZ')
  // Text and maps are transparent planes, separate from their timber props.
  // Fade the face as the camera passes through a sign on the way to the rider.
  const eye = new T.Vector3(),
    target = new T.Vector3(),
    crossing = new T.Vector3()
  face.onBeforeRender = (_r, _s, cam) => {
    const p = cam.userData.subject
    if (parent.userData.coverage) {
      face.material.opacity = parent.userData.coverage.value
      return
    }
    face.material.opacity = 1
    if (!p || Math.abs(face.matrixWorld.elements[14] + p.s) > 14) return
    face.worldToLocal(eye.copy(cam.position))
    face.worldToLocal(target.set(p.x, p.y + 0.92, -p.s))
    if (eye.z < 0 || target.z > 0.13 || eye.z <= target.z) return
    const u = eye.z / (eye.z - target.z)
    crossing.lerpVectors(eye, target, u)
    const around = Math.hypot(
      Math.max(0, Math.abs(crossing.x) - w * 0.5),
      Math.max(0, Math.abs(crossing.y) - h * 0.5),
    )
    face.material.opacity = Math.max(smooth(0.64, 1.45, around), smooth(-0.4, 0.13, target.z))
  }
  face.renderOrder = 1
  parent.add(face)
  return face
}
export function lettering(label: string, w: number, h: number, fill = navy, ink = '#fffaf0', bold = 800) {
  const g = sheet(Math.min(1536, Math.round((160 * w) / h)), 160)
  const W = g.canvas.width,
    H = 160
  if (fill !== '') {
    g.fillStyle = fill
    g.fillRect(0, 0, W, H)
    g.strokeStyle = ink + '80'
    g.lineWidth = 3
    g.strokeRect(7, 7, W - 14, H - 14)
  }
  g.fillStyle = ink
  g.font = bold + ' ' + (fill ? 92 : 116) + 'px Jakarta,Arial,sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(label, W / 2, H * 0.49, W - (fill ? 58 : 10))
  return texture(g.canvas)
}
export function sign(
  parent: T.Object3D,
  label: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  fill = navy,
  ink = '#fffaf0',
  ry = 0,
) {
  return panel(parent, lettering(label, w, h, fill, ink), x, y, z, w, h, ry)
}

export class Cartography {
  readonly g = sheet(1000, 1260)
  readonly map = texture(this.g.canvas)
  constructor(private mountain: Whistler) {
    this.draw([])
  }
  draw(laps: Lap[], selected = laps.length - 1, live?: Day['location']) {
    const g = this.g,
      m = this.mountain,
      r = random(7)
    const X = (x: number) => 491 + x * 2.73
    const Y = (s: number) => 146 + ((s - peak) / (end - peak)) * 959
    g.fillStyle = '#fff6dc'
    g.fillRect(0, 0, 1000, 1260)
    g.save()
    g.beginPath()
    g.rect(17, 17, 966, 1226)
    g.clip()
    g.fillStyle = '#dfedee'
    g.fillRect(0, 0, 1000, 1260)
    for (let j = 0; j < 10; j++) {
      g.beginPath()
      g.moveTo(0, 1400)
      for (let x = 0; x <= 1010; x += 10)
        g.lineTo(
          x,
          125 + j * 130 + 51 * Math.cos(x * 0.009 + j * 2) + 31 * Math.sin(x * 0.016 - j) + 6 * r(),
        )
      g.lineTo(1000, 1400)
      g.fillStyle = ['#b1ccd5', '#bcd6dc', '#cbe2e5', '#d4e7e8'][j % 4]
      g.fill()
      g.strokeStyle = '#f6f5e5'
      g.lineWidth = 2
      g.stroke()
    }
    for (let i = 0; i < 1370; i++) {
      const x = r() * 400 - 200,
        s = r() * end,
        d = x - m.line(s)
      if (Math.abs(d) < m.width(s) + 4 || Math.abs(d - m.branch(s)) < 14 || Math.abs(x - cableX(s)) < 7)
        continue
      const h = 11 + r() * 24,
        a = X(x),
        b = Y(s)
      g.fillStyle = ['#396974', '#477f80', '#6b9290', '#7da296'][i % 4]
      g.beginPath()
      g.moveTo(a, b - h)
      g.lineTo(a - h * 0.37, b)
      g.lineTo(a + h * 0.37, b)
      g.fill()
    }
    const line = (points: number[][], color: string, w: number) => {
      g.beginPath()
      points.forEach(([x, s]) => g.lineTo(X(x), Y(s)))
      g.strokeStyle = color
      g.lineWidth = w
      g.lineJoin = 'round'
      g.lineCap = 'round'
      g.stroke()
    }
    const points: number[][] = [],
      branch: number[][] = []
    for (let s = peak; s <= end; s += 10) {
      const x = m.line(s)
      points.push([x, s])
      if (s >= 1660 && s <= 2215) branch.push([x + m.branch(s), s])
    }
    line(points, '#f8fbf6', 65)
    line(branch, '#f8fbf6', 36)
    g.setLineDash([7, 9])
    line(
      [
        [cableX(peak), peak],
        [27, end],
      ],
      navy,
      6,
    )
    g.setLineDash([])
    line(points, moss, 12)
    line(branch, '#26739c', 11)
    if (live) line(live.track, '#e6461e', 10)
    const focus = laps[selected]
    for (const lap of laps.slice(-12)) if (lap !== focus) line(lap.track, '#cd73468c', 4)
    if (focus) line(focus.track, '#f44822', 9)
    g.canvas.setAttribute(
      'aria-label',
      live
        ? 'Whistler trail map, you are on ' + live.section + ', ' + live.progress + '% down'
        : focus
          ? 'Whistler trail map, run ' + (selected + 1) + ' via ' + focus.name
          : 'Whistler trail map',
    )
    g.canvas.setAttribute('role', 'img')
    function text(
      str: string,
      x: number,
      y: number,
      size: number,
      align: CanvasTextAlign = 'left',
      c = navy,
    ) {
      g.font = '800 ' + size + 'px Jakarta,Arial,sans-serif'
      g.lineWidth = 9
      g.strokeStyle = '#edf3eb'
      g.fillStyle = c
      g.textAlign = align
      g.strokeText(str, x, y)
      g.fillText(str, x, y)
    }
    for (const s of [peak, 0, end]) {
      g.beginPath()
      g.arc(X(0), Y(s), 16, 0, 2 * Math.PI)
      g.fillStyle = navy
      g.fill()
      g.strokeStyle = '#fff'
      g.lineWidth = 6
      g.stroke()
    }
    text('WHISTLER', 48, 92, 56)
    text('2,000 m', 953, 86, 33, 'right')
    text('Summit', X(0) + 76, Y(peak) + 11, 39)
    text('Roundhouse', X(0) - 34, Y(0) + 10, 39, 'right')
    text('Whiskey Jack', 317, Y(540), 36, 'right')
    text('Expressway', 336, Y(1450), 35, 'right')
    text('Fir Glade', 620, Y(1930), 38, 'left', '#1a6087')
    text('Lower Olympic', 387, Y(2560), 36, 'right')
    // Keep station icons just off the run so the live marker stays legible.
    function cabin(x: number, y: number) {
      g.save()
      g.translate(x, y)
      g.beginPath()
      g.moveTo(-23, -20)
      g.lineTo(23, -29)
      g.moveTo(0, -24)
      g.lineTo(0, -12)
      g.strokeStyle = navy
      g.lineWidth = 5
      g.stroke()
      g.beginPath()
      g.roundRect(-19, -13, 38, 33, 7)
      g.fillStyle = red
      g.fill()
      g.strokeStyle = '#fffdf4'
      g.lineWidth = 3
      g.stroke()
      g.fillStyle = navy
      g.fillRect(-15, -7, 13, 16)
      g.fillRect(2, -7, 13, 16)
      g.restore()
    }
    const stop = Y(mid.s)
    line(
      [
        [cableX(mid.s), mid.s],
        [38, mid.s],
      ],
      navy,
      5,
    )
    cabin(609, stop)
    text('Midstation', 642, stop + 11, 36, 'left', red)
    cabin(609, Y(2865) - 14)
    text('Village Gondola', 642, Y(2865), 34)
    text('Skier’s Plaza', X(0), Y(end) + 83, 41, 'center')
    text('675 m', 950, 1190, 31, 'right')
    // Match the amber takeoff feathers on the mountain.
    for (const [s, offset] of lips) {
      const x = X(m.line(s) + offset),
        y = Y(s)
      g.beginPath()
      g.moveTo(x - 11, y + 7)
      g.lineTo(x, y - 7)
      g.lineTo(x + 11, y + 7)
      g.strokeStyle = navy
      g.lineWidth = 12
      g.stroke()
      g.strokeStyle = '#ffbd32'
      g.lineWidth = 7
      g.stroke()
    }
    const start = live?.firstGate ?? focus?.firstGate ?? 0
    const passed = live?.gates ?? focus?.gates
    for (const [i, gate] of gates.entries()) {
      const x = X(m.line(gate.s) + gate.offset),
        y = Y(gate.s)
      g.beginPath()
      g.arc(x, y, 7.6, 0, Math.PI * 2)
      g.fillStyle = passed?.[i - start] ? '#e6461e' : passed?.[i - start] === false ? '#799098' : '#fff8de'
      g.fill()
      g.strokeStyle = passed?.[i - start] ? '#fffdf6' : navy
      g.lineWidth = 3.5
      g.stroke()
    }
    if (live) {
      const x = X(live.x),
        y = Y(live.s)
      // Keep the pin on top, including at the fork and the summit.
      for (const [r, colour] of [
        [37, '#eb491d40'],
        [25, navy],
        [21, '#fffdf6'],
        [14, '#f44513'],
      ] as const) {
        g.fillStyle = colour
        g.beginPath()
        g.arc(x, y, r, 0, Math.PI * 2)
        g.fill()
      }
      g.fillStyle = '#f44513'
      g.beginPath()
      g.arc(71, 1179, 13, 0, Math.PI * 2)
      g.fill()
      text('You', 99, 1192, 36)
    }
    if (laps.length) {
      g.fillStyle = '#f44822'
      g.fillRect(56, 1177, 49, 9)
      text(laps.length > 1 ? 'Run ' + (selected + 1) : 'Last run', 115, 1191, 29)
    }
    g.restore()
    this.map.needsUpdate = true
  }
}
