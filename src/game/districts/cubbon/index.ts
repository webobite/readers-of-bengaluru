import { registerDistrict, type Surface } from '../active'
import {
  AVENUE,
  BANDSTAND,
  CHILDRENS,
  CUBBON_PORTAL,
  CUBBON_TREES,
  ENTRANCES,
  FORECOURT,
  HIGH_COURT,
  LIBRARY,
  PATHS,
  READING_LAWN,
  STALLS,
  STALL_Z,
  STATUE,
  TEJAS,
  VIDHANA,
  VS_FORECOURT,
  VS_FRONT_X,
  cubbonColliders,
  cubbonGround,
  inBox,
  onRoad,
} from './layout'

// Cubbon Park on the real map (layout.ts): the reading district, and the default one people enter.

const PLINTH = 3.4
const PI = Math.PI

function surface(x: number, z: number): Surface {
  if (onRoad(x, z)) return 'asphalt'
  if (Math.hypot(x - CUBBON_PORTAL.x, z - CUBBON_PORTAL.z) < PLINTH) return 'kota'
  if (inBox(x, z, VS_FORECOURT)) return 'kota'
  if (x > FORECOURT.x0 && x < FORECOURT.x1 && z > FORECOURT.z0 && z < FORECOURT.z1) return 'kota'
  if (inBox(x, z, AVENUE) || PATHS.some((r) => inBox(x, z, r))) return 'pavers'
  return 'grass'
}

const ambedkar = ENTRANCES.filter((e) => e.station === 'ambedkar')
const cubbonStn = ENTRANCES.find((e) => e.station === 'cubbon')!

registerDistrict({
  id: 'cubbon',
  colliders: cubbonColliders,
  ground: (x, z) => cubbonGround(x, z) + (Math.hypot(x - CUBBON_PORTAL.x, z - CUBBON_PORTAL.z) < PLINTH ? 0.1 : 0),
  surface,
  landmarks: [
    { x: CUBBON_PORTAL.x, z: CUBBON_PORTAL.z, r: 4, label: 'PORTAL PLAZA' },
    { x: VS_FRONT_X + 6, z: VIDHANA.z, r: 18, label: 'VIDHANA SOUDHA' },
    ...ambedkar.map((e) => ({ x: e.x, z: e.z, r: 6, label: 'DR. B.R. AMBEDKAR STATION' })),
    { x: HIGH_COURT.x - HIGH_COURT.w / 2 - 3, z: HIGH_COURT.z, r: 14, label: 'HIGH COURT OF KARNATAKA' },
    { x: cubbonStn.x, z: cubbonStn.z, r: 7, label: 'CUBBON PARK STATION' },
    { x: TEJAS.x, z: TEJAS.z, r: 7, label: 'LCA TEJAS' },
    { x: LIBRARY.x, z: LIBRARY.z + 4, r: 14, label: 'STATE CENTRAL LIBRARY', library: 'state-central-library' },
    { x: CHILDRENS.x, z: CHILDRENS.z + 3, r: 9, label: 'CHILDREN’S LIBRARY', library: 'indira-priyadarshini-childrens-library' },
    { x: 50, z: -40, r: 13, label: 'BAMBOO GROVE' },
    { x: BANDSTAND.x, z: BANDSTAND.z, r: 9, label: 'THE BANDSTAND' },
    { x: STATUE.x, z: STATUE.z, r: 4, label: 'MARK CUBBON STATUE' },
    { x: -46, z: STALL_Z - 1, r: 9, label: 'BOOK STALLS' },
    { x: (READING_LAWN.x0 + READING_LAWN.x1) / 2, z: (READING_LAWN.z0 + READING_LAWN.z1) / 2, r: 16, label: 'READING LAWN' },
  ],
  area: 'CUBBON PARK',
  // you arrive in the Vidhana Soudha forecourt, looking at it
  spawn: { x: -46, z: -73, face: -PI / 2 },
  portal: CUBBON_PORTAL,
  arrival: { x: CUBBON_PORTAL.x - 6.5, z: CUBBON_PORTAL.z, face: -PI / 2 },
  spots: {
    'cubbon-library': { label: 'STATE CENTRAL LIBRARY', blurb: 'On the library steps', slots: [[LIBRARY.x - 3, 32.6, 0], [LIBRARY.x + 3, 32.4, 0.25], [LIBRARY.x, 33.4, -0.2]] },
    'cubbon-lawn': { label: 'READING LAWN', blurb: 'On a mat under the rain tree', slots: [[-87, 59.4, -0.5], [-82.5, 66.6, 2.4], [-91.5, 69.6, 0.8]] },
    'cubbon-stalls': { label: 'BOOK STALLS', blurb: 'Browsing the second-hand shelves', slots: STALLS.map((s, i): [number, number, number] => [s.x, STALL_Z - 2.7, [0, 0.3, -0.3][i]]) },
    'cubbon-bandstand': { label: 'THE BANDSTAND', blurb: 'Reading aloud by the bandstand', slots: [[BANDSTAND.x, BANDSTAND.z - 6.5, 0], [BANDSTAND.x - 6.5, BANDSTAND.z, PI / 2], [BANDSTAND.x + 6.5, BANDSTAND.z, -PI / 2]] },
    'cubbon-bamboo': { label: 'BAMBOO GROVE', blurb: 'In the shade of the bamboo', slots: [[49, -34, PI], [46.5, -36, 2.4], [51.6, -36.5, -2.4]] },
    'cubbon-children': { label: 'CHILDREN’S LIBRARY', blurb: 'Outside the Children’s Library', slots: [[CHILDRENS.x, 21.5, PI], [CHILDRENS.x + 3, 22, PI + 0.3], [CHILDRENS.x - 3, 22, PI - 0.3]] },
    'cubbon-vidhana-soudha': { label: 'VIDHANA SOUDHA', blurb: 'In front of Vidhana Soudha', slots: [[-47, -79, -PI / 2], [-48.5, -70, -PI / 2], [-46, -57, -PI / 2 - 0.3]] },
  },
  breaks: [
    // (face = the way they look: at the stall counter / the bandstand)
    ...STALLS.map((s) => ({ x: s.x, z: STALL_Z - 2.4, face: 0 })),
    { x: BANDSTAND.x - 2, z: BANDSTAND.z - 6.4, face: 0 },
    { x: BANDSTAND.x + 2, z: BANDSTAND.z - 6.4, face: 0 },
  ],
  trees: CUBBON_TREES.filter((t) => t.kind === 'rain').map((t) => ({ x: t.x, z: t.z })),
  radio: [BANDSTAND.x, 2.4, BANDSTAND.z],
  orbit: [-45, 4, -70],
})
