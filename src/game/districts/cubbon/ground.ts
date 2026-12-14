import type { AABB } from '../../layout'
import {
  BANDSTAND,
  CANOPY,
  CHILDRENS,
  CUBBON_PORTAL,
  ENTRANCES,
  FORECOURT,
  LIBRARY,
  MODEL_SCALE,
  READING_LAWN,
  STALL,
  STALLS,
  STALL_Z,
  STATUE,
  TEJAS,
  VIDHANA,
  VS_FORECOURT,
  turnedRect,
  vsAt,
} from './layout'
import type { XZ } from './map'
import { addPad, groundY, onGround } from './terrain'

// Level pads for the things this game builds by hand on top of the traced map (layout.ts): a
// model drawn on flat ground needs flat ground under it. The traced landmarks, pitches and water
// get theirs in terrain.ts. Kept apart from layout.ts so terrain.ts never imports the layout.

const disc = (x: number, z: number, r: number): XZ[] => Array.from({ length: 12 }, (_, k) => [x + Math.cos((k / 12) * Math.PI * 2) * r, z + Math.sin((k / 12) * Math.PI * 2) * r])
const rect = (x0: number, x1: number, z0: number, z1: number): XZ[] => [
  [x0, z0],
  [x1, z0],
  [x1, z1],
  [x0, z1],
]

// Vidhana Soudha with its portico steps, and the paved forecourt down to the road
addPad(turnedRect(...vsAt(0, (5.5 * MODEL_SCALE) / 2), (VIDHANA.w + 2) * MODEL_SCALE, (VIDHANA.d + 5.5 + 2) * MODEL_SCALE, VIDHANA.rot), false)
addPad(VS_FORECOURT, false)
// the State Central Library, its porch and forecourt; the Children's Library; the bandstand
addPad(rect(LIBRARY.x - LIBRARY.w / 2 - 1, LIBRARY.x + LIBRARY.w / 2 + 1, LIBRARY.z - LIBRARY.d / 2 - 1, FORECOURT.z1 + 0.5), false)
addPad(rect(CHILDRENS.x - CHILDRENS.w / 2 - 1, CHILDRENS.x + CHILDRENS.w / 2 + 1, CHILDRENS.z - CHILDRENS.d / 2 - 1, CHILDRENS.z + CHILDRENS.d / 2 + 1), false)
addPad(disc(BANDSTAND.x, BANDSTAND.z, BANDSTAND.r + 1), false)
// the statue's plinth, the Tejas on its stand, the portal plaza
addPad(disc(STATUE.x, STATUE.z, 2.2), false)
addPad(disc(TEJAS.x, TEJAS.z, 4), false)
addPad(disc(CUBBON_PORTAL.x, CUBBON_PORTAL.z, 4.5), false)
// the metro canopies, the book stalls and the reading lawn
for (const e of ENTRANCES) addPad(turnedRect(e.x, e.z, CANOPY.w + 1, CANOPY.d + 1, e.face), false)
addPad(rect(Math.min(...STALLS.map((s) => s.x)) - STALL.w / 2 - 1, Math.max(...STALLS.map((s) => s.x)) + STALL.w / 2 + 1, STALL_Z - STALL.d / 2 - 1, STALL_Z + STALL.d / 2 + 2), false)
addPad(rect(READING_LAWN.x0, READING_LAWN.x1, READING_LAWN.z0, READING_LAWN.z1), false)

/** The district's colliders, each moved onto the ground under it. */
export const onSlope = (list: AABB[]) => list.map(onGround)

export { groundY }
