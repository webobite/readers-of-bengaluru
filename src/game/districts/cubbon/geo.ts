// Real map → game ground for Cubbon Park (docs/cubbon-park-map-plan.md).
//
// Positions follow the real map at 1:6: one game metre is six real metres. −Z is north, +X is east.
// Buildings are drawn at 1:4 so they still read as themselves next to the people (a real
// 213 m Vidhana Soudha at 1:6 would be shorter than a reader is tall from across the road).

/** The real point that sits at the game's 0, 0 (between the library and the High Court). */
export const ORIGIN = { lat: 12.9755, lng: 77.5945 }
export const MAP_SCALE = 6
export const BUILDING_SCALE = 4

const M_PER_DEG_LAT = 110_600
/** At 12.97° N. */
const M_PER_DEG_LNG = 108_500

/** Latitude/longitude → game x, z. */
export function toGame(lat: number, lng: number): { x: number; z: number } {
  return {
    x: ((lng - ORIGIN.lng) * M_PER_DEG_LNG) / MAP_SCALE,
    z: ((ORIGIN.lat - lat) * M_PER_DEG_LAT) / MAP_SCALE,
  }
}

/** A real size in metres → game metres for a building's footprint. */
export const bld = (metres: number) => metres / BUILDING_SCALE

/**
 * Places with a cited position. Everything else in the district is either placed by the
 * OpenStreetMap trace (map.generated.ts, once the "Trace Cubbon Park map" workflow has run)
 * or is marked APPROX / GAME in layout.ts.
 */
export const CITED = {
  vidhanaSoudha: { lat: 12.9796, lng: 77.5906, src: 'Wikipedia, Vidhana Soudha' },
  ambedkarStation: { lat: 12.979823, lng: 77.592745, src: 'Wikipedia, Dr. B. R. Ambedkar Station, Vidhana Soudha' },
  cubbonParkStation: { lat: 12.981095, lng: 77.59686, src: 'Wikipedia, Cubbon Park metro station' },
  stateCentralLibrary: { lat: 12.9743468, lng: 77.5905724, src: 'latlong.net, State Central Library' },
} as const
