import { dock, lodgeLift, mid, peak, type Start } from './whistler'

// Each cut follows the cabin at cable speed rather than fast-forwarding
// across the valley. Both sides of the lift use the same station easing.
export interface Journey {
  destination: Start | 'village'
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
  destination: 'roundhouse',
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
  destination: 'village',
  lane: 1,
  crossing: 3.85,
  approach: 7.9,
  duration: 12.5,
  position(t) {
    if (t < this.crossing) return lodgeLift + station(t)
    if (t < this.approach) return 1692 + (t - this.crossing) * 6.38
    return dock - station(this.duration - t)
  },
}

// Cabins for the peak continue above Roundhouse. Only the final approach
// differs, so the same cabin, crossing and cuts work for both destinations.
const summit: Journey = {
  ...uphill,
  destination: 'summit',
  position(t) {
    return uphill.position(t) + (t < this.approach ? 0 : peak)
  },
}

const midstation: Journey = {
  destination: 'midstation',
  lane: -1,
  crossing: uphill.crossing,
  approach: uphill.crossing,
  duration: uphill.crossing + 4.2,
  position(t) {
    return t < this.approach
      ? uphill.position(t)
      : mid.s + station(this.duration - t, mid.halfLength - 0.32)
  },
}
export const fromVillage = { summit, roundhouse: uphill, midstation }

// Reuse the destination's arrival exactly, cutting straight from the
// midstation departure to the final approach on that side of the mountain.
function halfTrip(full: Journey): Journey {
  const approach = 4.2
  return {
    destination: full.destination,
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
export const fromMidstation = { summit: halfTrip(summit), village: halfTrip(downhill) }
