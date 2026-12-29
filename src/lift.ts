import { dock, lineTop, mid } from './whistler'

// Each cut follows the cabin at cable speed rather than fast-forwarding
// across the valley. Both sides of the lift use the same station easing.
export interface Journey {
  fromMidstation?: boolean
  lane: -1 | 1
  crossing: number
  approach: number
  duration: number
  position(seconds: number): number
}

function station(t: number, start = 6.1) {
  const u = Math.max(0, t - 1.04)
  return start + (u < 1.2 ? u * u * 3.5 : 8.4 * (u - 0.6))
}

export const uphill: Journey = {
  lane: -1,
  crossing: 4.6,
  approach: 10.1,
  duration: 14,
  position(t) {
    if (t < this.crossing) return dock - station(t)
    if (t < this.approach) return 1720 - (t - this.crossing) * 6.38
    return 29 - (t - this.approach) * 7.23
  },
}

export const downhill: Journey = {
  lane: 1,
  crossing: 3.85,
  approach: 7.9,
  duration: 12.5,
  position(t) {
    if (t < this.crossing) return lineTop + station(t)
    if (t < this.approach) return 1692 + (t - this.crossing) * 6.38
    return dock - station(this.duration - t)
  },
}

// Reuse the destination's arrival exactly, cutting straight from the
// midstation departure to the final approach on that side of the mountain.
function halfTrip(full: Journey): Journey {
  const approach = 4.2
  return {
    fromMidstation: true,
    lane: full.lane,
    crossing: approach,
    approach,
    duration: approach + (full.duration - full.approach),
    position(t) {
      if (t < approach) return mid.s + full.lane * station(t, mid.halfLength - 0.32)
      return full.position(full.approach + (t - approach))
    },
  }
}
export const fromMidstation = { summit: halfTrip(uphill), village: halfTrip(downhill) }
