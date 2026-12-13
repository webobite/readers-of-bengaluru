import { BASE, type AABB, type TreeSpec } from '../../layout'
import { portalColliders } from '../koramangala'

// Cubbon Park: the reading district, and where the city starts.
// A car-free avenue runs along X. North of it, the red State Central Library, the
// Children's Library and the bamboo grove. South of it, the portal, the book stalls,
// the bandstand and the reading lawn. Everything else is lawn under big trees.
//
//   North (−Z): Children's Library · STATE CENTRAL LIBRARY · bamboo grove
//   the avenue runs along X (walkers only)
//   South (+Z): reading lawn · PORTAL PLAZA · book stalls · bandstand

export const AVENUE = 4 // half-width of the walking avenue (|z|)

export const CUBBON_PORTAL = { x: 0, z: 19, face: Math.PI } // faces the avenue

/** Centre of each building; its front faces the avenue (+Z). */
export const LIBRARY = { x: 0, z: -24, w: 26, d: 14, porch: 3 }
export const CHILDRENS = { x: -30, z: -22, w: 13, d: 10 }

/** Book stalls just south of the avenue, fronts facing it (−Z). */
export const STALL_Z = 10.5
export const STALL = { w: 5, d: 3 }
export const STALLS = [
  { x: 13, wall: '#2F4A3A', title: 'SECOND-HAND BOOKS', kn: 'ಹಳೆಯ ಪುಸ್ತಕಗಳು', sub: 'BUY · SELL · SWAP', a: '#F3EDE1', b: '#2F4A3A', seed: 601 },
  { x: 19, wall: '#A8321F', title: 'KANNADA BOOKS', kn: 'ಕನ್ನಡ ಪುಸ್ತಕಗಳು', sub: 'NOVELS · POETRY · CLASSICS', a: '#F2D58A', b: '#A8321F', seed: 602 },
  { x: 25, wall: '#2E6FB7', title: 'COMICS & ZINES', kn: 'ಕಾಮಿಕ್ಸ್', sub: 'GRAPHIC NOVELS · ZINES · MAGAZINES', a: '#F3EDE1', b: '#2E6FB7', seed: 603 },
]

export const BANDSTAND = { x: 32, z: 27, r: 5 }
export const READING_LAWN = { x0: -42, x1: -10, z0: 9, z1: 40 }
/** Where the reading-lawn notice board stands. */
export const READ_BOARD = { x: -12.5, z: 12, rot: -0.5 }

/** Mats on the reading lawn: x, z, rotation, colour. */
export const MATS: [number, number, number, string][] = [
  [-30, 18, 0.3, '#E8552E'],
  [-24, 24, -0.4, '#2E6FB7'],
  [-34, 27, 0.9, '#F2C230'],
  [-20, 31, 0.1, '#E59AA6'],
  [-38, 18, -0.2, '#2E8B4E'],
]

export const BENCHES: { p: [number, number]; rot: number }[] = [
  { p: [-8, -9], rot: 0 },
  { p: [8, -9], rot: 0 },
  { p: [-16, 14], rot: Math.PI / 2 },
  { p: [-40, 32], rot: Math.PI / 2 },
  { p: [24, 33], rot: Math.PI },
  { p: [40, 19], rot: -Math.PI / 2 },
]

/** Bamboo clumps in the north-east corner: x, z, radius. */
export const BAMBOO: [number, number, number][] = [
  [26, -18, 1.2],
  [37, -15, 1.0],
  [28, -26, 1.3],
  [41, -29, 1.1],
  [24, -35, 1.2],
  [35, -39, 1.3],
]

/** Paths across the lawns (laterite red, like the park's own): x0, x1, z0, z1. */
export const PATHS: [number, number, number, number][] = [
  [-1.5, 1.5, AVENUE, 15.6], // avenue → portal plaza
  [-31, -29, -17, -AVENUE], // avenue → Children's Library
  [31, 33, -AVENUE, -13], // avenue → bamboo grove
  [27, 37, -32, -30], // through the grove
  [31, 33, -32, -13],
  [37, 39, AVENUE, 21.5], // avenue → bandstand
  [-42, -2.6, 22, 24], // across the reading lawn to the portal plaza
]
/** The library forecourt (kota stone). */
export const FORECOURT = { x0: -6, x1: 6, z0: LIBRARY.z + LIBRARY.d / 2, z1: -AVENUE }

export const CUBBON_TREES: TreeSpec[] = [
  // avenue trees (gaps where paths meet the avenue)
  ...[-42, -20, -12, 12, 22, 42].map((x, i) => ({ x, z: -6.5, s: 1.05, seed: 701 + i, kind: 'rain' as const })),
  ...[-42, -30, -20, -8, 8, 44].map((x, i) => ({ x, z: 6.5, s: 1.0, seed: 711 + i, kind: 'rain' as const })),
  // around the library
  { x: -17, z: -27, s: 1.2, seed: 721, kind: 'rain' },
  { x: 17, z: -27, s: 1.2, seed: 722, kind: 'rain' },
  { x: -8, z: -41, s: 1.1, seed: 723, kind: 'rain' },
  { x: 9, z: -41, s: 1.0, seed: 724, kind: 'rain' },
  { x: -20, z: -38, s: 1.0, seed: 725, kind: 'rain' },
  { x: -42, z: -32, s: 0.8, seed: 726, kind: 'gulmohar' },
  // reading lawn
  { x: -33, z: 20, s: 1.35, seed: 731, kind: 'rain' },
  { x: -20, z: 36, s: 1.2, seed: 732, kind: 'rain' },
  { x: -39, z: 36, s: 1.0, seed: 733, kind: 'rain' },
  { x: -15, z: 18, s: 0.75, seed: 734, kind: 'gulmohar' },
  // south-east
  { x: 44, z: 38, s: 1.1, seed: 741, kind: 'rain' },
  { x: 15, z: 38, s: 1.15, seed: 742, kind: 'rain' },
  { x: 9, z: 28, s: 0.8, seed: 743, kind: 'gulmohar' },
  { x: 22, z: 18, s: 0.7, seed: 744, kind: 'gulmohar' },
]

export const inBox = (x: number, z: number, [x0, x1, z0, z1]: [number, number, number, number]) => x > x0 && x < x1 && z > z0 && z < z1

export function cubbonGround(x: number, z: number) {
  return Math.abs(z) < AVENUE ? 0 : BASE
}

// --- colliders ---------------------------------------------------------------

export const cubbonColliders: AABB[] = []
const box = (x0: number, x1: number, z0: number, z1: number, y0 = 0, y1 = 30) =>
  cubbonColliders.push({ min: [Math.min(x0, x1), y0, Math.min(z0, z1)], max: [Math.max(x0, x1), y1, Math.max(z0, z1)] })

// the library, with its porch and corner turrets
box(LIBRARY.x - LIBRARY.w / 2 - 0.8, LIBRARY.x + LIBRARY.w / 2 + 0.8, LIBRARY.z - LIBRARY.d / 2 - 0.8, LIBRARY.z + LIBRARY.d / 2)
box(LIBRARY.x - 4.2, LIBRARY.x + 4.2, LIBRARY.z + LIBRARY.d / 2, LIBRARY.z + LIBRARY.d / 2 + LIBRARY.porch)
box(CHILDRENS.x - CHILDRENS.w / 2, CHILDRENS.x + CHILDRENS.w / 2, CHILDRENS.z - CHILDRENS.d / 2, CHILDRENS.z + CHILDRENS.d / 2)
for (const s of STALLS) box(s.x - STALL.w / 2, s.x + STALL.w / 2, STALL_Z - STALL.d / 2, STALL_Z + STALL.d / 2)
// the bandstand plinth (an octagon; the square inside it is enough to walk round)
{
  const h = BANDSTAND.r * 0.86
  box(BANDSTAND.x - h, BANDSTAND.x + h, BANDSTAND.z - h, BANDSTAND.z + h)
}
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
