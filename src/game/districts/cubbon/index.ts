import { registerDistrict, type Place, type PlaceKind, type Surface } from '../active'
import {
  BANDSTAND,
  BUILDINGS,
  CHILDRENS,
  CUBBON_PORTAL,
  CUBBON_TREES,
  ENTRANCES,
  FORECOURT,
  GROVE,
  LIBRARY,
  MATS,
  READING_LAWN,
  STALLS,
  STALL_Z,
  STATUE,
  TEJAS,
  THINGS,
  VIDHANA,
  VS_FOOT,
  VS_FORECOURT,
  cubbonColliders,
  findClear,
  rectFree,
  standAt as standOnMap,
  vsAt,
} from './layout'
import './nature' // plants the park and adds its trunks to the colliders
import { drawCubbonMap } from './minimap'
import { groundY, onSlope } from './ground'
import { streetColliders } from './streetMap'
import { WALK_NET } from './life/net'
import { G, HALF, HC_OUTLINE, PARK, POINTS, TRACED, bounds, centroid, groundAt, inRing, type XZ } from './map'

// Cubbon Park on the real map, traced from OpenStreetMap (map.ts, layout.ts): the reading district,
// and the default one people enter. Map data © OpenStreetMap contributors, ODbL.

const PLINTH = 3.4
const PI = Math.PI

function surface(x: number, z: number): Surface {
  if (Math.hypot(x - CUBBON_PORTAL.x, z - CUBBON_PORTAL.z) < PLINTH) return 'kota'
  if (inRing(x, z, VS_FORECOURT)) return 'kota'
  if (x > FORECOURT.x0 && x < FORECOURT.x1 && z > FORECOURT.z0 && z < FORECOURT.z1) return 'kota'
  const g = groundAt(x, z)
  if (g === G.Road) return 'asphalt'
  if (g === G.Lawn || g === G.Pitch || g === G.Water) return 'grass'
  return 'pavers'
}

const facing = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z)
/** A slot near (x, z) that a reader can stand on, looking at (tx, tz). */
/** Is a street collider (wall, gate post, bench, lamp...) within half a metre of (x, z)? */
const onStreetThing = (x: number, z: number) =>
  streetColliders.some((b) => b.max[1] > 0.3 && x > b.min[0] - 0.5 && x < b.max[0] + 0.5 && z > b.min[2] - 0.5 && z < b.max[2] + 0.5)
/** The nearest spot a reader can stand on, clear of the buildings and of the mapped walls and furniture. */
function standAt(x: number, z: number, reach = 12): XZ {
  const [mx, mz] = standOnMap(x, z)
  if (!onStreetThing(mx, mz)) return [mx, mz]
  for (let r = 0.5; r <= reach; r += 0.5)
    for (let a = 0; a < 16; a++) {
      const cx = Math.round((mx + Math.cos((a * PI) / 8) * r) * 10) / 10
      const cz = Math.round((mz + Math.sin((a * PI) / 8) * r) * 10) / 10
      if (rectFree(cx, cz, 0.6, 0.6) && !onStreetThing(cx, cz)) return [cx, cz]
    }
  return [mx, mz]
}
const slot = (x: number, z: number, tx: number, tz: number): [number, number, number] => {
  const [sx, sz] = standAt(x, z)
  return [sx, sz, Math.round(facing(sx, sz, tx, tz) * 100) / 100]
}

const ambedkar = ENTRANCES.filter((e) => e.station === 'ambedkar')
const cubbonStn = ENTRANCES.filter((e) => e.station === 'cubbon')
const [hcX, hcZ] = centroid(HC_OUTLINE.ring)
const steps = LIBRARY.z + LIBRARY.d / 2 + LIBRARY.porch + 1.8
const [vsX, vsZ] = VS_FOOT
// four metres along Vidhana Soudha's front
const [alX, alZ] = ((a: XZ, b: XZ) => [b[0] - a[0], b[1] - a[1]])(vsAt(0, 0), vsAt(4, 0))

/** Every other named place on the traced map, so the corner of the screen always says where you are. */
const SPAN = HALF - 3
const radiusOf = (ring: XZ[]) => {
  const b = bounds(ring)
  return Math.min(25, Math.max(4, Math.max(b.x1 - b.x0, b.z1 - b.z0) / 2 + 1))
}
const traced = [
  ...THINGS.filter((t) => t.name).map((t) => ({ x: t.x, z: t.z, r: 4, label: t.name! })),
  ...BUILDINGS.filter((b) => b.name && b.id !== HC_OUTLINE.id).map((b) => ({ x: centroid(b.ring)[0], z: centroid(b.ring)[1], r: radiusOf(b.ring), label: b.name! })),
  ...TRACED.areas.filter((a) => a.name && a.id !== PARK.id).map((a) => ({ x: centroid(a.ring)[0], z: centroid(a.ring)[1], r: radiusOf(a.ring), label: a.name! })),
]
  .filter((l) => Math.abs(l.x) < SPAN && Math.abs(l.z) < SPAN)
  .map((l) => ({ ...l, x: Math.round(l.x * 10) / 10, z: Math.round(l.z * 10) / 10, label: l.label.toUpperCase() }))
  .filter((l, i, all) => all.findIndex((o) => o.label === l.label) === i)

// --- meeting points: places you can jump straight to (G) --------------------------------------------

/** Where the traced map puts a named place, or nothing if the map doesn't have it (no guessing). */
function mapped(name: string): XZ | null {
  const p = POINTS.find((q) => q.name === name)
  if (p) return [p.x, p.z]
  const b = BUILDINGS.find((q) => q.name === name)
  if (b) return centroid(b.ring)
  const a = TRACED.areas.find((q) => q.name === name)
  if (a) return centroid(a.ring)
  const t = THINGS.find((q) => q.name === name)
  return t ? [t.x, t.z] : null
}
/** Stand at the nearest open ground to (x, z), looking at (tx, tz). */
const near = (x: number, z: number, tx = x, tz = z) => {
  const [fx, fz] = findClear(Math.round(x * 2) / 2, Math.round(z * 2) / 2, 0.6, 0.6, false, 30)
  const [sx, sz] = standAt(fx, fz)
  return { x: sx, z: sz, face: Math.round(facing(sx, sz, tx, tz) * 100) / 100 }
}
const fromSlot = ([x, z, face]: [number, number, number]) => ({ x, z, face })
const place = (id: string, label: string, kind: PlaceKind, blurb: string, pose: { x: number; z: number; face: number }): Place => ({ id, label, kind, blurb, ...pose })
const onMap = (id: string, name: string, kind: PlaceKind, blurb: string, label = name.toUpperCase()): Place[] => {
  const at = mapped(name)
  if (!at || Math.abs(at[0]) > SPAN || Math.abs(at[1]) > SPAN) return []
  return [place(id, label, kind, blurb, near(at[0], at[1]))]
}
const firstExit = (list: typeof ENTRANCES) => [...list].sort((a, b) => (a.ref ?? 'Z').localeCompare(b.ref ?? 'Z'))[0]
const exitPlace = (id: string, label: string, list: typeof ENTRANCES): Place[] => {
  const e = firstExit(list)
  if (!e) return []
  return [place(id, label, 'metro', `Up the steps from the metro${e.ref ? `, exit ${e.ref}` : ''}`, near(e.x + Math.sin(e.face) * 4.5, e.z + Math.cos(e.face) * 4.5, e.x, e.z))]
}

const PLACES: Place[] = [
  // read
  place('library-steps', 'STATE CENTRAL LIBRARY', 'read', 'On the library steps', fromSlot(slot(LIBRARY.x, steps + 1, LIBRARY.x, LIBRARY.z))),
  place('reading-lawn', 'READING LAWN', 'read', 'On a mat under the rain tree', fromSlot(slot((READING_LAWN.x0 + READING_LAWN.x1) / 2, (READING_LAWN.z0 + READING_LAWN.z1) / 2 + 4, (READING_LAWN.x0 + READING_LAWN.x1) / 2, (READING_LAWN.z0 + READING_LAWN.z1) / 2))),
  place('book-stalls', 'BOOK STALLS', 'read', 'Browsing the second-hand shelves', fromSlot(slot(STALLS[1].x, STALL_Z - 3.5, STALLS[1].x, STALL_Z))),
  place('childrens-library', 'CHILDREN’S LIBRARY', 'read', 'Outside the Children’s Library', fromSlot(slot(CHILDRENS.x, CHILDRENS.z + CHILDRENS.d / 2 + 3, CHILDRENS.x, CHILDRENS.z))),
  // meet
  place('bandstand', 'THE BANDSTAND', 'meet', 'Where readers meet to read aloud', fromSlot(slot(BANDSTAND.x, BANDSTAND.z - 7, BANDSTAND.x, BANDSTAND.z))),
  place('bamboo-grove', 'BAMBOO GROVE', 'meet', 'A quiet corner in the bamboo', fromSlot(slot(GROVE.x, GROVE.z + 11, GROVE.x, GROVE.z))),
  place('portal-plaza', 'PORTAL PLAZA', 'meet', 'The gate to the other districts', near(CUBBON_PORTAL.x - 6.5, CUBBON_PORTAL.z, CUBBON_PORTAL.x, CUBBON_PORTAL.z)),
  ...onMap('lotus-pond', 'Lotus Pond', 'meet', 'By the water'),
  ...onMap('rose-garden', 'Rose Garden', 'meet', 'Among the roses'),
  ...onMap('triangular-lawn', 'Triangular Lawn', 'meet', 'An open lawn for groups'),
  ...onMap('karagada-kunte', 'Karagada Kunte', 'meet', 'The old tank, now a garden'),
  ...onMap('bal-bhavan', 'Jawahar Bal Bhavan', 'meet', 'The children’s park and toy train'),
  // sights
  place('vidhana-soudha', 'VIDHANA SOUDHA', 'sight', 'In front of the steps', fromSlot(slot(vsX, vsZ, VIDHANA.x, VIDHANA.z))),
  place('high-court', 'HIGH COURT OF KARNATAKA', 'sight', 'The red Attara Kacheri', near(hcX, hcZ)),
  place('tejas', 'LCA TEJAS', 'sight', 'The fighter plane on its plinth', near(TEJAS.x, TEJAS.z + 6, TEJAS.x, TEJAS.z)),
  place('mark-cubbon', 'MARK CUBBON STATUE', 'sight', 'Sir Mark Cubbon on horseback', near(STATUE.x, STATUE.z + 4, STATUE.x, STATUE.z)),
  // the map names her just 'Queen Victoria'
  ...onMap('queen-victoria', 'Queen Victoria', 'sight', 'By the statue', 'QUEEN VICTORIA STATUE'),
  ...onMap('marut', 'HAL Marut HF-24', 'sight', 'Under the old fighter jet', 'HAL MARUT'),
  ...onMap('gneiss', 'Peninsular Gneiss', 'sight', 'By the old rock outcrop', 'PENINSULAR GNEISS'),
  ...onMap('museum', 'Karnataka Government Museum', 'sight', 'Outside the old museum'),
  ...onMap('venkatappa', 'Venkatappa Art Gallery', 'sight', 'Outside the art gallery'),
  ...onMap('visvesvaraya', 'Visvesvaraya Industrial and Technological Museum', 'sight', 'Outside the science museum', 'VISVESVARAYA MUSEUM'),
  ...onMap('aquarium', 'Bangalore Aquarium', 'sight', 'Outside the aquarium'),
  // metro
  ...exitPlace('ambedkar-metro', 'DR. B.R. AMBEDKAR STATION', ambedkar),
  ...exitPlace('cubbon-metro', 'CUBBON PARK STATION', cubbonStn),
]

registerDistrict({
  id: 'cubbon',
  // on the real slopes (terrain.ts): colliders moved onto the ground, feet on it
  colliders: onSlope([...cubbonColliders, ...streetColliders]),
  ground: (x, z) => groundY(x, z) + (Math.hypot(x - CUBBON_PORTAL.x, z - CUBBON_PORTAL.z) < PLINTH ? 0.1 : 0),
  surface,
  // the small and particular first: the first one you stand within names where you are
  landmarks: [
    { x: CUBBON_PORTAL.x, z: CUBBON_PORTAL.z, r: 4, label: 'PORTAL PLAZA' },
    ...ambedkar.map((e) => ({ x: e.x, z: e.z, r: 5, label: `DR. B.R. AMBEDKAR STATION${e.ref ? ` · EXIT ${e.ref}` : ''}` })),
    ...cubbonStn.map((e) => ({ x: e.x, z: e.z, r: 5, label: `CUBBON PARK STATION${e.ref ? ` · EXIT ${e.ref}` : ''}` })),
    { x: TEJAS.x, z: TEJAS.z, r: 6, label: 'LCA TEJAS' },
    { x: STATUE.x, z: STATUE.z, r: 4, label: 'MARK CUBBON STATUE' },
    { x: LIBRARY.x, z: LIBRARY.z + 4, r: 16, label: 'STATE CENTRAL LIBRARY', library: 'state-central-library' },
    { x: CHILDRENS.x, z: CHILDRENS.z + 3, r: 9, label: 'CHILDREN’S LIBRARY', library: 'indira-priyadarshini-childrens-library' },
    { x: (STALLS[0].x + STALLS[2].x) / 2, z: STALL_Z - 1, r: 9, label: 'BOOK STALLS' },
    { x: (READING_LAWN.x0 + READING_LAWN.x1) / 2, z: (READING_LAWN.z0 + READING_LAWN.z1) / 2, r: 10, label: 'READING LAWN' },
    { x: BANDSTAND.x, z: BANDSTAND.z, r: 9, label: 'THE BANDSTAND' },
    { x: GROVE.x, z: GROVE.z, r: 10, label: 'BAMBOO GROVE' },
    { x: VIDHANA.x, z: VIDHANA.z, r: 22, label: 'VIDHANA SOUDHA' },
    { x: hcX, z: hcZ, r: 20, label: 'HIGH COURT OF KARNATAKA' },
    ...traced,
  ],
  area: 'CUBBON PARK',
  // you arrive at the foot of Vidhana Soudha, looking at it
  spawn: (() => {
    const [x, z] = standAt(vsX, vsZ)
    return { x, z, face: facing(x, z, VIDHANA.x, VIDHANA.z) }
  })(),
  portal: CUBBON_PORTAL,
  places: PLACES,
  // readers out for a walk keep to the mapped footpaths and pavements
  walkways: WALK_NET,
  minimap: drawCubbonMap,
  arrival: { x: CUBBON_PORTAL.x - 6.5, z: CUBBON_PORTAL.z, face: -PI / 2 },
  spots: {
    'cubbon-library': {
      label: 'STATE CENTRAL LIBRARY',
      blurb: 'On the library steps',
      slots: [slot(LIBRARY.x - 3, steps, LIBRARY.x - 3, steps + 9), slot(LIBRARY.x + 3, steps, LIBRARY.x + 6, steps + 9), slot(LIBRARY.x, steps + 1, LIBRARY.x - 3, steps + 9)],
    },
    'cubbon-lawn': {
      label: 'READING LAWN',
      blurb: 'On a mat under the rain tree',
      slots: MATS.slice(0, 3).map(([mx, mz]) => slot(mx, mz + 0.9, mx, mz - 3)),
    },
    'cubbon-stalls': {
      label: 'BOOK STALLS',
      blurb: 'Browsing the second-hand shelves',
      slots: STALLS.map((s) => slot(s.x, STALL_Z - 2.7, s.x, STALL_Z)),
    },
    'cubbon-bandstand': {
      label: 'THE BANDSTAND',
      blurb: 'Reading aloud by the bandstand',
      slots: [slot(BANDSTAND.x, BANDSTAND.z - 6.5, BANDSTAND.x, BANDSTAND.z), slot(BANDSTAND.x - 6.5, BANDSTAND.z, BANDSTAND.x, BANDSTAND.z), slot(BANDSTAND.x + 6.5, BANDSTAND.z, BANDSTAND.x, BANDSTAND.z)],
    },
    'cubbon-bamboo': {
      label: 'BAMBOO GROVE',
      blurb: 'In the shade of the bamboo',
      slots: [slot(GROVE.x, GROVE.z + 11, GROVE.x, GROVE.z), slot(GROVE.x - 3, GROVE.z + 11, GROVE.x, GROVE.z), slot(GROVE.x + 3, GROVE.z + 11, GROVE.x, GROVE.z)],
    },
    'cubbon-children': {
      label: 'CHILDREN’S LIBRARY',
      blurb: 'Outside the Children’s Library',
      slots: [-3, 0, 3].map((dx) => slot(CHILDRENS.x + dx, CHILDRENS.z + CHILDRENS.d / 2 + 2.5, CHILDRENS.x, CHILDRENS.z)),
    },
    'cubbon-vidhana-soudha': {
      label: 'VIDHANA SOUDHA',
      blurb: 'In front of Vidhana Soudha',
      slots: [slot(vsX, vsZ, VIDHANA.x, VIDHANA.z), slot(vsX + alX, vsZ + alZ, VIDHANA.x, VIDHANA.z), slot(vsX - alX, vsZ - alZ, VIDHANA.x, VIDHANA.z)],
    },
  },
  breaks: [
    // (face = the way they look: at the stall counter / the bandstand)
    ...STALLS.map((s) => ({ x: s.x, z: STALL_Z - 2.4, face: 0 })),
    ...[-2, 2].map((dx) => {
      const [x, z] = standAt(BANDSTAND.x + dx, BANDSTAND.z - 6.4)
      return { x, z, face: facing(x, z, BANDSTAND.x, BANDSTAND.z) }
    }),
  ],
  trees: CUBBON_TREES.filter((t) => t.kind === 'rain').map((t) => ({ x: t.x, z: t.z })),
  radio: [BANDSTAND.x, 2.4, BANDSTAND.z],
  orbit: [vsX, 4, vsZ],
})
