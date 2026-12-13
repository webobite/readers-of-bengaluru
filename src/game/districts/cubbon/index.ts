import { registerDistrict, type Surface } from '../active'
import { AVENUE, BANDSTAND, CHILDRENS, CUBBON_PORTAL, CUBBON_TREES, FORECOURT, LIBRARY, PATHS, READING_LAWN, STALLS, STALL_Z, cubbonColliders, cubbonGround, inBox } from './layout'

// Cubbon Park: the reading district, and the default one people enter.

const PLINTH = 3.4

function surface(x: number, z: number): Surface {
  if (Math.abs(z) < AVENUE) return 'asphalt'
  if (Math.hypot(x - CUBBON_PORTAL.x, z - CUBBON_PORTAL.z) < PLINTH) return 'kota'
  if (x > FORECOURT.x0 && x < FORECOURT.x1 && z > FORECOURT.z0 && z < FORECOURT.z1) return 'kota'
  if (PATHS.some((r) => inBox(x, z, r))) return 'pavers'
  return 'grass'
}

const PI = Math.PI

registerDistrict({
  id: 'cubbon',
  colliders: cubbonColliders,
  ground: (x, z) => cubbonGround(x, z) + (Math.hypot(x - CUBBON_PORTAL.x, z - CUBBON_PORTAL.z) < PLINTH ? 0.1 : 0),
  surface,
  landmarks: [
    { x: CUBBON_PORTAL.x, z: CUBBON_PORTAL.z, r: 6, label: 'PORTAL PLAZA' },
    { x: LIBRARY.x, z: LIBRARY.z + 4, r: 14, label: 'STATE CENTRAL LIBRARY', library: 'state-central-library' },
    { x: CHILDRENS.x, z: CHILDRENS.z + 3, r: 9, label: 'CHILDREN’S LIBRARY', library: 'indira-priyadarshini-childrens-library' },
    { x: 33, z: -26, r: 13, label: 'BAMBOO GROVE' },
    { x: BANDSTAND.x, z: BANDSTAND.z, r: 9, label: 'THE BANDSTAND' },
    { x: 19, z: STALL_Z - 1, r: 9, label: 'BOOK STALLS' },
    { x: (READING_LAWN.x0 + READING_LAWN.x1) / 2, z: (READING_LAWN.z0 + READING_LAWN.z1) / 2, r: 15, label: 'READING LAWN' },
  ],
  area: 'CUBBON PARK',
  spawn: { x: CUBBON_PORTAL.x, z: 14.6, face: PI },
  portal: CUBBON_PORTAL,
  arrival: { x: CUBBON_PORTAL.x, z: CUBBON_PORTAL.z - 6.5, face: PI },
  spots: {
    'cubbon-library': { label: 'STATE CENTRAL LIBRARY', blurb: 'On the library steps', slots: [[-3, -12.4, 0], [3, -12.6, 0.25], [0, -11.6, -0.2]] },
    'cubbon-lawn': { label: 'READING LAWN', blurb: 'On a mat under the rain tree', slots: [[-29, 18.4, -0.5], [-24.5, 25, 2.4], [-33.5, 27.5, 0.8]] },
    'cubbon-stalls': { label: 'BOOK STALLS', blurb: 'Browsing the second-hand shelves', slots: [[13, 7.8, 0], [19, 7.8, 0.3], [25, 7.8, -0.3]] },
    'cubbon-bandstand': { label: 'THE BANDSTAND', blurb: 'Reading aloud by the bandstand', slots: [[32, 20.5, 0], [25.5, 27, PI / 2], [38.5, 27, -PI / 2]] },
    'cubbon-bamboo': { label: 'BAMBOO GROVE', blurb: 'In the shade of the bamboo', slots: [[32, -20, PI], [29.5, -22, 2.4], [34.6, -22.5, -2.4]] },
    'cubbon-children': { label: 'CHILDREN’S LIBRARY', blurb: 'Outside the Children’s Library', slots: [[-30, -14.5, PI], [-27, -14, PI + 0.3], [-33, -14, PI - 0.3]] },
  },
  breaks: [
    // (face = the way they look: at the stall counter / the bandstand)
    ...STALLS.map((s) => ({ x: s.x, z: 8.1, face: 0 })),
    { x: BANDSTAND.x - 2, z: 20.6, face: 0 },
    { x: BANDSTAND.x + 2, z: 20.6, face: 0 },
  ],
  trees: CUBBON_TREES.filter((t) => t.kind === 'rain').map((t) => ({ x: t.x, z: t.z })),
  radio: [BANDSTAND.x, 2.4, BANDSTAND.z],
  orbit: [0, 3, -6],
})
