import * as T from 'three'
import { Day } from './day'
import { cableX, dock, floor } from './whistler'
import { Light } from './light'
import { step, type Control } from './skier'
import { Valley } from './valley'
import { PoseBatch } from './pose-batch'
import { Rider } from './rider'
import { Chase } from './camera'
import { Snow } from './snow'
import type { Input } from './input'

export class Game extends Day {
  private renderer: T.WebGLRenderer
  private scene = new T.Scene()
  private light: Light
  private valley: Valley
  private rider: Rider
  private outfit: PoseBatch
  private snow: Snow
  private time = 0
  private accumulator = 0

  private quality = 1
  private frames = 0
  private slow = 0
  chase = new Chase()
  // Only the shadow pass runs at a lower rate near the square. Keep the
  // player, pedestrians, particles and camera moving at display frequency.
  private shadowTime = -Infinity
  private shadowPhase?: Day['phase']
  private shadowAt = new T.Vector2()
  private shadowSeated = false
  private shadowWalking = false

  constructor(canvas: HTMLCanvasElement, range: T.Texture) {
    super()
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false })
    this.renderer.info.autoReset = false
    this.light = new Light(range)
    this.snow = new Snow(this.light)
    this.valley = new Valley(this.mountain, this.light)
    this.rider = new Rider(this.light.rider)
    this.outfit = new PoseBatch(this.rider, [this.rider], this.light.rider, this.rider.face)
    this.scene.add(this.light.sky, this.rider, this.snow, this.valley)
    this.resize()
    this.ready(true)
  }
  resize() {
    const w = innerWidth,
      h = innerHeight
    const scale = Math.min(devicePixelRatio, 1.72, Math.sqrt(2700000 / (w * h))) * this.quality
    this.renderer.setSize(Math.round(w * scale), Math.round(h * scale), false)
    this.chase.resize(w, h)
  }
  private adapt(dt: number) {
    this.frames++
    if (dt > 0.021) this.slow++
    if (this.frames >= 120) {
      // Ignore isolated stutters. Wait for sustained headroom before upscaling.
      if (this.slow > 34 && this.quality > 0.7) {
        this.quality = Math.max(0.68, this.quality - 0.13)
        this.resize()
      } else if (this.slow < 4 && this.quality < 1 && this.frames >= 480) {
        this.quality = Math.min(1, this.quality + 0.065)
        this.resize()
      } else if (this.slow < 4 && this.frames < 480) return
      this.frames = this.slow = 0
    }
  }

  showPosition() {
    const location = this.location
    this.valley.map.draw([], undefined, location)
    return location
  }
  atTable(x: number, y: number) {
    if (this.phase !== 'cafe') return
    const eye = this.chase.eye
    // Intersect the actual table surface after free look, in village space.
    const ray = new T.Vector3((2 * x) / innerWidth - 1, 1 - (2 * y) / innerHeight, 0.5)
      .unproject(eye)
      .sub(eye.position)
    if (ray.y >= 0) return
    const at = eye.position.clone().addScaledVector(ray, (floor + 0.969 - eye.position.y) / ray.y)
    const z = at.z + dock
    if (Math.abs(at.x + 20.49) < 0.365 && Math.abs(z - 0.26) < 0.405) return 'map'
    if (Math.hypot(at.x + 21.04, z - 0.32) < 0.45) return 'cup'
  }
  // Redraw the loaded frame synchronously for a clean photo on browsers
  // that discard the WebGL back buffer. The DOM is never in the picture.
  photograph() {
    this.renderer.render(this.scene, this.chase.eye)
    const link = document.createElement('a')
    link.download = 'Alps-Whistler-evening-' + Date.now() + '.jpg'
    link.href = this.renderer.domElement.toDataURL('image/jpeg', 0.96)
    link.click()
  }
  highlight(index?: number) {
    this.valley.map.draw(this.laps, index)
  }
  get paper() {
    return this.valley.map.g.canvas
  }
  override ready(title = false) {
    super.ready(title)
    this.chase.update(this.player, this.mountain, 0, this.time, true, true)
    this.snow.reset()
    this.accumulator = 0
  }
  override completeRide() {
    const disembark = this.phase === 'ride'
    super.completeRide()
    if (disembark && this.phase === 'plaza') {
      this.accumulator = 0
      this.snow.reset()
      this.chase.update(this.player, this.mountain, 0, this.time, false, true, true)
    }
  }
  override rejoin() {
    if (this.phase !== 'run') return
    super.rejoin()
    this.snow.reset()
    this.chase.update(this.player, this.mountain, 0, this.time, false, true)
  }
  override newDay() {
    super.newDay()
    this.valley.map.draw([])
  }
  override leaveCafe() {
    super.leaveCafe()
    this.snow.reset()
    this.chase.orbit.reset()
    this.chase.update(this.player, this.mountain, 0, this.time, false, !this.player.walking, true)
    this.clock = 2
  }
  advance(dt: number, input: Input) {
    this.adapt(dt)
    this.accumulator += dt
    while (this.accumulator >= step) {
      const before = this.phase
      this.accumulator -= step
      this.tick(input.sample())
      if (this.phase !== before) break
    }
  }
  override tick(input: Control) {
    const before = this.phase
    super.tick(input)
    if (before === 'run' && this.phase === 'arrival') this.valley.map.draw(this.laps)
    if (before === 'run' || before === 'arrival' || before === 'plaza')
      this.snow.tracks.mark(this.player, this.mountain)
  }
  draw(dt: number) {
    const { player: p, renderer, scene, mountain: m, chase, phase } = this
    const idle = phase === 'title' || phase === 'summit'
    const elapsed = idle && chase.reduced ? 0 : dt
    this.time += elapsed
    chase.view(this, this.valley.cable, dt, this.time)
    const hidden = phase === 'ride' || phase === 'done' || phase === 'cafe'
    this.rider.visible = !hidden
    this.snow.tracks.visible = phase !== 'ride'
    if (!hidden) {
      this.rider.pose(p, m, this.time, idle)
      this.outfit.sync()
    }
    const s = phase === 'ride' ? this.trip.position(this.clock) : phase === 'done' ? dock - 37 : p.s
    const x = phase === 'ride' ? cableX(s) + this.trip.lane * 2.45 : phase === 'done' ? 0 : p.x
    const village = phase === 'plaza' || phase === 'cafe'
    const refresh =
      !village ||
      this.shadowPhase !== phase ||
      this.shadowWalking !== p.walking ||
      this.shadowSeated !== !!p.seated ||
      this.time - this.shadowTime >= 1 / 32 ||
      (x - this.shadowAt.x) ** 2 + (s - this.shadowAt.y) ** 2 > 0.16 ** 2
    if (refresh) {
      this.shadowPhase = phase
      this.shadowWalking = p.walking
      this.shadowSeated = !!p.seated
      this.shadowAt.set(x, s)
      this.shadowTime = this.time
    }
    const lightSpace = this.light.aim(
      x,
      hidden ? m.height(x, s) : p.y,
      s,
      this.time,
      !hidden,
      p.seated,
      refresh,
    )
    this.valley.update(this, this.time, renderer.domElement.height, chase.eye, lightSpace)
    this.snow.update(
      p,
      m.route.sky,
      this.time,
      hidden ? 0 : elapsed,
      renderer.domElement.height,
      chase.reduced,
    )
    renderer.info.reset()
    if (refresh) this.light.drawShadows(renderer, scene)
    renderer.render(scene, chase.eye)
  }
}
