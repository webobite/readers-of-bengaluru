import type * as THREE from 'three'

// Live positions of people in the district — used for player collision now,
// proximity + interaction in Phase 4.

export const bodies = new Map<string, THREE.Vector3>()

/** The player's live position (so people can turn to face you) and pose (sent to the live city). */
export const player = { pos: null as THREE.Vector3 | null, facing: 0, anim: 'idle' as 'idle' | 'walk' | 'run' }

const BODY_R = 0.35

export function resolveBodies(pos: THREE.Vector3, r: number) {
  for (const [id, b] of bodies) {
    if (id === 'portal') continue // a travel target, not a person
    const dx = pos.x - b.x
    const dz = pos.z - b.z
    const min = r + BODY_R
    const d2 = dx * dx + dz * dz
    if (d2 >= min * min || d2 < 1e-8) continue
    const d = Math.sqrt(d2)
    pos.x += (dx / d) * (min - d)
    pos.z += (dz / d) * (min - d)
  }
}

/**
 * Cars, autos and buses as they drive, so you can't walk through one: each is a box `half` long each
 * way and `side` wide each way, turned to `yaw`. Street traffic writes these every frame; a vehicle
 * out of sight (in an underpass) is `hidden`.
 */
export type Vehicle = { x: number; z: number; yaw: number; half: number; side: number; hidden?: boolean }
export const vehicles: { list: Vehicle[] } = { list: [] }

/** Push a circle (the player) out of any vehicle it overlaps, in XZ. */
export function resolveVehicles(pos: { x: number; z: number }, r: number, list: Vehicle[] = vehicles.list) {
  for (const v of list) {
    if (v.hidden) continue
    const dx = pos.x - v.x
    const dz = pos.z - v.z
    if (Math.abs(dx) > v.half + r + 1 || Math.abs(dz) > v.half + r + 1) continue
    // into the vehicle's own frame: f along it, l across it
    const fx = Math.sin(v.yaw)
    const fz = Math.cos(v.yaw)
    const f = dx * fx + dz * fz
    const l = dx * fz - dz * fx
    const cf = Math.max(-v.half, Math.min(v.half, f))
    const cl = Math.max(-v.side, Math.min(v.side, l))
    let nf = f - cf
    let nl = l - cl
    const d = Math.hypot(nf, nl)
    if (d >= r) continue
    if (d < 1e-6) {
      // the centre is inside: out by the nearest side
      const out = [v.half - f, v.half + f, v.side - l, v.side + l]
      const m = Math.min(...out)
      nf = m === out[0] ? 1 : m === out[1] ? -1 : 0
      nl = m === out[2] ? 1 : m === out[3] ? -1 : 0
      const push = m + r
      pos.x += (nf * fx + nl * fz) * push
      pos.z += (nf * fz - nl * fx) * push
      continue
    }
    const push = r - d
    pos.x += ((nf * fx + nl * fz) / d) * push
    pos.z += ((nf * fz - nl * fx) / d) * push
  }
}

if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') {
  ;(window as unknown as { __bodies?: typeof bodies }).__bodies = bodies
}
