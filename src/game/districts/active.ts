import type { AABB } from '../layout'
import type { DistrictId } from './registry'
import { boundsOf } from '@shared/net/config'

// The currently loaded district. Collision, routing, footsteps, landmarks and
// people all read from here, so only one district exists at a time.

export type Surface = 'asphalt' | 'pavers' | 'grass' | 'kota'
export type Pose = { x: number; z: number; face: number }
export type Spot = { label: string; blurb: string; slots: [number, number, number][] }
export type PlaceKind = 'read' | 'meet' | 'sight' | 'metro'
/** A meeting point you can jump straight to from the places list (G). */
export type Place = Pose & { id: string; label: string; blurb: string; kind: PlaceKind }

export type DistrictDef = {
  id: DistrictId
  colliders: AABB[]
  ground: (x: number, z: number) => number
  surface: (x: number, z: number) => Surface
  /** `library` links a landmark to a real library (game/libraries/data.ts): walking up shows its card. */
  landmarks: { x: number; z: number; r: number; label: string; library?: string }[]
  /** Fallback HUD sub-label when you're not near a landmark. */
  area: string
  /** Where you appear when you enter the game in this district. */
  spawn: Pose
  /** The portal ring (centre, facing) and where travellers step out of it. */
  portal: Pose
  arrival: Pose
  /** Spots people choose to hang out at (onboarding) — keyed by id. */
  spots: Record<string, Spot>
  /** Café-break spots for wandering residents. */
  breaks: Pose[]
  /** Positions birds sing from. */
  trees: { x: number; z: number }[]
  /** The radio the music leaks from while exploring (or none). */
  radio: [number, number, number] | null
  /** Camera orbit centre for the intro screen. */
  orbit: [number, number, number]
  /** Meeting points for the places list; none means the list shows the district has none yet. */
  places?: Place[]
  /**
   * Mapped walkways (footpaths and pavements) that people out for a walk keep to, as a network:
   * points with the pieces leaving each one. Without it they cross open ground (nav.ts).
   */
  walkways?: { nodes: { x: number; z: number; out: number[] }[]; edges: { a: number; b: number; len: number }[] }
  /** Draws the corner map's picture of the whole district, north up, into a size × size square. */
  minimap?: (ctx: CanvasRenderingContext2D, size: number) => void
}

const registry = new Map<DistrictId, DistrictDef>()
export const registerDistrict = (d: DistrictDef) => registry.set(d.id, d)
export const getDistrict = (id: DistrictId) => registry.get(id)!

export const active = { def: null as unknown as DistrictDef }

/** Half-size of the loaded district (shared/net/config.ts DISTRICT_BOUNDS). */
export const activeBounds = () => boundsOf(active.def?.id ?? '')

const listeners = new Set<(d: DistrictDef) => void>()
export const onDistrictChange = (fn: (d: DistrictDef) => void) => (listeners.add(fn), () => listeners.delete(fn))

export function activateDistrict(id: DistrictId) {
  const d = registry.get(id)
  if (!d || active.def === d) return
  active.def = d
  listeners.forEach((fn) => fn(d))
}
