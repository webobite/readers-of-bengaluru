import raw from '@/data/cubbon-osm.json'
import type { AABB } from '../../layout'
import { cubbonColliders } from './layout'
// the forest's trees go into cubbonColliders as nature.ts loads; load it first so furniture and gates keep clear of them
import './nature'
import { FOOTPATHS, HALF, ROADS } from './map'
import { streetFrom, type StreetMap } from './street'
import type { OsmTrace } from './trace'

// a grid over the solid things already placed (buildings, landmarks, trees), to keep furniture out of them
const SOLID = new Map<string, AABB[]>()
for (const b of cubbonColliders) {
  if (b.max[1] < 2) continue
  for (let i = Math.floor(b.min[0] / 8); i <= Math.floor(b.max[0] / 8); i++)
    for (let j = Math.floor(b.min[2] / 8); j <= Math.floor(b.max[2] / 8); j++) {
      const k = `${i},${j}`
      const c = SOLID.get(k)
      if (c) c.push(b)
      else SOLID.set(k, [b])
    }
}
const solid = (x: number, z: number) =>
  (SOLID.get(`${Math.floor(x / 8)},${Math.floor(z / 8)}`) ?? []).some((b) => x > b.min[0] - 0.4 && x < b.max[0] + 0.4 && z > b.min[2] - 0.4 && z < b.max[2] + 0.4)

/** Cubbon Park's walls, gates and street furniture, from the trace (see street.ts). */
export const STREET: StreetMap = streetFrom(raw as unknown as OsmTrace, ROADS, FOOTPATHS, HALF + 10, solid)

/**
 * Colliders for what you can't walk through: walls, fences and hedges (a short box for every metre,
 * so a wall at an angle still lets you walk along it), shut gates, gate piers, bus shelters, lamp
 * and signal poles. Heights are from the ground; index.ts lifts them onto the slope.
 */
export const streetColliders: AABB[] = []
const push = (x0: number, x1: number, z0: number, z1: number, h: number) =>
  streetColliders.push({ min: [Math.min(x0, x1), 0, Math.min(z0, z1)], max: [Math.max(x0, x1), h, Math.max(z0, z1)] })
const post = (x: number, z: number, r: number, h: number) => push(x - r, x + r, z - r, z + r, h)

for (const b of STREET.barriers) {
  // a kerb you step over
  if (b.kind === 'kerb') continue
  const t = b.kind === 'hedge' ? 0.45 : 0.18
  // a low retaining wall or guard rail is still in the way; you can't step over a 0.8 m wall here
  for (const run of b.runs)
    for (let i = 0; i < run.length - 1; i++) {
      const [ax, az] = run[i]
      const [bx, bz] = run[i + 1]
      push(Math.min(ax, bx) - t, Math.max(ax, bx) + t, Math.min(az, bz) - t, Math.max(az, bz) + t, b.h + 0.2)
    }
}
for (const g of STREET.gates) {
  if (g.kind === 'opening' || g.kind === 'turnstile') continue
  const ux = Math.sin(g.yaw)
  const uz = Math.cos(g.yaw)
  for (const d of [-g.w / 2 - 0.35, g.w / 2 + 0.35]) post(g.x + ux * d, g.z + uz * d, 0.4, 2.7)
  if (g.closed)
    for (let d = -g.w / 2; d < g.w / 2; d += 0.8) post(g.x + ux * (d + 0.4), g.z + uz * (d + 0.4), 0.45, 2)
}
for (const f of STREET.furniture) {
  if (f.kind === 'lamp' || f.kind === 'bollard' || f.kind === 'bus') post(f.x, f.z, 0.15, 3)
  else if (f.kind === 'bench' || f.kind === 'picnic') post(f.x, f.z, 0.6, 0.8)
  else if (f.kind === 'shelter') post(f.x, f.z, 1.5, 0.6)
}
for (const f of STREET.furniture)
  if (f.kind === 'bus' && f.shelter) {
    // the shelter's back panel; the front stays open to walk in and sit
    const c = Math.cos(f.yaw)
    const s = Math.sin(f.yaw)
    const bx = f.x - s * 0.82
    const bz = f.z - c * 0.82
    push(bx - c * 2.1 - 0.1, bx + c * 2.1 + 0.1, bz + s * 2.1 - 0.1, bz - s * 2.1 + 0.1, 2.8)
  }
for (const s of STREET.signals) post(s.x, s.z, 0.15, 4)
