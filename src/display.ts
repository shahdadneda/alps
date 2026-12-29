// Pick once at boot, including for landscape. A narrow browser window or
// a secondary touchscreen on a mouse-driven computer stays at full detail.
export const mobile =
  typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse) and (hover: none)').matches

// The first getContext call fixes the options for the lifetime of the canvas.
export const contextOptions = { antialias: !mobile, alpha: false }
// Use the same slow-frame fraction but react sooner on a struggling phone.
export const limits = mobile
  ? { ratio: 1.4, pixels: 650_000, frames: 36, slow: 10 }
  : { ratio: 1.72, pixels: 2_700_000, frames: 120, slow: 34 }
