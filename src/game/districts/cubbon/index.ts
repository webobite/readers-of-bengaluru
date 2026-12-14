import { registerDistrict, type Surface } from '../active'
import { BASE } from '../../layout'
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
  standAt,
  vsAt,
} from './layout'
import { G, HALF, HC_OUTLINE, PARK, TRACED, bounds, centroid, groundAt, inRing, type XZ } from './map'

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

registerDistrict({
  id: 'cubbon',
  colliders: cubbonColliders,
  ground: (x, z) => BASE + (Math.hypot(x - CUBBON_PORTAL.x, z - CUBBON_PORTAL.z) < PLINTH ? 0.1 : 0),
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
