import { BASE, type AABB, type TreeSpec } from '../../layout'
import { portalColliders } from '../koramangala'
import { CITED, bld, toGame } from './geo'

// Cubbon Park on the real map, at 1:6 (geo.ts). −Z is north, +X is east.
//
//   north-west: VIDHANA SOUDHA, facing east across Ambedkar Veedhi to the HIGH COURT,
//               with Dr. B.R. Ambedkar metro station under the road between them
//   north-east: Ambedkar Veedhi runs on to CUBBON PARK metro station and the Tejas
//   the park:   STATE CENTRAL LIBRARY in the west, the bandstand in the middle,
//               the bamboo grove in the east, a walking avenue across the south
//
// Positions marked CITED come from a published coordinate (geo.ts CITED). Positions
// marked APPROX are placed from descriptions ("opposite", "beside", "near the entrance")
// and will be replaced by the OpenStreetMap trace. Things marked GAME are this game's own
// (book stalls, the reading lawn, the portal) and have no real position.

export type Rect = [x0: number, x1: number, z0: number, z1: number]

const VS_AT = toGame(CITED.vidhanaSoudha.lat, CITED.vidhanaSoudha.lng)
const AMBEDKAR_AT = toGame(CITED.ambedkarStation.lat, CITED.ambedkarStation.lng)
const CUBBON_STN_AT = toGame(CITED.cubbonParkStation.lat, CITED.cubbonParkStation.lng)
const SCL_AT = toGame(CITED.stateCentralLibrary.lat, CITED.stateCentralLibrary.lng)

// --- roads -----------------------------------------------------------------------------

/** Ambedkar Veedhi between Vidhana Soudha and the High Court (APPROX line; the station under it is CITED). */
export const ROAD_NS: Rect = [AMBEDKAR_AT.x - 4.5, AMBEDKAR_AT.x + 4.5, -110, -48]
/** Ambedkar Veedhi east along the top of the park to Cubbon Park station (APPROX line). */
export const ROAD_EW: Rect = [ROAD_NS[1], 110, -108, -101]
export const ROADS: Rect[] = [ROAD_NS, ROAD_EW]
/** Zebra crossings: the striped band. The first runs across the road (along X), the second along it. */
export const CROSSINGS: Rect[] = [
  [ROAD_NS[0], ROAD_NS[1], -88, -84],
  [CUBBON_STN_AT.x - 2, CUBBON_STN_AT.x + 2, ROAD_EW[2], ROAD_EW[3]],
]

// --- buildings --------------------------------------------------------------------------

/** Vidhana Soudha (CITED centre). Real 213 m N–S × 107 m E–W, drawn at 1:4. Faces east. */
export const VIDHANA = { x: VS_AT.x, z: VS_AT.z, w: bld(107), d: bld(213), front: 5.5 }
/** Its east face, and the portico and steps out in front of it. */
export const VS_FRONT_X = VIDHANA.x + VIDHANA.w / 2
export const VS_STEPS: Rect = [VS_FRONT_X, VS_FRONT_X + VIDHANA.front, VIDHANA.z - 11, VIDHANA.z + 11]
/** Kota-stone forecourt between the steps and the road. */
export const VS_FORECOURT: Rect = [VS_STEPS[1], ROAD_NS[0], VIDHANA.z - 15, VIDHANA.z + 15]

/** High Court of Karnataka, Attara Kacheri: APPROX, across the road from Vidhana Soudha. Faces west. */
export const HIGH_COURT = { x: -17, z: -72, w: 15, d: 32 }

/** Metro entrances: a purple canopy over stairs. `face` is the way you look walking in. */
export type Entrance = { x: number; z: number; face: number; station: 'ambedkar' | 'cubbon' }
export const ENTRANCES: Entrance[] = [
  // Dr. B.R. Ambedkar station (CITED centre, under the road); entrances APPROX from its exit list
  { x: -42, z: -86, face: Math.PI, station: 'ambedkar' }, // Vidhana Soudha side
  { x: -21.5, z: -94, face: Math.PI, station: 'ambedkar' }, // High Court side
  { x: -21.25, z: -49, face: Math.PI, station: 'ambedkar' }, // Cubbon Park side
  // Cubbon Park station (CITED centre, under the road); the entrance on the park side
  { x: CUBBON_STN_AT.x, z: -96, face: Math.PI, station: 'cubbon' },
]
export const CANOPY = { w: 4, d: 6, h: 3.2 }

/**
 * HAL's full-scale LCA Tejas model at Minsk Square, beside Cubbon Park station (unveiled 2015).
 * APPROX: no published coordinate, so it stands beside the station entrance. Drawn at 1:2.
 */
export const TEJAS = { x: CUBBON_STN_AT.x + 13, z: -90, yaw: -2.4 }

/** State Central Library (CITED centre). Front faces the avenue (+Z). */
export const LIBRARY = { x: SCL_AT.x, z: SCL_AT.z, w: 26, d: 14, porch: 3 }
/** Indira Priyadarshini Children's Library: APPROX, east of the State Central Library. */
export const CHILDRENS = { x: -45, z: 14, w: 13, d: 10 }

/** The walking avenue across the south of the park (APPROX line). */
export const AVENUE: Rect = [-110, 110, 37, 43]

/** GAME: book stalls just south of the avenue, fronts facing it (−Z). */
export const STALL_Z = 49.5
export const STALL = { w: 5, d: 3 }
export const STALLS = [
  { x: -52, wall: '#2F4A3A', title: 'SECOND-HAND BOOKS', kn: 'ಹಳೆಯ ಪುಸ್ತಕಗಳು', sub: 'BUY · SELL · SWAP', a: '#F3EDE1', b: '#2F4A3A', seed: 601 },
  { x: -46, wall: '#A8321F', title: 'KANNADA BOOKS', kn: 'ಕನ್ನಡ ಪುಸ್ತಕಗಳು', sub: 'NOVELS · POETRY · CLASSICS', a: '#F2D58A', b: '#A8321F', seed: 602 },
  { x: -40, wall: '#2E6FB7', title: 'COMICS & ZINES', kn: 'ಕಾಮಿಕ್ಸ್', sub: 'GRAPHIC NOVELS · ZINES · MAGAZINES', a: '#F3EDE1', b: '#2E6FB7', seed: 603 },
]

/** The bandstand: APPROX, the middle of the park. */
export const BANDSTAND = { x: -5, z: 10, r: 5 }
/** The Mark Cubbon statue, moved beside the bandstand in 2019: APPROX. */
export const STATUE = { x: 6, z: 18, face: -Math.PI / 2 }

/** GAME: the reading lawn, south of the avenue in the west. */
export const READING_LAWN = { x0: -100, x1: -68, z0: 50, z1: 81 }
export const READ_BOARD = { x: -70.5, z: 53, rot: -0.5 }
export const MATS: [number, number, number, string][] = [
  [-88, 59, 0.3, '#E8552E'],
  [-82, 66, -0.4, '#2E6FB7'],
  [-92, 69, 0.9, '#F2C230'],
  [-78, 72, 0.1, '#E59AA6'],
  [-96, 59, -0.2, '#2E8B4E'],
]

export const BENCHES: { p: [number, number]; rot: number }[] = [
  { p: [-60, 34.5], rot: 0 },
  { p: [-12, 34.5], rot: 0 },
  { p: [25, 34.5], rot: 0 },
  { p: [10, 45.5], rot: Math.PI },
  { p: [-14, 4], rot: Math.PI / 2 },
  { p: [62, -30], rot: -Math.PI / 2 },
]

/** The bamboo grove: APPROX, in the east of the park. x, z, radius. */
export const BAMBOO: [number, number, number][] = [
  [43, -32, 1.2],
  [54, -29, 1.0],
  [45, -40, 1.3],
  [58, -43, 1.1],
  [41, -51, 1.2],
  [52, -53, 1.3],
]

/** Paths (laterite red): x0, x1, z0, z1. APPROX until the trace. */
export const PATHS: Rect[] = [
  [-23, -19.5, -46, AVENUE[2]], // Ambedkar station, park exit → avenue
  [-19.5, -10, 9, 11], // → bandstand
  [-6, -4, 15, AVENUE[2]], // bandstand → avenue
  [-46, -44, CHILDRENS.z + CHILDRENS.d / 2, AVENUE[2]], // Children's Library → avenue
  [41, 54, -47, -45], // through the grove
  [48, 50, -45, AVENUE[2]], // grove → avenue
  [41, 43, -93, -47], // Cubbon Park station → grove
  [-84, -82, AVENUE[3], 63], // avenue → reading lawn
  [-100, -68, 63, 65], // across the reading lawn
]
/** Kota-stone forecourt in front of the State Central Library. */
export const FORECOURT = { x0: LIBRARY.x - 6, x1: LIBRARY.x + 6, z0: LIBRARY.z + LIBRARY.d / 2 + LIBRARY.porch, z1: AVENUE[2] }

/** GAME: the portal ring, in the Vidhana Soudha forecourt, facing the building. */
export const CUBBON_PORTAL = { x: -42, z: -64, face: -Math.PI / 2 }

// --- trees --------------------------------------------------------------------------------

export const inBox = (x: number, z: number, [x0, x1, z0, z1]: Rect) => x > x0 && x < x1 && z > z0 && z < z1
const grow = ([x0, x1, z0, z1]: Rect, m: number): Rect => [x0 - m, x1 + m, z0 - m, z1 + m]
const around = (x: number, z: number, r: number): Rect => [x - r, x + r, z - r, z + r]
const footprint = (b: { x: number; z: number; w: number; d: number }): Rect => [b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2]

/** Where no tree may stand (with room for its crown). */
const KEEP_CLEAR: Rect[] = [
  ...ROADS.map((r) => grow(r, 3)),
  grow([VIDHANA.x - VIDHANA.w / 2, VS_STEPS[1], VIDHANA.z - VIDHANA.d / 2, VIDHANA.z + VIDHANA.d / 2], 4),
  grow(VS_FORECOURT, 2),
  grow(footprint(HIGH_COURT), 4),
  ...ENTRANCES.map((e) => around(e.x, e.z, 6)),
  around(TEJAS.x, TEJAS.z, 7),
  [LIBRARY.x - LIBRARY.w / 2 - 5, LIBRARY.x + LIBRARY.w / 2 + 5, LIBRARY.z - LIBRARY.d / 2 - 5, AVENUE[2]],
  grow(footprint(CHILDRENS), 4),
  grow(AVENUE, 2),
  [-58, -34, AVENUE[3], STALL_Z + 5],
  around(BANDSTAND.x, BANDSTAND.z, BANDSTAND.r + 4),
  around(STATUE.x, STATUE.z, 4),
  [36, 64, -58, -24],
  ...PATHS.map((r) => grow(r, 1.5)),
  around(CUBBON_PORTAL.x, CUBBON_PORTAL.z, 6),
  ...MATS.map(([x, z]) => around(x, z, 3)),
  around(READ_BOARD.x, READ_BOARD.z, 3),
  ...BENCHES.map((b) => around(b.p[0], b.p[1], 2.5)),
  // the city side of Ambedkar Veedhi, outside the park
  [ROAD_NS[1], 112, -112, -101],
]
export const clearOfThings = (x: number, z: number) => !KEEP_CLEAR.some((r) => inBox(x, z, r))

/** A small seeded random (the textures' rng lives in client code). */
function seeded(seed: number) {
  let s = seed >>> 0
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296
}

function scatter(): TreeSpec[] {
  const out: TreeSpec[] = []
  // a row each side of the avenue
  for (let x = -104; x <= 104; x += 13) {
    for (const z of [AVENUE[2] - 3.5, AVENUE[3] + 3.5]) if (clearOfThings(x, z)) out.push({ x, z, s: 1.05, seed: 700 + out.length, kind: 'rain' })
  }
  // the rest of the park: rain trees with a few gulmohars, never closer than 9 m
  const r = seeded(4242)
  for (let tries = 0; tries < 3000 && out.length < 64; tries++) {
    const x = -104 + r() * 208
    const z = -104 + r() * 208
    if (!clearOfThings(x, z) || out.some((t) => Math.hypot(t.x - x, t.z - z) < 9)) continue
    const gul = r() < 0.18
    out.push({ x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, s: gul ? 0.8 : 1 + r() * 0.35, seed: 760 + out.length, kind: gul ? 'gulmohar' : 'rain' })
  }
  return out
}
export const CUBBON_TREES: TreeSpec[] = scatter()

// --- ground ---------------------------------------------------------------------------------

export const onRoad = (x: number, z: number) => ROADS.some((r) => inBox(x, z, r))
export function cubbonGround(x: number, z: number) {
  return onRoad(x, z) ? 0 : BASE
}

// --- colliders ------------------------------------------------------------------------------

export const cubbonColliders: AABB[] = []
const box = (x0: number, x1: number, z0: number, z1: number, y0 = 0, y1 = 30) =>
  cubbonColliders.push({ min: [Math.min(x0, x1), y0, Math.min(z0, z1)], max: [Math.max(x0, x1), y1, Math.max(z0, z1)] })
const boxR = ([x0, x1, z0, z1]: Rect, y1 = 30) => box(x0, x1, z0, z1, 0, y1)

// Vidhana Soudha and its portico steps
box(VIDHANA.x - VIDHANA.w / 2, VS_FRONT_X, VIDHANA.z - VIDHANA.d / 2, VIDHANA.z + VIDHANA.d / 2, 0, 40)
boxR(VS_STEPS, 12)
// the High Court, with its west portico
box(HIGH_COURT.x - HIGH_COURT.w / 2 - 1.5, HIGH_COURT.x + HIGH_COURT.w / 2, HIGH_COURT.z - HIGH_COURT.d / 2, HIGH_COURT.z + HIGH_COURT.d / 2)
for (const e of ENTRANCES) {
  const across = Math.abs(Math.sin(e.face)) > 0.5 // facing ±X: the canopy runs along X
  const hx = (across ? CANOPY.d : CANOPY.w) / 2
  const hz = (across ? CANOPY.w : CANOPY.d) / 2
  box(e.x - hx, e.x + hx, e.z - hz, e.z + hz, 0, CANOPY.h + 0.5)
}
boxR(around(TEJAS.x, TEJAS.z, 1.8), 6)
// the library, with its porch and corner turrets
box(LIBRARY.x - LIBRARY.w / 2 - 0.8, LIBRARY.x + LIBRARY.w / 2 + 0.8, LIBRARY.z - LIBRARY.d / 2 - 0.8, LIBRARY.z + LIBRARY.d / 2)
box(LIBRARY.x - 4.2, LIBRARY.x + 4.2, LIBRARY.z + LIBRARY.d / 2, LIBRARY.z + LIBRARY.d / 2 + LIBRARY.porch)
boxR(footprint(CHILDRENS))
for (const s of STALLS) box(s.x - STALL.w / 2, s.x + STALL.w / 2, STALL_Z - STALL.d / 2, STALL_Z + STALL.d / 2)
boxR(around(BANDSTAND.x, BANDSTAND.z, BANDSTAND.r * 0.86)) // the octagon's inner square is enough to walk round
boxR(around(STATUE.x, STATUE.z, 1.6), 6)
box(READ_BOARD.x - 0.5, READ_BOARD.x + 0.5, READ_BOARD.z - 0.3, READ_BOARD.z + 0.3, 0, 2)
for (const b of BENCHES) {
  const along = Math.abs(Math.sin(b.rot)) > 0.5
  along ? box(b.p[0] - 0.35, b.p[0] + 0.35, b.p[1] - 1.1, b.p[1] + 1.1, 0, 0.8) : box(b.p[0] - 1.1, b.p[0] + 1.1, b.p[1] - 0.35, b.p[1] + 0.35, 0, 0.8)
}
for (const [x, z, r] of BAMBOO) box(x - r, x + r, z - r, z + r, 0, 8)
for (const t of CUBBON_TREES) {
  const r = t.kind === 'gulmohar' ? 0.3 : 0.45 * t.s
  box(t.x - r, t.x + r, t.z - r, t.z + r, 0, 4)
}
cubbonColliders.push(...portalColliders(CUBBON_PORTAL.x, CUBBON_PORTAL.z, CUBBON_PORTAL.face))
