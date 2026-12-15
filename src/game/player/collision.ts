import type * as THREE from 'three'
import { active } from '../districts/active'

type Box = (typeof active.def.colliders)[number]

// A grid over the colliders, so a district with thousands of them (Cubbon Park's traced map)
// only tests the few near the player or along a ray. Rebuilt when the list changes length.
const CELL = 8
type Grid = { n: number; cells: Map<number, number[]>; stamp: Uint32Array; mark: number }
const grids = new WeakMap<Box[], Grid>()
const key = (i: number, j: number) => (i + 4096) * 8192 + (j + 4096)
function gridOf(list: Box[]): Grid {
  let g = grids.get(list)
  if (g && g.n === list.length) return g
  const cells = new Map<number, number[]>()
  list.forEach((b, k) => {
    for (let i = Math.floor(b.min[0] / CELL); i <= Math.floor(b.max[0] / CELL); i++)
      for (let j = Math.floor(b.min[2] / CELL); j <= Math.floor(b.max[2] / CELL); j++) {
        const c = cells.get(key(i, j))
        if (c) c.push(k)
        else cells.set(key(i, j), [k])
      }
  })
  g = { n: list.length, cells, stamp: new Uint32Array(list.length), mark: 0 }
  grids.set(list, g)
  return g
}
/** Every collider whose cell overlaps the XZ rectangle, each once. */
function near(x0: number, x1: number, z0: number, z1: number): Box[] {
  const list = active.def.colliders
  const g = gridOf(list)
  if (++g.mark === 0xffffffff) {
    g.stamp.fill(0)
    g.mark = 1
  }
  const out: Box[] = []
  for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
    for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
      const c = g.cells.get(key(i, j))
      if (c)
        for (const k of c)
          if (g.stamp[k] !== g.mark) {
            g.stamp[k] = g.mark
            out.push(list[k])
          }
    }
  return out
}

/** Push a circle (the player) out of any static AABB it overlaps, in XZ. */
export function resolveCircle(pos: THREE.Vector3, r: number) {
  for (let pass = 0; pass < 2; pass++) {
    for (const b of near(pos.x - r - 0.1, pos.x + r + 0.1, pos.z - r - 0.1, pos.z + r + 0.1)) {
      if (b.min[1] > pos.y + 1.6 || b.max[1] < pos.y + 0.3) continue
      const cx = Math.min(Math.max(pos.x, b.min[0]), b.max[0])
      const cz = Math.min(Math.max(pos.z, b.min[2]), b.max[2])
      const dx = pos.x - cx
      const dz = pos.z - cz
      const d2 = dx * dx + dz * dz
      if (d2 >= r * r) continue
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2)
        pos.x += (dx / d) * (r - d)
        pos.z += (dz / d) * (r - d)
      } else {
        const l = pos.x - b.min[0]
        const rr = b.max[0] - pos.x
        const n = pos.z - b.min[2]
        const s = b.max[2] - pos.z
        const m = Math.min(l, rr, n, s)
        if (m === l) pos.x = b.min[0] - r
        else if (m === rr) pos.x = b.max[0] + r
        else if (m === n) pos.z = b.min[2] - r
        else pos.z = b.max[2] + r
      }
    }
  }
}

/** Distance along a ray to the first static AABB, for camera collision. */
export function rayDistance(o: THREE.Vector3, d: THREE.Vector3, max: number) {
  let best = max
  const ex = o.x + d.x * max
  const ez = o.z + d.z * max
  for (const b of near(Math.min(o.x, ex), Math.max(o.x, ex), Math.min(o.z, ez), Math.max(o.z, ez))) {
    let tmin = 0
    let tmax = best
    let hit = true
    for (let a = 0; a < 3; a++) {
      const oa = a === 0 ? o.x : a === 1 ? o.y : o.z
      const da = a === 0 ? d.x : a === 1 ? d.y : d.z
      if (Math.abs(da) < 1e-8) {
        if (oa < b.min[a] || oa > b.max[a]) {
          hit = false
          break
        }
      } else {
        let t1 = (b.min[a] - oa) / da
        let t2 = (b.max[a] - oa) / da
        if (t1 > t2) [t1, t2] = [t2, t1]
        tmin = Math.max(tmin, t1)
        tmax = Math.min(tmax, t2)
        if (tmin > tmax) {
          hit = false
          break
        }
      }
    }
    if (hit && tmin > 0.05 && tmin < best) best = tmin
  }
  return best
}

/** A circle at (x, z) on the ground there, pushed out of anything solid: where it can stand. */
export function pushOut(x: number, z: number, r: number): [number, number] {
  const p = { x, y: active.def.ground(x, z), z }
  resolveCircle(p as THREE.Vector3, r)
  return [p.x, p.z]
}
