import { clamp, damp, smooth } from './maths'

// Orbit is an offset from the live follow bearing. Drag in world space so
// a turn under a held mouse never steals the view. Release takes the short
// way back to the moving subject, even after several revolutions.
export class Orbit {
  yaw = 0
  tilt = 0
  sensitivity = 1
  private horizontal = 0
  private vertical = 0
  private elapsed = 0
  private duration = 0
  holding = false
  // In boots, keep the chosen view after the pointer is released.
  pinned = false
  get active() {
    return this.holding || this.duration > 0
  }
  grab() {
    this.holding = true
    this.duration = 0
    this.horizontal = this.yaw
    this.vertical = this.tilt
  }
  drag(dx: number, dy: number, width: number, height: number) {
    if (!this.holding) return
    this.horizontal += (dx * Math.PI * this.sensitivity) / clamp(width * 0.44, 205, 625)
    this.vertical = clamp(
      this.vertical + (dy * 1.7 * this.sensitivity) / Math.max(height, 400),
      -0.32,
      0.82,
    )
    // A quick boot-mode drag can start and end between renders. Capture
    // the actual pointer displacement without an inertial tail on release.
    if (this.pinned) {
      this.yaw = this.horizontal
      this.tilt = this.vertical
    }
  }
  release() {
    if (!this.holding) return
    this.holding = false
    this.elapsed = 0
    this.horizontal = this.yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw))
    this.vertical = this.tilt
    if (this.pinned) return
    const angle = Math.hypot(this.horizontal, this.vertical)
    if (angle < 1e-5) this.reset()
    else this.duration = 0.74 + 0.52 * angle
  }
  reset() {
    this.holding = false
    this.duration = this.yaw = this.tilt = this.horizontal = this.vertical = 0
  }
  update(dt: number, followStep = 0, returnSpeed = 2.12) {
    if (this.holding) {
      this.horizontal -= followStep
      this.yaw -= followStep
      // Bound a fast trackpad flick even when several events arrive in one frame.
      const limit = dt * (2.6 + 2.7 * this.sensitivity)
      this.yaw += clamp(damp(this.yaw, this.horizontal, 21, dt) - this.yaw, -limit, limit)
      this.tilt += clamp(damp(this.tilt, this.vertical, 21, dt) - this.tilt, -limit * 0.62, limit * 0.62)
    } else if (this.duration > 0) {
      // Ease a fraction of the *remaining* world-space angle each frame.
      // Adding a saved offset to a moving target would swing past it if
      // the player were already turning toward the held view.
      const previous = 1 - smooth(0.06, this.duration, this.elapsed)
      this.elapsed += dt
      const left = 1 - smooth(0.06, this.duration, this.elapsed)
      const portion = previous > 0 ? 1 - left / previous : 1
      const angle = this.yaw - followStep
      const gap = Math.abs(angle) <= Math.PI ? angle : Math.atan2(Math.sin(angle), Math.cos(angle))
      const step = dt * returnSpeed
      this.yaw = gap - clamp(gap * portion, -step, step)
      this.tilt = this.vertical * left
      if (this.elapsed >= this.duration && Math.abs(this.yaw) < 1e-7) this.reset()
    }
  }
}
