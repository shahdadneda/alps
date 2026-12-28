import { clamp } from './maths'
import type { Control } from './skier'
import type { Chase } from './camera'

// The view is independent of the character. Repeated and diagonal
// presses all use the same screen axes until the player pans.
export class WalkFrame {
  private lastW = -Infinity
  private twice = false
  pressW(time: number) {
    this.twice = time - this.lastW <= 310
    this.lastW = this.twice ? -Infinity : time
  }
  releaseW() {
    this.twice = false
  }
  reset() {
    this.lastW = -Infinity
    this.twice = false
  }
  apply(control: Control, bearing: number, shift: boolean) {
    control.look = bearing
    control.fast = shift || this.twice
  }
}

export class Input {
  private keys = new Set<string>()
  private drag?: { x: number; y: number; id: number; start: number; moved: boolean }
  private looking?: { id: number; x: number; y: number; movement: number }
  private across = 0
  private down = 0
  private jump = false
  private walking = new WalkFrame()
  constructor(
    private canvas: HTMLCanvasElement,
    active: () => boolean,
    private chase: Chase,
    private onFoot: () => boolean,
    lookOnly: () => boolean = () => false,
    tap?: (x: number, y: number) => void,
  ) {
    const { orbit } = chase
    addEventListener('keyup', (e) => {
      this.keys.delete(e.code)
      if (e.code === 'KeyW') this.walking.releaseW()
    })
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (!active() || e.metaKey || e.ctrlKey || e.deltaY === 0) return
        e.preventDefault()
        const scale = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? canvas.clientHeight : 1
        chase.scroll(e.deltaY * scale)
      },
      { passive: false },
    )
    canvas.addEventListener('pointerdown', (e) => {
      if (!active() || (e.button !== 0 && e.button !== 2)) return
      e.preventDefault()
      canvas.focus({ preventScroll: true })
      const mouse = e.pointerType !== 'touch'
      const look = lookOnly() || (mouse ? onFoot() || !e.shiftKey || e.button === 2 : !!this.drag)
      if (look) {
        if (this.looking) return
        this.looking = { x: e.clientX, y: e.clientY, id: e.pointerId, movement: 0 }
        if (this.drag) this.drag.moved = true
        canvas.setPointerCapture(e.pointerId)
        canvas.classList.add('looking')
        orbit.grab()
        return
      }
      if (this.drag) return
      this.drag = { x: e.clientX, y: e.clientY, id: e.pointerId, start: performance.now(), moved: false }
      canvas.setPointerCapture(e.pointerId)
    })
    canvas.addEventListener('pointermove', (e) => {
      const look = this.looking
      if (look && look.id === e.pointerId) {
        look.movement += Math.hypot(e.clientX - look.x, e.clientY - look.y)
        orbit.drag(e.clientX - look.x, e.clientY - look.y, canvas.clientWidth, canvas.clientHeight)
        look.x = e.clientX
        look.y = e.clientY
        return
      }
      if (this.drag?.id !== e.pointerId) return
      const dx = e.clientX - this.drag.x,
        dy = e.clientY - this.drag.y
      const range = clamp(innerWidth * 0.16, 60, 146)
      if (Math.hypot(dx, dy) > 8) this.drag.moved = true
      this.across = clamp(dx / range, -1, 1)
      this.down = clamp((dy - Math.sign(dy) * Math.min(14, Math.abs(dy))) / 83, -1, 1)
    })
    const end = (e: PointerEvent) => {
      if (this.looking?.id === e.pointerId) {
        const select = e.type === 'pointerup' && this.looking.movement < 7
        this.releaseLook()
        if (select && lookOnly()) tap?.(e.clientX, e.clientY)
      }
      if (this.drag?.id !== e.pointerId) return
      if (e.type === 'pointerup' && !this.drag.moved && performance.now() - this.drag.start < 340)
        this.jump = true
      this.release()
    }
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      canvas.addEventListener(type, end)
    canvas.addEventListener('contextmenu', (e) => e.preventDefault())
  }
  private release() {
    this.across = this.down = 0
    this.drag = undefined
  }
  private releaseLook() {
    this.chase.orbit.release()
    this.canvas.classList.remove('looking')
    this.looking = undefined
  }
  clear(keepLook = false) {
    if (!keepLook) this.releaseLook()
    this.keys.clear()
    this.walking.reset()
    this.release()
    this.jump = false
  }
  press(key: string) {
    if (key === 'KeyW' && this.onFoot() && !this.keys.has(key)) this.walking.pressW(performance.now())
    this.keys.add(key)
    if (key === 'Space') this.jump = true
  }
  sample(): Control {
    const on = (a: string, b: string) => Number(this.keys.has(a) || this.keys.has(b))
    const turn = clamp(on('ArrowRight', 'KeyD') - on('ArrowLeft', 'KeyA') + this.across, -1, 1)
    const brake = clamp(on('ArrowDown', 'KeyS') + Math.max(0, this.down))
    const walking = this.onFoot()
    const tuck = clamp(on('ArrowUp', 'KeyW') - Math.min(0, this.down)) * (walking ? 1 : 1 - brake)
    const jump = this.jump
    this.jump = false
    const control = { turn, tuck, brake, jump }
    if (walking) this.walking.apply(control, this.chase.walkBearing, !!on('ShiftLeft', 'ShiftRight'))
    return control
  }
}
