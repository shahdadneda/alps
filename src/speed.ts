// This is an intentionally compressed resort speedometer, not a conversion
// for physics. Keep ordinary carves around 45–60 and the full tuck below
// 100. Use the same scale in the HUD, lap history and end-of-day summary.
export function skiSpeed(speed: number) {
  return Math.round(Math.min(100, Math.max(0, speed) * 2.5))
}
export function snowTime(seconds: number) {
  const total = Math.max(0, Math.round(seconds))
  const minutes = Math.floor(total / 60),
    remainder = total % 60
  const parts = []
  if (minutes) parts.push(minutes + (minutes === 1 ? ' minute' : ' minutes'))
  if (remainder || !minutes) parts.push(remainder + (remainder === 1 ? ' second' : ' seconds'))
  return parts.join(' ') + ' on snow'
}
