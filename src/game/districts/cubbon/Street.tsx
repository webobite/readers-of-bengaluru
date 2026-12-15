'use client'

import * as THREE from 'three'
import { useMemo } from 'react'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { C } from '@/lib/palette'
import { BASE } from '../../layout'
import { lampMat, mat } from '../../materials'
import { STREET } from './streetMap'
import { heightAt } from './terrain'
import type { Barrier, Crossing, Furniture, Gate, Signal, StreetMap } from './street'

// Draws the walls, fences, gates and street furniture of street.ts on the sloping ground. Everything
// is built into a few merged meshes per material and per patch of map (so what's off screen is
// skipped), outside StaticMerge: a wall's pieces follow the slope along their length; posts, lamps
// and benches stand upright on the ground under them.

const CHUNK = 90
type Piece = { s: [number, number, number]; p: [number, number, number]; m: THREE.Material; r?: number }

class Builder {
  parts = new Map<THREE.Material, Map<string, THREE.BufferGeometry[]>>()
  private add(m: THREE.Material, g: THREE.BufferGeometry, x: number, z: number) {
    const key = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`
    let byChunk = this.parts.get(m)
    if (!byChunk) this.parts.set(m, (byChunk = new Map()))
    const list = byChunk.get(key)
    if (list) list.push(g)
    else byChunk.set(key, [g])
  }
  /**
   * A box at (x, z) turned by yaw. With `follow`, every corner sits on the ground under it (a wall
   * along a slope); otherwise the whole box is lifted by the ground at its middle (a post).
   */
  box(m: THREE.Material, sx: number, sy: number, sz: number, x: number, y: number, z: number, yaw: number, follow = false) {
    const g = new THREE.BoxGeometry(sx, sy, sz).toNonIndexed()
    g.deleteAttribute('uv')
    g.applyMatrix4(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, BASE + y, z))
    const pos = g.getAttribute('position') as THREE.BufferAttribute
    const lift = heightAt(x, z)
    for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + (follow ? heightAt(pos.getX(i), pos.getZ(i)) : lift))
    this.add(m, g, x, z)
  }
  /** A set of pieces placed about a point, local +Z turned to yaw, all standing on the ground there. */
  place(pieces: Piece[], x: number, z: number, yaw: number) {
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    for (const q of pieces) {
      const [lx, ly, lz] = q.p
      this.box(q.m, q.s[0], q.s[1], q.s[2], x + lx * c + lz * s, ly, z - lx * s + lz * c, yaw + (q.r ?? 0))
    }
  }
  meshes() {
    const out: { key: string; geo: THREE.BufferGeometry; m: THREE.Material }[] = []
    for (const [m, byChunk] of this.parts)
      for (const [chunk, list] of byChunk) {
        const geo = mergeGeometries(list)
        list.forEach((g) => g.dispose())
        if (!geo) continue
        geo.computeVertexNormals()
        geo.computeBoundingSphere()
        out.push({ key: `${m.uuid}:${chunk}`, geo, m })
      }
    return out
  }
}

// --- materials -------------------------------------------------------------------------------------------

const M = {
  plaster: () => mat(C.WALL_WHITE),
  stone: () => mat('#A39C90', { rough: 0.95 }),
  brick: () => mat(C.TERRACOTTA),
  concrete: () => mat(C.CONCRETE_AGED),
  cap: () => mat(C.CONCRETE_WARM),
  rail: () => mat(C.RAIL_GREEN, { rough: 0.5, metal: 0.25, grade: false }),
  wire: () => mat('#7E8580', { rough: 0.6, metal: 0.4, grade: false }),
  steel: () => mat(C.GRILLE, { rough: 0.45, metal: 0.45, grade: false }),
  hedge: () => mat(C.LEAF_DEEP, { rough: 0.95, grade: false }),
  wood: () => mat(C.WOOD, { rough: 0.8 }),
  seat: () => mat('#8F8E8A', { rough: 0.5 }),
  bmtc: () => mat(C.BMTC_BLUE, { rough: 0.5, metal: 0.2, grade: false }),
  roof: () => mat(C.ROOF_TILE),
  dark: () => mat('#22242A', { rough: 0.5, grade: false }),
  yellow: () => mat(C.KERB_YELLOW, { rough: 0.6, grade: false }),
  paint: () => mat(C.ROAD_PAINT, { rough: 0.7, grade: false }),
  red: () => mat('#C8362E', { rough: 0.3, grade: false, emissive: '#C8362E', emissiveIntensity: 0.35 }),
  amber: () => mat('#D99A2B', { rough: 0.3, grade: false, emissive: '#D99A2B', emissiveIntensity: 0.15 }),
  green: () => mat('#2E9E5B', { rough: 0.3, grade: false, emissive: '#2E9E5B', emissiveIntensity: 0.15 }),
}
const wallMat = (material?: string) =>
  /stone|granite|rock/.test(material ?? '') ? M.stone() : /brick/.test(material ?? '') ? M.brick() : /concrete/.test(material ?? '') ? M.concrete() : M.plaster()

// --- walls, fences, hedges ---------------------------------------------------------------------------------

function eachPiece(run: [number, number][], f: (mx: number, mz: number, len: number, yaw: number, along: number) => void) {
  let along = 0
  for (let i = 0; i < run.length - 1; i++) {
    const [ax, az] = run[i]
    const [bx, bz] = run[i + 1]
    const len = Math.hypot(bx - ax, bz - az)
    if (len < 1e-3) continue
    f((ax + bx) / 2, (az + bz) / 2, len, Math.atan2(bx - ax, bz - az), along)
    along += len
  }
}
/** Points every `step` metres along a run (for posts and piers), with the run's direction there. */
function every(run: [number, number][], step: number, f: (x: number, z: number, yaw: number) => void) {
  let next = 0
  let along = 0
  for (let i = 0; i < run.length - 1; i++) {
    const [ax, az] = run[i]
    const [bx, bz] = run[i + 1]
    const len = Math.hypot(bx - ax, bz - az)
    while (next <= along + len + 1e-6) {
      const t = len ? (next - along) / len : 0
      f(ax + (bx - ax) * t, az + (bz - az) * t, Math.atan2(bx - ax, bz - az))
      next += step
    }
    along += len
  }
  // always a post at the far end
  const [lx, lz] = run[run.length - 1]
  const [px, pz] = run[run.length - 2]
  if (next - step < along - step * 0.4) f(lx, lz, Math.atan2(lx - px, lz - pz))
}

function barrier(b: Builder, w: Barrier) {
  const h = w.h
  for (const run of w.runs) {
    if (w.kind === 'wall' || w.kind === 'retaining') {
      const m = wallMat(w.material)
      // sunk 0.3 m so no gap shows where the ground falls away
      eachPiece(run, (x, z, len, yaw) => {
        b.box(m, 0.32, h + 0.3, len + 0.04, x, h / 2 - 0.15, z, yaw, true)
        if (w.kind === 'wall') b.box(M.cap(), 0.42, 0.1, len + 0.06, x, h + 0.05, z, yaw, true)
      })
      if (w.kind === 'wall') every(run, 3.2, (x, z, yaw) => b.box(m, 0.48, h + 0.4, 0.48, x, (h + 0.1) / 2 - 0.15, z, yaw))
    } else if (w.kind === 'jersey' || w.kind === 'kerb') {
      // a concrete road barrier, or a mapped raised kerb or median: a low block along the run
      const wide = w.kind === 'jersey' ? 0.55 : 0.3
      eachPiece(run, (x, z, len, yaw) => b.box(M.cap(), wide, h + 0.1, len + 0.04, x, h / 2 - 0.05, z, yaw, true))
    } else if (w.kind === 'hedge') {
      eachPiece(run, (x, z, len, yaw) => b.box(M.hedge(), 0.9, h + 0.2, len + 0.1, x, h / 2 - 0.1, z, yaw, true))
    } else {
      // fence: posts, a top and bottom rail, and pickets (or a wire panel for chain-link)
      const post = w.kind === 'guard' ? M.steel() : w.kind === 'chain' ? M.wire() : M.rail()
      every(run, 2.6, (x, z, yaw) => b.box(post, 0.1, h + 0.25, 0.1, x, (h + 0.25) / 2 - 0.15, z, yaw))
      eachPiece(run, (x, z, len, yaw) => {
        b.box(post, 0.06, 0.07, len + 0.04, x, h - 0.06, z, yaw, true)
        if (w.kind !== 'guard') b.box(post, 0.06, 0.07, len + 0.04, x, 0.18, z, yaw, true)
        if (w.kind === 'chain') b.box(M.wire(), 0.02, h - 0.3, len, x, h / 2, z, yaw, true)
      })
      if (w.kind === 'fence') every(run, 0.3, (x, z, yaw) => b.box(M.rail(), 0.035, h - 0.25, 0.035, x, h / 2, z, yaw))
    }
  }
}

function gate(b: Builder, g: Gate) {
  const half = g.w / 2
  const along = (d: number): [number, number] => [g.x + Math.sin(g.yaw) * d, g.z + Math.cos(g.yaw) * d]
  if (g.kind === 'opening') return
  if (g.kind === 'turnstile') {
    b.place(
      [
        { s: [0.12, 1.0, 0.12], p: [0, 0.5, 0], m: M.steel() },
        { s: [0.9, 0.05, 0.05], p: [0, 0.95, 0], m: M.steel() },
        { s: [0.05, 0.05, 0.9], p: [0, 0.95, 0], m: M.steel() },
      ],
      g.x,
      g.z,
      0,
    )
    return
  }
  // two piers with caps either side of the opening
  for (const d of [-half - 0.35, half + 0.35]) {
    const [x, z] = along(d)
    b.box(M.plaster(), 0.7, 2.7, 0.7, x, 1.2, z, g.yaw)
    b.box(M.cap(), 0.86, 0.14, 0.86, x, 2.62, z, g.yaw)
  }
  if (g.kind === 'lift') {
    // the boom stands raised beside the opening
    const [x, z] = along(-half - 0.35)
    b.box(M.yellow(), 0.1, g.w, 0.1, x + Math.cos(g.yaw) * 0.45, 2.7 + g.w / 2 - 0.2, z - Math.sin(g.yaw) * 0.45, g.yaw)
  } else if (g.closed) {
    // two iron leaves, shut
    for (const d of [-half / 2, half / 2]) {
      const [x, z] = along(d)
      b.box(M.steel(), 0.06, 1.9, half - 0.04, x, 1.0, z, g.yaw)
    }
  } else {
    // two iron leaves, swung open against the wall
    for (const s of [-1, 1]) {
      const [x, z] = along(s * (half - 0.05))
      const nx = Math.cos(g.yaw)
      const nz = -Math.sin(g.yaw)
      b.box(M.steel(), 0.06, 1.9, half - 0.1, x + nx * (half / 2), 1.0, z + nz * (half / 2), g.yaw + Math.PI / 2)
    }
  }
}

// --- furniture ---------------------------------------------------------------------------------------------

const FURNITURE: Record<Furniture['kind'], () => Piece[]> = {
  lamp: () => [
    { s: [0.18, 0.5, 0.18], p: [0, 0.1, 0], m: M.concrete() },
    { s: [0.12, 6.2, 0.12], p: [0, 3.2, 0], m: M.steel() },
    { s: [0.08, 0.08, 1.4], p: [0, 6.2, 0.65], m: M.steel() },
    { s: [0.3, 0.12, 0.5], p: [0, 6.12, 1.3], m: lampMat() },
  ],
  bench: () => [
    { s: [0.18, 0.5, 0.5], p: [-0.75, 0.2, 0], m: M.concrete() },
    { s: [0.18, 0.5, 0.5], p: [0.75, 0.2, 0], m: M.concrete() },
    { s: [2.1, 0.12, 0.6], p: [0, 0.5, 0], m: M.seat() },
  ],
  bin: () => [
    { s: [0.08, 0.9, 0.08], p: [0, 0.4, -0.25], m: M.steel() },
    { s: [0.45, 0.6, 0.45], p: [0, 0.6, 0], m: M.rail() },
  ],
  water: () => [
    { s: [0.4, 1.0, 0.4], p: [0, 0.45, 0], m: M.stone() },
    { s: [0.06, 0.06, 0.2], p: [0, 0.85, 0.25], m: M.steel() },
    { s: [0.5, 0.12, 0.4], p: [0, 0.2, 0.4], m: M.concrete() },
  ],
  bus: () => [
    // a pole with a blank BMTC plate (the stop's name is the signs' job, and only where the map names it)
    { s: [0.1, 2.9, 0.1], p: [0, 1.35, 0], m: M.steel() },
    { s: [0.7, 0.5, 0.05], p: [0, 2.6, 0.06], m: M.bmtc() },
  ],
  shelter: () => [
    ...[-1.3, 1.3].flatMap((x) =>
      [-1.1, 1.1].map((z): Piece => ({ s: [0.14, 2.6, 0.14], p: [x, 1.2, z], m: M.wood() })),
    ),
    { s: [3.3, 0.14, 2.9], p: [0, 2.55, 0], m: M.roof() },
    { s: [2.2, 0.1, 0.5], p: [0, 0.45, -0.7], m: M.wood() },
  ],
  bikes: () => [-1, -0.5, 0, 0.5, 1].flatMap((x): Piece[] => [
    { s: [0.05, 0.8, 0.05], p: [x, 0.3, -0.3], m: M.steel() },
    { s: [0.05, 0.8, 0.05], p: [x, 0.3, 0.3], m: M.steel() },
    { s: [0.05, 0.05, 0.65], p: [x, 0.7, 0], m: M.steel() },
  ]),
  picnic: () => [
    { s: [1.8, 0.08, 0.8], p: [0, 0.75, 0], m: M.wood() },
    { s: [1.8, 0.06, 0.3], p: [0, 0.45, -0.65], m: M.wood() },
    { s: [1.8, 0.06, 0.3], p: [0, 0.45, 0.65], m: M.wood() },
    { s: [0.1, 0.8, 1.6], p: [-0.7, 0.3, 0], m: M.wood() },
    { s: [0.1, 0.8, 1.6], p: [0.7, 0.3, 0], m: M.wood() },
  ],
  bollard: () => [
    { s: [0.22, 1.0, 0.22], p: [0, 0.35, 0], m: M.concrete() },
    { s: [0.24, 0.12, 0.24], p: [0, 0.7, 0], m: M.yellow() },
  ],
}

/** A bus shelter: pad, posts, a sloped blue roof, a back panel and a bench. +Z faces the road. */
const SHELTER: () => Piece[] = () => [
  { s: [4.8, 0.3, 2.0], p: [0, -0.05, 0], m: M.concrete() },
  ...[-2.1, 2.1].flatMap((x): Piece[] => [
    { s: [0.12, 2.65, 0.12], p: [x, 1.37, -0.8], m: M.steel() },
    { s: [0.1, 2.55, 0.1], p: [x, 1.33, 0.75], m: M.steel() },
  ]),
  { s: [5.2, 0.16, 2.4], p: [0, 2.72, 0], m: M.bmtc() },
  { s: [4.2, 1.7, 0.06], p: [0, 1.15, -0.82], m: M.steel() },
  { s: [3.2, 0.08, 0.45], p: [-0.3, 0.5, -0.5], m: M.steel() },
]

function signal(b: Builder, s: Signal) {
  b.place(
    [
      { s: [0.16, 4.2, 0.16], p: [0, 1.95, 0], m: M.yellow() },
      ...[0.6, 1.6, 2.6].map((y): Piece => ({ s: [0.17, 0.08, 0.17], p: [0, y, 0], m: M.dark() })),
      { s: [0.38, 1.05, 0.28], p: [0, 3.6, 0.2], m: M.dark() },
      { s: [0.22, 0.22, 0.04], p: [0, 3.92, 0.35], m: M.red() },
      { s: [0.22, 0.22, 0.04], p: [0, 3.6, 0.35], m: M.amber() },
      { s: [0.22, 0.22, 0.04], p: [0, 3.28, 0.35], m: M.green() },
    ],
    s.x,
    s.z,
    s.yaw,
  )
}

function crossing(b: Builder, c: Crossing) {
  // white bars across the road, 0.5 m wide, 0.5 m apart, laid on the road's draped surface
  const ux = Math.sin(c.yaw)
  const uz = Math.cos(c.yaw)
  const nx = uz
  const nz = -ux
  const n = Math.floor(c.w / 1)
  for (let k = 0; k < n; k++) {
    const d = -c.w / 2 + 0.5 + k * 1
    b.box(M.paint(), 0.5, 0.02, 2.6, c.x + nx * d, 0.1, c.z + nz * d, c.yaw, true)
  }
}

/** Every wall, gate and street thing as merged meshes, per material and patch of map. */
export function buildStreet(street: StreetMap) {
  const b = new Builder()
  for (const w of street.barriers) barrier(b, w)
  for (const g of street.gates) gate(b, g)
  for (const f of street.furniture) b.place(f.kind === 'bus' && f.shelter ? SHELTER() : FURNITURE[f.kind](), f.x, f.z, f.yaw)
  for (const s of street.signals) signal(b, s)
  for (const c of street.crossings) crossing(b, c)
  return b.meshes()
}

export function CubbonStreet() {
  const meshes = useMemo(() => buildStreet(STREET), [])
  return (
    <group>
      {meshes.map(({ key, geo, m }) => (
        <mesh key={key} geometry={geo} material={m} castShadow receiveShadow />
      ))}
    </group>
  )
}
