import { toGame } from './geo'
import type { OsmTrace, TracedLine } from './trace'

// Walls, fences, gates and street furniture for Cubbon Park, read straight from the OpenStreetMap
// trace (src/data/cubbon-osm.json; the "Trace Cubbon Park map" workflow fetches barrier ways, gate
// nodes and street-furniture nodes). Nothing here is made up: a wall, a bench or a lamp is drawn
// only where the map has one. What the map leaves out stays out, and docs/cubbon-walls-and-furniture.md
// says so. Street.tsx draws the result on the sloping ground.
//
// Two things are fitted to the game rather than copied: roads here are wider than the real ones
// (see WIDTH in trace.ts), so a fence that runs along a kerb is nudged off the widened road; and
// where a mapped path or road crosses a mapped wall with no gate on it, the wall gets an opening,
// because the path shows that people go through there.

type XZ = [number, number]
type LatLng = [number, number]

export type BarrierKind = 'wall' | 'retaining' | 'fence' | 'chain' | 'hedge' | 'guard' | 'jersey' | 'kerb'
export type Barrier = { id: number; kind: BarrierKind; h: number; material?: string; runs: XZ[][] }
export type GateKind = 'gate' | 'lift' | 'turnstile' | 'opening'
/** An opening in a wall or across a road. `yaw` is the direction the opening spans (along the wall). */
export type Gate = { id: number; kind: GateKind; x: number; z: number; yaw: number; w: number; closed: boolean }
export type FurnitureKind = 'lamp' | 'bench' | 'bin' | 'water' | 'bus' | 'shelter' | 'bikes' | 'picnic' | 'bollard'
/** One thing on the street. Its local +Z faces `yaw` (towards the road or path it serves). */
export type Furniture = { id: number; kind: FurnitureKind; x: number; z: number; yaw: number; shelter?: boolean }
/** One signal pole: its lights face `yaw`, towards the traffic coming at it. */
export type Signal = { id: number; x: number; z: number; yaw: number }
/** Zebra stripes across a road: `yaw` is the road's direction, `w` its width. */
export type Crossing = { id: number; x: number; z: number; yaw: number; w: number }
export type StreetMap = {
  barriers: Barrier[]
  gates: Gate[]
  furniture: Furniture[]
  signals: Signal[]
  crossings: Crossing[]
  /** How many of each kind the map had, for the notes and the tests. */
  counts: Record<string, number>
}

const BARRIER: Record<string, BarrierKind> = {
  wall: 'wall',
  city_wall: 'wall',
  retaining_wall: 'retaining',
  fence: 'fence',
  railing: 'fence',
  handrail: 'guard',
  guard_rail: 'guard',
  hedge: 'hedge',
  jersey_barrier: 'jersey',
  kerb: 'kerb',
  median: 'kerb',
}
/** Heights in metres (people and walls are life size in the game) when the map gives none. */
const DEFAULT_H: Record<BarrierKind, number> = { wall: 1.8, retaining: 0.9, fence: 1.4, chain: 1.8, hedge: 1.2, guard: 0.8, jersey: 0.8, kerb: 0.15 }
const GATE: Record<string, GateKind> = {
  gate: 'gate',
  swing_gate: 'gate',
  sliding_gate: 'gate',
  hampshire_gate: 'gate',
  wicket_gate: 'gate',
  kissing_gate: 'gate',
  lift_gate: 'lift',
  turnstile: 'turnstile',
  'full-height_turnstile': 'turnstile',
  entrance: 'opening',
  border_control: 'lift',
  toll_booth: 'lift',
}
const FURNITURE: [(t: Record<string, string>) => boolean, FurnitureKind][] = [
  [(t) => t.highway === 'street_lamp', 'lamp'],
  [(t) => t.amenity === 'bench' || t.leisure === 'bench', 'bench'],
  [(t) => t.amenity === 'waste_basket', 'bin'],
  [(t) => t.amenity === 'drinking_water', 'water'],
  [(t) => t.highway === 'bus_stop' || t.public_transport === 'platform', 'bus'],
  [(t) => t.amenity === 'shelter', 'shelter'],
  [(t) => t.amenity === 'bicycle_parking', 'bikes'],
  [(t) => t.leisure === 'picnic_table', 'picnic'],
  [(t) => t.barrier === 'bollard', 'bollard'],
]
/** Painted crossings; an unmarked crossing has nothing to draw. */
const PAINTED = new Set(['zebra', 'marked', 'uncontrolled', 'traffic_signals'])

const xz = ([lat, lng]: LatLng): XZ => {
  const p = toGame(lat, lng)
  return [p.x, p.z]
}
const height = (t: Record<string, string>, d: number) => {
  const v = parseFloat(t.height ?? '')
  return Number.isFinite(v) && v > 0.2 && v < 8 ? v : d
}

// --- a grid over the road and path segments, so every lookup only tests the few nearby ---------------

type Seg = { a: XZ; b: XZ; w: number; vehicle: boolean }
const CELL = 8
class SegGrid {
  cells = new Map<string, Seg[]>()
  constructor(lines: { pts: XZ[]; width: number }[], vehicle: boolean, other?: SegGrid) {
    if (other) this.cells = new Map([...other.cells].map(([k, v]) => [k, [...v]]))
    for (const l of lines)
      for (let i = 0; i < l.pts.length - 1; i++) {
        const s: Seg = { a: l.pts[i], b: l.pts[i + 1], w: l.width, vehicle }
        const pad = l.width / 2 + 2
        for (let gx = Math.floor((Math.min(s.a[0], s.b[0]) - pad) / CELL); gx <= Math.floor((Math.max(s.a[0], s.b[0]) + pad) / CELL); gx++)
          for (let gz = Math.floor((Math.min(s.a[1], s.b[1]) - pad) / CELL); gz <= Math.floor((Math.max(s.a[1], s.b[1]) + pad) / CELL); gz++) {
            const k = `${gx},${gz}`
            const c = this.cells.get(k)
            if (c) c.push(s)
            else this.cells.set(k, [s])
          }
      }
  }
  near(x: number, z: number) {
    return this.cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []
  }
}

/** The closest point on a segment, its distance, and the segment's unit direction. */
function project(x: number, z: number, { a, b }: Seg) {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const l2 = dx * dx + dz * dz || 1e-9
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2))
  const px = a[0] + dx * t
  const pz = a[1] + dz * t
  const l = Math.sqrt(l2)
  return { px, pz, d: Math.hypot(x - px, z - pz), ux: dx / l, uz: dz / l }
}

function nearest(grid: SegGrid, x: number, z: number, only?: (s: Seg) => boolean) {
  let best: (ReturnType<typeof project> & { s: Seg }) | null = null
  for (const s of grid.near(x, z)) {
    if (only && !only(s)) continue
    const p = project(x, z, s)
    if (!best || p.d - s.w / 2 < best.d - best.s.w / 2) best = { ...p, s }
  }
  return best
}

/** Move a point off every road or path ribbon it sits on, to `clear` beyond the ribbon's edge. */
function pushOff(grid: SegGrid, x: number, z: number, clear: number): XZ {
  for (let pass = 0; pass < 3; pass++) {
    let moved = false
    for (const s of grid.near(x, z)) {
      const p = project(x, z, s)
      const reach = s.w / 2 + clear
      if (p.d >= reach) continue
      // on the centre line itself: step to the left of the way
      const nx = p.d > 1e-3 ? (x - p.px) / p.d : p.uz
      const nz = p.d > 1e-3 ? (z - p.pz) / p.d : -p.ux
      x = p.px + nx * reach
      z = p.pz + nz * reach
      moved = true
    }
    if (!moved) break
  }
  return [x, z]
}

function crossPoint(p: XZ, q: XZ, a: XZ, b: XZ): XZ | null {
  const rx = q[0] - p[0]
  const rz = q[1] - p[1]
  const sx = b[0] - a[0]
  const sz = b[1] - a[1]
  const den = rx * sz - rz * sx
  if (Math.abs(den) < 1e-9) return null
  const t = ((a[0] - p[0]) * sz - (a[1] - p[1]) * sx) / den
  const u = ((a[0] - p[0]) * rz - (a[1] - p[1]) * rx) / den
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [p[0] + rx * t, p[1] + rz * t] : null
}

/** A line every metre or so, keeping its own corners. */
function densify(pts: XZ[], step = 1): XZ[] {
  const out: XZ[] = [pts[0]]
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i]
    const [bx, bz] = pts[i + 1]
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step))
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n])
  }
  return out
}

const yawOf = (dx: number, dz: number) => Math.atan2(dx, dz)

/** Off every road or path ribbon by at least `clear`. */
const offWays = (grid: SegGrid, x: number, z: number, clear: number) => grid.near(x, z).every((s) => project(x, z, s).d >= s.w / 2 + clear)

/**
 * Where the widened road leaves no room (a bus stop pushed off it lands inside a building), the
 * nearest spot within 8 m that is clear of buildings and off the roads and paths; null if none.
 */
function roomNear(grid: SegGrid, x: number, z: number, clear: number, blocked: (x: number, z: number) => boolean): XZ | null {
  if (!blocked(x, z)) return [x, z]
  for (let r = 0.5; r <= 8; r += 0.5)
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2
      const px = x + Math.cos(a) * r
      const pz = z + Math.sin(a) * r
      if (!blocked(px, pz) && offWays(grid, px, pz, clear)) return [px, pz]
    }
  return null
}

export function streetFrom(
  trace: OsmTrace,
  roads: TracedLine[],
  paths: TracedLine[],
  half: number,
  /** Is this spot inside a building or another solid thing? */
  blocked: (x: number, z: number) => boolean = () => false,
): StreetMap {
  const counts: Record<string, number> = {}
  const count = (k: string) => (counts[k] = (counts[k] ?? 0) + 1)
  const inside = ([x, z]: XZ, pad = 0) => Math.abs(x) < half + pad && Math.abs(z) < half + pad
  const roadGrid = new SegGrid(roads, true)
  const allGrid = new SegGrid(paths, false, roadGrid)

  // --- barrier ways and gate nodes ---------------------------------------------------------------------
  const ways: { id: number; kind: BarrierKind; h: number; material?: string; pts: XZ[] }[] = []
  const gateNodes: { id: number; kind: GateKind; at: XZ; closed: boolean }[] = []
  const nodes: { id: number; tags: Record<string, string>; at: XZ }[] = []
  for (const el of trace.elements) {
    const t = el.tags
    if (el.type === 'way' && t.barrier && BARRIER[t.barrier] && !t.building) {
      let kind = BARRIER[t.barrier]
      if (kind === 'fence' && /chain|wire|mesh/.test(t.material ?? '')) kind = 'chain'
      const pts = el.geometry.map(xz)
      if (pts.length < 2 || !pts.some((p) => inside(p, 5))) continue
      count(`barrier:${t.barrier}`)
      ways.push({ id: el.id, kind, h: height(t, DEFAULT_H[kind]), ...(t.material ? { material: t.material } : {}), pts })
    } else if (el.type === 'node') {
      const at = xz(el.at)
      if (!inside(at, 5)) continue
      const g = t.barrier && GATE[t.barrier]
      if (g) {
        count(`gate:${t.barrier}`)
        gateNodes.push({ id: el.id, kind: g, at, closed: g === 'gate' && (t.access === 'private' || t.access === 'no') })
      } else nodes.push({ id: el.id, tags: t, at })
    }
  }

  // --- gates: on a wall they open it; across a road they span the road ------------------------------------
  const gates: Gate[] = []
  const gapsOf = new Map<number, { at: XZ; r: number }[]>()
  for (const g of gateNodes) {
    const [x, z] = g.at
    // the way the gate stands on: the road or path whose centre line passes closest (a gate on a
    // footpath beside a road is a footpath gate, not a road one)
    let road: (ReturnType<typeof project> & { s: Seg }) | null = null
    for (const s of allGrid.near(x, z)) {
      const p = project(x, z, s)
      if (p.d < 1.2 && (!road || p.d < road.d)) road = { ...p, s }
    }
    // never narrower than 4.6 m between the piers: at 1:6 a park gate has to let people round a tree in it
    const w = Math.max(4.6, road ? road.s.w + 0.8 : 0)
    // a closed private gate is drawn shut, unless traffic runs through it on a public road
    const closed = g.closed && !road?.s.vehicle
    let host: { id: number; ux: number; uz: number } | null = null
    let bestD = 1
    for (const wy of ways)
      for (let i = 0; i < wy.pts.length - 1; i++) {
        const p = project(x, z, { a: wy.pts[i], b: wy.pts[i + 1], w: 0, vehicle: false })
        if (p.d < bestD) {
          bestD = p.d
          host = { id: wy.id, ux: p.ux, uz: p.uz }
        }
      }
    if (host) {
      const list = gapsOf.get(host.id) ?? []
      gapsOf.set(host.id, list)
      // the wall is moved off a widened road beside it (below), so its gate moves with it; a gate with
      // a road running through it stays on that road
      let [gx, gz] = road?.s.vehicle ? [x, z] : pushOff(roadGrid, x, z, 0.35)
      // and if a tree or a post stands in the opening there, it slides along the wall (up to 3 m) to
      // where the opening is clear
      const clearAt = (cx: number, cz: number) => {
        // the opening and a metre either side of it, where people walk up to it and away
        for (let d = -w / 2 + 0.6; d <= w / 2 - 0.6; d += 0.5)
          for (const e of [-1, 0, 1]) if (blocked(cx + host!.ux * d - host!.uz * e, cz + host!.uz * d + host!.ux * e)) return false
        return true
      }
      for (const off of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2, 2.5, -2.5, 3, -3])
        if (clearAt(gx + host.ux * off, gz + host.uz * off)) {
          gx += host.ux * off
          gz += host.uz * off
          break
        }
      list.push({ at: [gx, gz], r: w / 2 + 0.2 })
      gates.push({ id: g.id, kind: g.kind, x: gx, z: gz, yaw: yawOf(host.ux, host.uz), w, closed })
    } else if (road) {
      // a lone gate across a road (a car park's barrier): it spans the road
      gates.push({ id: g.id, kind: g.kind, x, z, yaw: yawOf(-road.uz, road.ux), w, closed })
    } else gates.push({ id: g.id, kind: g.kind, x, z, yaw: 0, w: 4.6, closed })
  }

  // --- barriers: open where gates and crossing paths are, nudged off the widened roads ---------------------
  const barriers: Barrier[] = []
  for (const wy of ways) {
    // gate openings are where the gates are drawn (after the wall moves off a road); openings for
    // paths that cross the wall are where the map has them
    const gateGaps = gapsOf.get(wy.id) ?? []
    const gaps: { at: XZ; r: number }[] = []
    for (let i = 0; i < wy.pts.length - 1; i++) {
      const a = wy.pts[i]
      const b = wy.pts[i + 1]
      const seen = new Set<Seg>()
      for (const c of [a, b, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as XZ])
        for (const s of allGrid.near(c[0], c[1])) {
          if (seen.has(s)) continue
          seen.add(s)
          const at = crossPoint(a, b, s.a, s.b)
          if (at && ![...gaps, ...gateGaps].some((g) => Math.hypot(g.at[0] - at[0], g.at[1] - at[1]) < g.r + 3)) gaps.push({ at, r: Math.max(1.9, s.w / 2 + 0.5) })
        }
    }
    const runs: XZ[][] = []
    let run: XZ[] = []
    for (const p of densify(wy.pts)) {
      // off the widened roads only: footpaths often run on both sides of a park fence, with no room to move it
      const q = pushOff(roadGrid, p[0], p[1], wy.kind === 'hedge' ? 0.7 : 0.35)
      const open =
        gaps.some((g) => Math.hypot(g.at[0] - p[0], g.at[1] - p[1]) < g.r) ||
        gateGaps.some((g) => Math.hypot(g.at[0] - q[0], g.at[1] - q[1]) < g.r) ||
        !inside(p, 2)
      if (open) {
        if (run.length > 1) runs.push(run)
        run = []
        continue
      }
      run.push(q)
    }
    if (run.length > 1) runs.push(run)
    const kept = runs.filter((r) => r.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - r[i - 1][0], p[1] - r[i - 1][1]) : 0), 0) > 0.6)
    if (kept.length) barriers.push({ id: wy.id, kind: wy.kind, h: wy.h, ...(wy.material ? { material: wy.material } : {}), runs: kept })
  }

  // --- street furniture, signals and crossings ----------------------------------------------------------
  const furniture: Furniture[] = []
  const signals: Signal[] = []
  const crossings: Crossing[] = []
  for (const n of nodes) {
    const t = n.tags
    const [x, z] = n.at
    if (t.highway === 'traffic_signals') {
      count('signals')
      for (const p of signalPoles(roadGrid, n.id, x, z)) {
        const spot = roomNear(roadGrid, p.x, p.z, 0.3, blocked)
        if (spot) signals.push({ ...p, x: spot[0], z: spot[1] })
        else count('noRoom:signal')
      }
      continue
    }
    if (t.highway === 'crossing') {
      count(`crossing:${t.crossing ?? 'untagged'}`)
      if (!PAINTED.has(t.crossing ?? '')) continue
      const r = nearest(roadGrid, x, z, (s) => s.vehicle)
      if (r && r.d < r.s.w / 2 + 3) crossings.push({ id: n.id, x: r.px, z: r.pz, yaw: yawOf(r.ux, r.uz), w: r.s.w })
      continue
    }
    const kind = FURNITURE.find(([f]) => f(t))?.[1]
    if (!kind) continue
    count(kind)
    const clear = kind === 'bus' ? 1.6 : kind === 'lamp' ? 0.4 : kind === 'bollard' ? 0 : 0.6
    // bollards stand where they're mapped (often across a path, to stop cars); the rest step off the ribbon
    const off = kind === 'bollard' ? ([x, z] as XZ) : pushOff(kind === 'bus' ? roadGrid : allGrid, x, z, clear)
    const spot = kind === 'bollard' ? off : roomNear(kind === 'bus' ? roadGrid : allGrid, off[0], off[1], clear, blocked)
    if (!spot) {
      count(`noRoom:${kind}`)
      continue
    }
    const [px, pz] = spot
    const to = nearest(kind === 'bus' ? roadGrid : allGrid, px, pz) ?? nearest(allGrid, px, pz)
    const yaw = to && to.d > 1e-3 ? yawOf(to.px - px, to.pz - pz) : 0
    furniture.push({ id: n.id, kind, x: px, z: pz, yaw, ...(t.shelter === 'yes' ? { shelter: true } : {}) })
  }
  return { barriers, gates, furniture, signals, crossings, counts }
}

/** Poles at a signalled junction: one on the left kerb of each road coming in (traffic keeps left). */
function signalPoles(grid: SegGrid, id: number, x: number, z: number): Signal[] {
  const arms: { dx: number; dz: number; w: number }[] = []
  for (const s of grid.near(x, z)) {
    if (!s.vehicle) continue
    const p = project(x, z, s)
    if (p.d > s.w / 2 + 1) continue
    // the road leaves the signal both ways unless the signal is at the segment's end
    for (const end of [s.a, s.b]) {
      const dx = end[0] - x
      const dz = end[1] - z
      const l = Math.hypot(dx, dz)
      if (l < 1) continue
      const d = { dx: dx / l, dz: dz / l, w: s.w }
      if (!arms.some((a) => a.dx * d.dx + a.dz * d.dz > 0.9)) arms.push(d)
    }
  }
  if (!arms.length) return [{ id, x, z, yaw: 0 }]
  const across = Math.max(...arms.map((a) => a.w)) / 2 + 1
  return arms.slice(0, 4).map((a) => {
    // a car coming in heads along -d, and the left of a heading (tx, tz) is (tz, -tx): (-dz, dx)
    const lx = -a.dz
    const lz = a.dx
    const off = a.w / 2 + 0.6
    return { id, x: x + a.dx * across + lx * off, z: z + a.dz * across + lz * off, yaw: yawOf(a.dx, a.dz) }
  })
}
