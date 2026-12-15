import { type AABB } from '../../layout'
import { portalColliders } from '../koramangala'
import { bld } from './geo'
import { GNEISS, LANDMARK_IDS, MARUT, STATUE_LOOKS, isMemorialBench } from './landmarks'
import {
  BANDSTAND_OUTLINE,
  CHILDRENS_OUTLINE,
  G,
  HALF,
  HC_OUTLINE,
  LIMIT,
  POINTS,
  SCL_OUTLINE,
  STATIONS,
  TRACED,
  VS_OUTLINE,
  centroid,
  groundAt,
  inPark,
  inRing,
  minRect,
  nearestRoad,
  pointNamed,
  stationOf,
  type Station,
  type TracedArea,
  type TracedPoint,
  type XZ,
} from './map'
import { insideOf, lookOf, worshipAreaIsBuilding, type Look } from './buildings'
import { footY, riseUnder } from './terrain'

// Cubbon Park on the real map, at 1:6. −Z is north, +X is east.
//
// Everything that has a real place comes from the OpenStreetMap trace (map.ts): the park's
// outline, every road and path, every building, statue, fountain, metro entrance and mapped tree.
// On top of that:
//   HAND-BUILT  Vidhana Soudha, the State Central Library, the Children's Library, the
//               bandstand, Mark Cubbon's statue and the metro canopies are detailed models,
//               standing where the trace puts them and turned the way it says.
//   APPROX      the Tejas has no mapped position, so it stands beside the station exit named for HAL.
//   GAME        the book stalls, the reading lawn, the bamboo grove, the benches, the portal
//               and the extra park trees are this game's own; they go where the map has room.

export type Rect = [x0: number, x1: number, z0: number, z1: number]
export const inBox = (x: number, z: number, [x0, x1, z0, z1]: Rect) => x > x0 && x < x1 && z > z0 && z < z1
const PI = Math.PI

// --- colliders -------------------------------------------------------------------------------------

export const cubbonColliders: AABB[] = []
const box = (x0: number, x1: number, z0: number, z1: number, y0 = 0, y1 = 30) =>
  cubbonColliders.push({ min: [Math.min(x0, x1), y0, Math.min(z0, z1)], max: [Math.max(x0, x1), y1, Math.max(z0, z1)] })
const disc = (x: number, z: number, r: number, h = 4) => box(x - r, x + r, z - r, z + r, 0, h)

/**
 * A turned shape as a row of axis-aligned strips about a metre wide, so walls at an angle
 * still let you walk close to them (one box around a turned building would block the street).
 */
export function stripColliders(ring: XZ[], h: number, step = 1) {
  let x0 = Infinity
  let x1 = -Infinity
  for (const [x] of ring) {
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
  }
  const n = Math.max(1, Math.min(60, Math.round((x1 - x0) / step)))
  const w = (x1 - x0) / n
  for (let k = 0; k < n; k++) {
    const a = x0 + k * w
    const b = a + w
    let z0 = Infinity
    let z1 = -Infinity
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, zi] = ring[i]
      const [xj, zj] = ring[j]
      if (xi >= a && xi <= b) {
        z0 = Math.min(z0, zi)
        z1 = Math.max(z1, zi)
      }
      for (const x of [a, b]) {
        if ((xi <= x && xj >= x) || (xj <= x && xi >= x)) {
          const t = xj === xi ? 0 : (x - xi) / (xj - xi)
          const z = zi + t * (zj - zi)
          z0 = Math.min(z0, z)
          z1 = Math.max(z1, z)
        }
      }
    }
    if (z1 > z0) box(a, b, z0, z1, 0, h)
  }
}

/** A rectangle w × d centred at (x, z), turned by `rot` (local +Z → (sin rot, cos rot)), as corners. */
export function turnedRect(x: number, z: number, w: number, d: number, rot: number): XZ[] {
  const c = Math.cos(rot)
  const s = Math.sin(rot)
  return [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2],
  ].map(([lx, lz]): XZ => [x + lx * c + lz * s, z - lx * s + lz * c])
}

// --- Vidhana Soudha: the hand-built model, at 1:6 inside its traced outline -------------------------

/** The models are drawn at 1:4 (bld); they stand in the 1:6 map at this scale. */
export const MODEL_SCALE = 4 / 6
const vsRect = minRect(VS_OUTLINE.ring)
/** The front faces the road it stands on (Ambedkar Veedhi). */
const vsFront = (() => {
  const px = -vsRect.uz
  const pz = vsRect.ux
  const road = nearestRoad(vsRect.cx, vsRect.cz)
  return (road.x - vsRect.cx) * px + (road.z - vsRect.cz) * pz > 0 ? [px, pz] : [-px, -pz]
})()
/** Real 213 m along the front × 107 m deep, drawn at 1:4, then scaled into the map. */
export const VIDHANA = {
  w: bld(213),
  d: bld(107),
  rot: Math.atan2(vsFront[0], vsFront[1]),
  nx: vsFront[0],
  nz: vsFront[1],
  x: 0,
  z: 0,
}
{
  // the back of the model on the back of the outline; the steps come out towards the road
  const back = vsRect.short / 2 - (VIDHANA.d / 2) * MODEL_SCALE
  VIDHANA.x = vsRect.cx - VIDHANA.nx * back
  VIDHANA.z = vsRect.cz - VIDHANA.nz * back
}
/** How far the portico steps reach in front of the building (model units). */
const VS_STEPS_OUT = 5.5
/** A point `along` the front (to the building's right) and `out` from its middle, in game metres. */
export const vsAt = (along: number, out: number): XZ => {
  const ux = VIDHANA.nz
  const uz = -VIDHANA.nx
  return [VIDHANA.x + VIDHANA.nx * out + ux * along, VIDHANA.z + VIDHANA.nz * out + uz * along]
}
const FOOT_OUT = (VIDHANA.d / 2 + VS_STEPS_OUT) * MODEL_SCALE
/** The foot of the front steps, in the middle. */
export const VS_FOOT = vsAt(0, FOOT_OUT)
/** The paved forecourt from the steps to the road. */
const vsRoad = nearestRoad(VS_FOOT[0], VS_FOOT[1])
export const VS_COURT_DEPTH = Math.max(1, vsRoad.d - vsRoad.width / 2 - 0.3)
export const VS_FORECOURT = turnedRect(...vsAt(0, FOOT_OUT + VS_COURT_DEPTH / 2), 26 * MODEL_SCALE, VS_COURT_DEPTH, VIDHANA.rot)
stripColliders(turnedRect(VIDHANA.x, VIDHANA.z, VIDHANA.w * MODEL_SCALE + 0.8, VIDHANA.d * MODEL_SCALE + 0.8, VIDHANA.rot), 40)
stripColliders(turnedRect(...vsAt(0, (VIDHANA.d / 2 + 2.2) * MODEL_SCALE), 22 * MODEL_SCALE, 4.4 * MODEL_SCALE, VIDHANA.rot), 12)

// --- the High Court: its traced outline, in Attara Kacheri's red ----------------------------------

/** The sign goes on the wall nearest the road, facing it. */
export const HC_SIGN = (() => {
  const ring = HC_OUTLINE.ring
  const [cx, cz] = centroid(ring)
  const road = nearestRoad(cx, cz)
  let best = { d: Infinity, x: 0, z: 0, rot: 0, len: 0 }
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i]
    const [bx, bz] = ring[(i + 1) % ring.length]
    const len = Math.hypot(bx - ax, bz - az)
    if (len < 6) continue
    const mx = (ax + bx) / 2
    const mz = (az + bz) / 2
    const d = Math.hypot(mx - road.x, mz - road.z)
    if (d < best.d) {
      let nx = -(bz - az) / len
      let nz = (bx - ax) / len
      if ((mx - cx) * nx + (mz - cz) * nz < 0) [nx, nz] = [-nx, -nz]
      best = { d, x: mx, z: mz, rot: Math.atan2(nx, nz), len }
    }
  }
  return best
})()

// --- the libraries, the bandstand and Mark Cubbon: hand-built, where the trace has them -----------

const [sclX, sclZ] = centroid(SCL_OUTLINE.ring)
/** State Central Library. Front faces south, towards Seshadri Iyer's statue. */
export const LIBRARY = { x: sclX, z: sclZ, w: 26, d: 14, porch: 3 }
/** Kota-stone forecourt in front of the library. */
export const FORECOURT = { x0: LIBRARY.x - 6, x1: LIBRARY.x + 6, z0: LIBRARY.z + LIBRARY.d / 2 + LIBRARY.porch, z1: LIBRARY.z + LIBRARY.d / 2 + LIBRARY.porch + 3 }
box(LIBRARY.x - LIBRARY.w / 2 - 0.8, LIBRARY.x + LIBRARY.w / 2 + 0.8, LIBRARY.z - LIBRARY.d / 2 - 0.8, LIBRARY.z + LIBRARY.d / 2)
box(LIBRARY.x - 4.2, LIBRARY.x + 4.2, LIBRARY.z + LIBRARY.d / 2, LIBRARY.z + LIBRARY.d / 2 + LIBRARY.porch)

const [chX, chZ] = centroid(CHILDRENS_OUTLINE.ring)
/** Indira Priyadarshini Children's Library. */
export const CHILDRENS = { x: chX, z: chZ, w: 12, d: 9 }
box(CHILDRENS.x - CHILDRENS.w / 2, CHILDRENS.x + CHILDRENS.w / 2, CHILDRENS.z - CHILDRENS.d / 2, CHILDRENS.z + CHILDRENS.d / 2)

const [bsX, bsZ] = centroid(BANDSTAND_OUTLINE.ring)
export const BANDSTAND = { x: bsX, z: bsZ, r: 5 }
disc(BANDSTAND.x, BANDSTAND.z, BANDSTAND.r * 0.86, 30) // the octagon's inner square is enough to walk round

const cubbonStatue = pointNamed('Mark Cubbon Statue')
/** Sir Mark Cubbon on horseback, facing the bandstand. */
export const STATUE = { x: cubbonStatue.x, z: cubbonStatue.z, face: Math.atan2(BANDSTAND.x - cubbonStatue.x, BANDSTAND.z - cubbonStatue.z) }
disc(STATUE.x, STATUE.z, 1.6, 6)

// --- metro entrances: every traced exit, with a canopy --------------------------------------------

export type Entrance = { x: number; z: number; face: number; station: Station; ref?: string }
export const CANOPY = { w: 4, d: 6, h: 3.2 }
export const ENTRANCES: Entrance[] = POINTS.filter((p) => p.kind === 'metro-entrance').map((p) => {
  // you walk in away from the road; the canopy steps back so it stands beside the road, not on it
  const road = nearestRoad(p.x, p.z)
  const len = Math.hypot(p.x - road.x, p.z - road.z) || 1
  const ux = (p.x - road.x) / len
  const uz = (p.z - road.z) / len
  const need = road.width / 2 + CANOPY.d / 2 + 0.4
  let push = Math.min(4, Math.max(0, need - road.d))
  // beside a junction the next road can still be underfoot: keep stepping back, up to 10 m
  const roadUnder = (k: number) => {
    for (const [ax, az] of [[0, 0], [ux * 3, uz * 3], [-ux * 3, -uz * 3], [uz * 2, -ux * 2], [-uz * 2, ux * 2]])
      if (groundAt(p.x + ux * k + ax, p.z + uz * k + az) === G.Road) return true
    return false
  }
  while (push < 10 && roadUnder(push)) push += 0.5
  let [x, z] = [p.x + ux * push, p.z + uz * push]
  // in a tangle of roads at a junction: the nearest spot with no road under the canopy
  const clear = (cx: number, cz: number) => [[0, 0], [2, 2], [2, -2], [-2, 2], [-2, -2], [0, 3], [0, -3], [3, 0], [-3, 0]].every(([ax, az]) => groundAt(cx + ax, cz + az) !== G.Road)
  if (!clear(x, z))
    search: for (let r = 1; r <= 16; r += 0.5)
      for (let k = 0; k < 24; k++) {
        const cx = p.x + Math.cos((k / 24) * PI * 2) * r
        const cz = p.z + Math.sin((k / 24) * PI * 2) * r
        if (clear(cx, cz)) {
          ;[x, z] = [cx, cz]
          break search
        }
      }
  return { x, z, face: Math.atan2(ux, uz), station: stationOf(p.x, p.z), ...(p.ref ? { ref: p.ref } : {}) }
})
for (const e of ENTRANCES) stripColliders(turnedRect(e.x, e.z, CANOPY.w, CANOPY.d, e.face), CANOPY.h + 0.5)

// --- the traced buildings, statues and fountains ---------------------------------------------------

/** Where the hand-built models stand: traced things inside these are the same things, drawn once. */
const HAND: XZ[][] = [
  turnedRect(VIDHANA.x, VIDHANA.z, VIDHANA.w * MODEL_SCALE + 2, VIDHANA.d * MODEL_SCALE + 2, VIDHANA.rot),
  turnedRect(...vsAt(0, (VIDHANA.d / 2 + 2.2) * MODEL_SCALE), 22 * MODEL_SCALE, 4.4 * MODEL_SCALE, VIDHANA.rot),
  VS_OUTLINE.ring,
  turnedRect(LIBRARY.x, LIBRARY.z + 1.5, LIBRARY.w + 4, LIBRARY.d + 2 * LIBRARY.porch + 4, 0),
  turnedRect(CHILDRENS.x, CHILDRENS.z, CHILDRENS.w + 3, CHILDRENS.d + 3, 0),
  turnedRect(BANDSTAND.x, BANDSTAND.z, BANDSTAND.r * 2 + 2, BANDSTAND.r * 2 + 2, 0),
  ...ENTRANCES.map((e) => turnedRect(e.x, e.z, CANOPY.w + 3, CANOPY.d + 3, e.face)),
]
const handHas = (x: number, z: number) => HAND.some((r) => inRing(x, z, r))

/**
 * A traced building as the game draws it (buildings.ts decides its height, roof, colours and front
 * from the map's tags). `h` is its total drawn height; it stands on `foot`, and its walls reach
 * `under` further down where the ground falls away beneath it.
 */
export type Building = TracedArea & { h: number; look: Look; foot: number; under: number }

const HANDLED = new Set([VS_OUTLINE.id, SCL_OUTLINE.id, CHILDRENS_OUTLINE.id, BANDSTAND_OUTLINE.id])
/** Outlines of a building's parts (building:part), which the map draws instead of the whole where it has them. */
const PARTS = TRACED.parts ?? []
const partsOf = (b: TracedArea) => PARTS.filter((p) => inRing(...centroid(p.ring), b.ring))
/** Small worship areas with no building drawn in them (a wayside temple): the area is the building. */
const WORSHIP_AS_BUILDING = TRACED.areas.filter((a) => worshipAreaIsBuilding(a, TRACED.buildings))

const asBuilding = (b: TracedArea): Building => {
  const look = lookOf(b, insideOf(b.ring, POINTS))
  return { ...b, look, h: look.minH + look.wallH + look.roofH, foot: footY(b.ring), under: riseUnder(b.ring) > 0.05 ? 0.1 : 0 }
}

export const BUILDINGS: Building[] = [...TRACED.buildings, ...WORSHIP_AS_BUILDING]
  .filter((b) => {
    if (b.id === HC_OUTLINE.id) return true
    if (HANDLED.has(b.id)) return false
    const [cx, cz] = centroid(b.ring)
    if (Math.abs(cx) > LIMIT || Math.abs(cz) > LIMIT || handHas(cx, cz)) return false
    // the traced metro entrance buildings are drawn as canopies
    if (b.kind === 'train_station' && ENTRANCES.some((e) => Math.hypot(e.x - cx, e.z - cz) < 12)) return false
    return true
  })
  .flatMap((b) => {
    if (b.id === HC_OUTLINE.id) {
      // Attara Kacheri: its own red and gold, at its mapped height (buildings.ts's `court` front)
      const look = lookOf({ ...b, kind: 'public' })
      const court: Look = { ...look, facade: 'court', wall: '#A63A2B', trim: '#D9A441', roofColour: '#8C3324', src: { ...look.src, kind: 'name', colour: 'default' } }
      return [{ ...b, look: court, h: court.minH + court.wallH + court.roofH, foot: footY(b.ring), under: riseUnder(b.ring) > 0.05 ? 0.1 : 0 }]
    }
    // the named landmarks keep their whole outline: Landmarks.tsx models them, this only gives their collider and label
    const parts = LANDMARK_IDS.has(b.id) ? [] : partsOf(b)
    if (parts.length) return parts.map((p) => asBuilding({ ...p, name: p.name ?? b.name, kind: p.kind === 'yes' ? b.kind : p.kind, tags: { ...b.tags, ...p.tags } }))
    return [asBuilding(b)]
  })
/** The High Court's drawn height, for the sign on its front. */
export const HC_HEIGHT = BUILDINGS.find((b) => b.id === HC_OUTLINE.id)?.h ?? 8
for (const b of BUILDINGS) if (b.look.facade !== 'shelter' && b.look.facade !== 'mantapa') stripColliders(b.ring, b.h + 1)

/** What each traced point becomes. One inside a building, or on a road, is only a name on the map. */
export type Thing = TracedPoint & {
  draw: 'statue' | 'fountain' | 'artwork' | 'board' | 'toilet' | 'locomotive' | 'bench' | null
  /** Set when a named statue had to move off the map's spot (inside a building or on a road) to be seen: how far it moved. */
  moved?: number
}
const insideBuilding = (x: number, z: number) => BUILDINGS.some((b) => b.look.facade !== 'shelter' && inRing(x, z, b.ring))
const DRAW: Record<string, Thing['draw']> = {
  memorial: 'statue',
  fountain: 'fountain',
  artwork: 'artwork',
  machine: 'artwork',
  information: 'board',
  toilets: 'toilet',
  locomotive: 'locomotive',
}
export const THINGS: Thing[] = POINTS.filter((p) => p.kind !== 'metro-entrance' && p.id !== cubbonStatue.id).map((p) => {
  const hidden = handHas(p.x, p.z) || insideBuilding(p.x, p.z) || groundAt(p.x, p.z) === G.Road
  // a memorial the map tags as a bench (a bench given in someone's memory) is drawn as a bench
  const draw = isMemorialBench(p.id) ? 'bench' : (DRAW[p.kind] ?? null)
  if (!hidden) return { ...p, draw }
  // ADJUSTED: a named statue the map puts inside a hand-built model, a building or on a road stands
  // at the nearest open spot instead, so it can be seen (moved below, once the occupancy grid exists);
  // `moved` keeps how far (see docs/cubbon-landmarks.md)
  if (draw === 'statue' && p.name && STATUE_LOOKS[p.name]) return { ...p, draw, moved: 0 }
  return { ...p, draw: null }
})
const movedStatues = THINGS.filter((t) => t.moved !== undefined)
for (const t of THINGS) {
  if (t.moved !== undefined) continue
  if (t.draw === 'statue') disc(t.x, t.z, 0.8, 5)
  else if (t.draw === 'fountain') disc(t.x, t.z, 1.6, 1)
  else if (t.draw === 'artwork') disc(t.x, t.z, 0.7, 3)
  else if (t.draw === 'board') disc(t.x, t.z, 0.4, 2)
  else if (t.draw === 'toilet') box(t.x - 1.6, t.x + 1.6, t.z - 1.3, t.z + 1.3, 0, 3)
  else if (t.draw === 'locomotive') box(t.x - 3.2, t.x + 3.2, t.z - 1.1, t.z + 1.1, 0, 3)
  else if (t.draw === 'bench') box(t.x - 0.9, t.x + 0.9, t.z - 0.4, t.z + 0.4, 0, 0.9)
}

// --- where there's room: an occupancy grid for placing the game's own things -----------------------

const OC = 1
const ON = Math.ceil((HALF * 2) / OC)
const occ = new Uint8Array(ON * ON)
const oi = (v: number) => Math.floor((v + HALF) / OC)
function markBox(x0: number, x1: number, z0: number, z1: number) {
  for (let j = Math.max(0, oi(z0)); j <= Math.min(ON - 1, oi(z1)); j++) for (let i = Math.max(0, oi(x0)); i <= Math.min(ON - 1, oi(x1)); i++) occ[j * ON + i] = 1
}
let marked = 0
function markColliders() {
  for (; marked < cubbonColliders.length; marked++) {
    const b = cubbonColliders[marked]
    if (b.min[1] < 1.6) markBox(b.min[0], b.max[0], b.min[2], b.max[2])
  }
}
const cellFree = (x: number, z: number, lawnOnly: boolean) => {
  const i = oi(x)
  const j = oi(z)
  if (i < 0 || j < 0 || i >= ON || j >= ON || occ[j * ON + i]) return false
  const g = groundAt(x, z)
  if (g === G.Road || g === G.Water) return false
  return !lawnOnly || (g === G.Lawn && inPark(x, z))
}
/** Is the whole rectangle open (and, with lawnOnly, park lawn with no path through it)? */
export function rectFree(x: number, z: number, hw: number, hd: number, lawnOnly = false) {
  markColliders()
  if (Math.abs(x) + hw > LIMIT || Math.abs(z) + hd > LIMIT) return false
  for (let zz = z - hd; zz <= z + hd + 1e-6; zz += 0.5) for (let xx = x - hw; xx <= x + hw + 1e-6; xx += 0.5) if (!cellFree(xx, zz, lawnOnly)) return false
  return true
}
/** The nearest open spot to (x, z) for a rectangle, searching outward a metre at a time. */
export function findClear(x: number, z: number, hw: number, hd: number, lawnOnly = false, reach = 40): XZ {
  for (let r = 0; r <= reach; r++)
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue
        if (rectFree(x + dx, z + dz, hw, hd, lawnOnly)) return [x + dx, z + dz]
      }
  throw new Error(`No room near ${x}, ${z} for ${hw * 2} × ${hd * 2}`)
}
for (const t of movedStatues) {
  const [x, z] = findClear(Math.round(t.x), Math.round(t.z), 0.9, 0.9, false, 25)
  t.moved = Math.round(Math.hypot(x - t.x, z - t.z) * 10) / 10
  t.x = x
  t.z = z
  disc(x, z, 0.8, 5)
}

/** The nearest spot a reader can stand on. */
export const standAt = (x: number, z: number): XZ => findClear(Math.round(x * 2) / 2, Math.round(z * 2) / 2, 0.6, 0.6, false, 10)

// --- the Tejas: where the map has the LCA Tejas model, on its plinth --------------------------------

const tejasMapped = TRACED.areas.find((a) => a.kind === 'historic:aircraft' && /tejas/i.test(a.name ?? ''))
const halExit = ENTRANCES.find((e) => e.station === 'cubbon' && e.ref === 'A') ?? ENTRANCES.find((e) => e.station === 'cubbon')
// (APPROX only if the map ever loses it: beside the Cubbon Park exit named for HAL)
// the map has it on a small island where the roads meet, so it stands exactly there
const tejasAt: XZ = tejasMapped
  ? centroid(tejasMapped.ring)
  : halExit
    ? findClear(halExit.x + 5, halExit.z + 5, 3, 3)
    : findClear(STATIONS.cubbon.x, STATIONS.cubbon.z, 3, 3)
export const TEJAS = { x: tejasAt[0], z: tejasAt[1], yaw: -2.4 }
disc(TEJAS.x, TEJAS.z, 1.8, 6)

// --- the HAL Marut and the Peninsular Gneiss: where the map has them ----------------------------------

/**
 * The Marut at about 1:2 (7.9 m long, 4.5 m span), held up on a pylon so you walk under its wings: the
 * pylon stands at the map's spot, or the nearest open ground if a path or wall is there.
 */
const marutAt: XZ | null = MARUT ? findClear(Math.round(MARUT.x), Math.round(MARUT.z), 1.2, 1.2, false, 20) : null
export const MARUT_AT = MARUT && marutAt ? { x: marutAt[0], z: marutAt[1], yaw: MARUT.yaw } : null
if (MARUT_AT) disc(MARUT_AT.x, MARUT_AT.z, 1, 3)
/** The gneiss outcrop: only its high middle blocks you, so you can stand at its edge (a reader waits there). */
if (GNEISS?.ring) disc(GNEISS.x, GNEISS.z, 1.5, 1.2)

// --- GAME: the portal, the stalls, the reading lawn, the grove and the benches --------------------

/** The portal ring, in the park across the road from Vidhana Soudha. You step out of it looking west. */
const portalAt = findClear(VS_FOOT[0] + 18, VS_FOOT[1] + 18, 5, 4.5)
export const CUBBON_PORTAL = { x: portalAt[0] + 2.5, z: portalAt[1], face: -PI / 2 }
cubbonColliders.push(...portalColliders(CUBBON_PORTAL.x, CUBBON_PORTAL.z, CUBBON_PORTAL.face))
markBox(portalAt[0] - 5, portalAt[0] + 5, portalAt[1] - 4.5, portalAt[1] + 4.5)

/** Book stalls by the library, fronts facing north (−Z), where readers stand. */
export const STALL = { w: 5, d: 3 }
const stallRow = findClear(LIBRARY.x + 22, LIBRARY.z + 14, 9, 3.4, true)
export const STALL_Z = stallRow[1] + 0.9
const STALL_X = stallRow[0]
export const STALLS = [
  { x: STALL_X - 6, wall: '#2F4A3A', title: 'SECOND-HAND BOOKS', kn: 'ಹಳೆಯ ಪುಸ್ತಕಗಳು', sub: 'BUY · SELL · SWAP', a: '#F3EDE1', b: '#2F4A3A', seed: 601 },
  { x: STALL_X, wall: '#A8321F', title: 'KANNADA BOOKS', kn: 'ಕನ್ನಡ ಪುಸ್ತಕಗಳು', sub: 'NOVELS · POETRY · CLASSICS', a: '#F2D58A', b: '#A8321F', seed: 602 },
  { x: STALL_X + 6, wall: '#2E6FB7', title: 'COMICS & ZINES', kn: 'ಕಾಮಿಕ್ಸ್', sub: 'GRAPHIC NOVELS · ZINES · MAGAZINES', a: '#F3EDE1', b: '#2E6FB7', seed: 603 },
]
for (const s of STALLS) box(s.x - STALL.w / 2, s.x + STALL.w / 2, STALL_Z - STALL.d / 2, STALL_Z + STALL.d / 2)
markBox(STALL_X - 9, STALL_X + 9, stallRow[1] - 3.4, stallRow[1] + 3.4)

/** The reading lawn: an open stretch of grass near the library, with mats and a board. */
const lawnAt = findClear(LIBRARY.x - 8, LIBRARY.z + 28, 8, 7, true, 50)
export const READING_LAWN = { x0: lawnAt[0] - 8, x1: lawnAt[0] + 8, z0: lawnAt[1] - 7, z1: lawnAt[1] + 7 }
export const READ_BOARD = { x: READING_LAWN.x1 - 1.2, z: READING_LAWN.z0 + 1.2, rot: -0.5 }
const [lx, lz] = lawnAt
export const MATS: [number, number, number, string][] = [
  [lx - 4, lz - 3, 0.3, '#E8552E'],
  [lx + 2, lz - 1, -0.4, '#2E6FB7'],
  [lx - 5, lz + 3.5, 0.9, '#F2C230'],
  [lx + 4.5, lz + 4, 0.1, '#E59AA6'],
]
box(READ_BOARD.x - 0.5, READ_BOARD.x + 0.5, READ_BOARD.z - 0.3, READ_BOARD.z + 0.3, 0, 2)
markBox(READING_LAWN.x0, READING_LAWN.x1, READING_LAWN.z0, READING_LAWN.z1)

/**
 * The bamboo grove: where the map names bamboo. OpenStreetMap marks four clumps "Bamboo";
 * the grove is the middle of the three that stand together (nature.ts draws them all).
 */
const mappedBamboo = TRACED.trees.filter((t) => t.name === 'Bamboo' && Math.abs(t.x) < LIMIT && Math.abs(t.z) < LIMIT)
const groveTrio = mappedBamboo.filter((t) => mappedBamboo.filter((q) => Math.hypot(q.x - t.x, q.z - t.z) < 25).length >= 2)
const grovePick = groveTrio.length ? groveTrio : mappedBamboo
// (APPROX only if the map ever loses its bamboo: the old spot in the east of the park)
const groveAt = grovePick.length
  ? findClear(grovePick.reduce((s, t) => s + t.x, 0) / grovePick.length + 4, grovePick.reduce((s, t) => s + t.z, 0) / grovePick.length, 2, 2, true, 30)
  : findClear(58, -55, 3, 3, true, 40)
export const GROVE = { x: groveAt[0], z: groveAt[1] }

/** Benches beside the places people gather; each faces the place. */
const benchNear = (x: number, z: number, tx: number, tz: number) => {
  const [bx, bz] = findClear(x, z, 1.4, 1.4, false, 12)
  markBox(bx - 1.4, bx + 1.4, bz - 1.4, bz + 1.4)
  return { p: [bx, bz] as [number, number], rot: Math.atan2(tx - bx, tz - bz) }
}
export const BENCHES: { p: [number, number]; rot: number }[] = [
  benchNear(BANDSTAND.x - 9, BANDSTAND.z + 4, BANDSTAND.x, BANDSTAND.z),
  benchNear(BANDSTAND.x + 9, BANDSTAND.z + 4, BANDSTAND.x, BANDSTAND.z),
  benchNear(LIBRARY.x - 10, FORECOURT.z1 + 2, LIBRARY.x, LIBRARY.z),
  benchNear(LIBRARY.x + 10, FORECOURT.z1 + 2, LIBRARY.x, LIBRARY.z),
  benchNear(GROVE.x + 6, GROVE.z + 3, GROVE.x, GROVE.z),
  benchNear(CHILDRENS.x + 9, CHILDRENS.z + 6, CHILDRENS.x, CHILDRENS.z),
]
// a bench is 2.2 m long, along its local X
for (const b of BENCHES) stripColliders(turnedRect(b.p[0], b.p[1], 2.2, 0.7, b.rot), 0.8)

// --- trees: every mapped tree (nature.ts fills the woods and lawns around them) ---------------------

export type CubbonTree = { x: number; z: number; s: number; seed: number; kind: 'rain' | 'gulmohar' | 'palm' | 'pine' | 'bamboo'; mapped: boolean; banyan?: boolean }
function seeded(seed: number) {
  let s = seed >>> 0
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296
}
function plantTrees(): CubbonTree[] {
  markColliders()
  const out: CubbonTree[] = []
  const r = seeded(4242)
  for (const t of TRACED.trees) {
    if (Math.abs(t.x) > LIMIT || Math.abs(t.z) > LIMIT) continue
    const kind = t.name === 'Bamboo' ? 'bamboo' : t.species === 'Roystonea regia' ? 'palm' : t.species?.startsWith('Pinus') ? 'pine' : t.species === 'Tabebuia rosea' ? 'gulmohar' : 'rain'
    // room for the trunk: a palm or pine fits the 0.6 m median of a divided road, as the royal palms of
    // Ambedkar Veedhi stand in theirs
    const slim = kind === 'palm' || kind === 'pine'
    const trunkFree = (x: number, z: number) =>
      (markColliders(), [[0, 0], [0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]].every(([dx, dz]) => cellFree(x + dx, z + dz, false)))
    const fits = (x: number, z: number) => (slim ? trunkFree(x, z) : rectFree(x, z, 0.6, 0.6))
    const search = (onPath: boolean, ok: (x: number, z: number) => boolean) => {
      for (let r = 0; r <= 3; r += 0.5)
        for (let a = 0; a < 8; a++) {
          const x = t.x + Math.cos((a * PI) / 4) * r
          const z = t.z + Math.sin((a * PI) / 4) * r
          const g = groundAt(x, z)
          if (g !== G.Paving && (onPath || g !== G.Path) && ok(x, z)) return [Math.round(x * 10) / 10, Math.round(z * 10) / 10] as XZ
          if (r === 0) break
        }
      return null
    }
    // a mapped tree often sits on the line of the path it shades: step it onto the verge. A street tree
    // mapped on a road drawn wider than 1:6 can find the verge taken by the pavement: then it stands in the
    // pavement, as Bengaluru's street trees do, rather than leave the map
    const at = search(false, fits) ?? search(true, trunkFree)
    if (!at) continue
    out.push({ x: at[0], z: at[1], s: kind === 'rain' ? 0.9 + r() * 0.3 : 1, seed: 700 + out.length, kind, mapped: true, ...(/banyan/i.test(t.name ?? '') ? { banyan: true } : {}) })
    markBox(at[0] - 0.5, at[0] + 0.5, at[1] - 0.5, at[1] + 0.5)
  }
  return out
}
export const CUBBON_TREES = plantTrees()
for (const t of CUBBON_TREES) {
  if (t.kind === 'bamboo') continue // nature.ts gives a clump its own, wider collider
  const rad = t.kind === 'rain' ? 0.45 * t.s : 0.3
  box(t.x - rad, t.x + rad, t.z - rad, t.z + rad, 0, 4)
}

export { onRoad } from './map'
