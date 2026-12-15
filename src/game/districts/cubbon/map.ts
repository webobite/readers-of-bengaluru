import raw from '@/data/cubbon-osm.json'
import { DISTRICT_BOUNDS } from '@shared/net/config'
import { convert, type OsmTrace, type TracedArea, type TracedLine, type TracedPoint, type TracedTree } from './trace'
import { CITED, toGame } from './geo'

// The whole of Cubbon Park and its edges, from the OpenStreetMap trace (src/data/cubbon-osm.json,
// run by the "Trace Cubbon Park map" workflow). Data © OpenStreetMap contributors, ODbL.
//
// This file only reads the trace: where things are, how big, which way they face. layout.ts
// places the hand-built models and the game's own additions on top, and World.tsx draws it.

export const HALF = DISTRICT_BOUNDS.cubbon
/** Things further out than this are left to the distant city (Background). */
export const LIMIT = HALF - 3

const CONVERTED = convert(raw as unknown as OsmTrace)
export const ATTRIBUTION = (raw as unknown as OsmTrace).attribution

export type XZ = [number, number]

// --- shape helpers -------------------------------------------------------------------------------

export const centroid = (ring: XZ[]): XZ => [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length]

export function inRing(x: number, z: number, ring: XZ[]) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i]
    const [xj, zj] = ring[j]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

export function bounds(ring: XZ[]) {
  let x0 = Infinity
  let x1 = -Infinity
  let z0 = Infinity
  let z1 = -Infinity
  for (const [x, z] of ring) {
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    z0 = Math.min(z0, z)
    z1 = Math.max(z1, z)
  }
  return { x0, x1, z0, z1 }
}

/** The smallest turned rectangle around a shape: centre, the long side's direction, and its size. */
export function minRect(ring: XZ[]) {
  let best = { area: Infinity, cx: 0, cz: 0, ux: 1, uz: 0, long: 0, short: 0 }
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i]
    const [bx, bz] = ring[(i + 1) % ring.length]
    const len = Math.hypot(bx - ax, bz - az)
    if (len < 1e-6) continue
    const ux = (bx - ax) / len
    const uz = (bz - az) / len
    let a0 = Infinity
    let a1 = -Infinity
    let b0 = Infinity
    let b1 = -Infinity
    for (const [x, z] of ring) {
      const a = x * ux + z * uz
      const b = -x * uz + z * ux
      a0 = Math.min(a0, a)
      a1 = Math.max(a1, a)
      b0 = Math.min(b0, b)
      b1 = Math.max(b1, b)
    }
    const area = (a1 - a0) * (b1 - b0)
    if (area < best.area) {
      const am = (a0 + a1) / 2
      const bm = (b0 + b1) / 2
      const longA = a1 - a0 >= b1 - b0
      best = {
        area,
        cx: am * ux - bm * uz,
        cz: am * uz + bm * ux,
        // report the long side's direction
        ux: longA ? ux : -uz,
        uz: longA ? uz : ux,
        long: Math.max(a1 - a0, b1 - b0),
        short: Math.min(a1 - a0, b1 - b0),
      }
    }
  }
  return best
}

export function segDist(x: number, z: number, [ax, az]: XZ, [bx, bz]: XZ) {
  const dx = bx - ax
  const dz = bz - az
  const l2 = dx * dx + dz * dz
  const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0
  return Math.hypot(x - ax - t * dx, z - az - t * dz)
}

const within = (x: number, z: number, m = LIMIT) => Math.abs(x) < m && Math.abs(z) < m

// --- fitting the real map to a reader's scale -----------------------------------------------------
//
// Positions are at 1:6, but people and cars are drawn at their own size, so roads are drawn wider
// than 1:6 (trace.ts WIDTH). Three things follow, and are put right here, from the map's own data:
//
//   1. A road divided by a median is mapped as two one-way carriageways about 2.5 game metres
//      apart. Drawn at full width they would cover each other; each keeps its outer edge where it
//      was and gives way to a median between them, so cars stay on their own side.
//   2. Pavements are mapped where they really are, a few real metres from the kerb, which falls
//      inside the widened road. Each pavement point inside a road is moved out to just beyond
//      its kerb, on the same side, so pavements run beside the road, not on it.
//   3. An outline that a road runs straight through is not a building on the ground: it is an
//      underground metro station or similar whose layer or location tag the trace did not keep
//      (Dr. B. R. Ambedkar station under Ambedkar Veedhi). It is left out of the buildings.

/** Ways cars use (service lanes and slip roads included). */
export const VEHICLE = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'service', 'living_street', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link'])

/** Median between the two carriageways of a divided road, in game metres. */
export const MEDIAN = 0.6
/** How far beyond a road's edge a pavement's middle runs: kerb plus half a pavement. */
export const PAVEMENT_OFFSET = 0.95

const isCar = (l: TracedLine) => VEHICLE.has(l.kind) && l.kind !== 'service' && !l.under

/** The nearest point on a line to (x, z), with the distance and the line's direction there. */
export function nearestOnLine(l: TracedLine, x: number, z: number) {
  let best = { d: Infinity, x: 0, z: 0, ux: 1, uz: 0 }
  for (let i = 1; i < l.pts.length; i++) {
    const a = l.pts[i - 1]
    const b = l.pts[i]
    const dx = b[0] - a[0]
    const dz = b[1] - a[1]
    const l2 = dx * dx + dz * dz
    if (!l2) continue
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2))
    const px = a[0] + t * dx
    const pz = a[1] + t * dz
    const d = Math.hypot(x - px, z - pz)
    if (d < best.d) {
      const len = Math.sqrt(l2)
      best = { d, x: px, z: pz, ux: dx / len, uz: dz / len }
    }
  }
  return best
}

/** Two one-way carriageways of the same named road, running side by side in opposite directions. */
function partnerOf(a: TracedLine, roads: TracedLine[]) {
  if (!a.oneway || !a.name) return null
  for (const b of roads) {
    if (b === a || !b.oneway || b.name !== a.name) continue
    let close = 0
    let opposite = 0
    for (const [x, z] of a.pts) {
      const n = nearestOnLine(b, x, z)
      if (n.d >= 1 && n.d < (a.width + b.width) / 2) close++
    }
    if (close < Math.max(2, a.pts.length * 0.5)) continue
    // opposite directions: a's way along and b's way along disagree
    for (let i = 1; i < a.pts.length; i++) {
      const [x0, z0] = a.pts[i - 1]
      const [x1, z1] = a.pts[i]
      const n = nearestOnLine(b, (x0 + x1) / 2, (z0 + z1) / 2)
      opposite += (x1 - x0) * n.ux + (z1 - z0) * n.uz < 0 ? 1 : -1
    }
    if (opposite > 0) return b
  }
  return null
}

function divideCarriageways(roads: TracedLine[]): Map<TracedLine, TracedLine> {
  const out = new Map<TracedLine, TracedLine>()
  for (const a of roads) {
    const b = partnerOf(a, roads)
    if (!b) continue
    const gaps = a.pts.map(([x, z]) => nearestOnLine(b, x, z).d).filter((d) => d >= 1 && d < (a.width + b.width) / 2).sort((p, q) => p - q)
    const gap = gaps[Math.floor(gaps.length / 2)]
    // keep the outer edge where it was: new width + median/2 + new width/2 ... = gap/2 + width/2
    const width = Math.max(3, Math.min(a.width, (gap + a.width) / 2 - MEDIAN / 2))
    const pts = a.pts.map(([x, z]): XZ => {
      const n = nearestOnLine(b, x, z)
      if (n.d < 1 || n.d >= (a.width + b.width) / 2) return [x, z]
      // the middle of the road is halfway to the other carriageway; move out to median/2 + width/2 from it
      const shift = MEDIAN / 2 + width / 2 - n.d / 2
      if (shift <= 0) return [x, z]
      const ox = (x - n.x) / n.d
      const oz = (z - n.z) / n.d
      return [Math.round((x + ox * shift) * 100) / 100, Math.round((z + oz * shift) * 100) / 100]
    })
    out.set(a, { ...a, pts, width, divided: b.id })
  }
  return out
}

/** The road whose drawn width (x, z) is deepest inside, if any. */
function roadUnder(x: number, z: number, roads: TracedLine[]) {
  let hit: { r: TracedLine; n: ReturnType<typeof nearestOnLine> } | null = null
  for (const r of roads) {
    const n = nearestOnLine(r, x, z)
    if (n.d < r.width / 2 && (!hit || n.d / r.width < hit.n.d / hit.r.width)) hit = { r, n }
  }
  return hit
}

/**
 * A walkway's points that lie on a road, moved out to the pavement beside its kerb, on the side
 * they are on. Where the walkway crosses the road (it runs across it, not along it) the points
 * stay: that is a crossing.
 */
function toPavement(l: TracedLine, roads: TracedLine[]): XZ[] {
  const near = roads.filter((r) => r.pts.some(([x, z]) => l.pts.some(([px, pz]) => Math.abs(px - x) < 60 && Math.abs(pz - z) < 60)))
  // the side of each road this walkway mostly keeps to, for points that sit right on its middle line
  const lean = new Map<TracedLine, number>()
  for (const [x, z] of l.pts) {
    const h = roadUnder(x, z, near)
    if (!h) continue
    lean.set(h.r, (lean.get(h.r) ?? 0) + ((x - h.n.x) * h.n.uz - (z - h.n.z) * h.n.ux))
  }
  return l.pts.map(([x, z], i): XZ => {
    const a = l.pts[Math.max(0, i - 1)]
    const b = l.pts[Math.min(l.pts.length - 1, i + 1)]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const wx = (b[0] - a[0]) / len
    const wz = (b[1] - a[1]) / len
    let px = x
    let pz = z
    for (let pass = 0; pass < 3; pass++) {
      const h = roadUnder(px, pz, near)
      if (!h) break
      const { r, n } = h
      // running across the road: a crossing, leave it
      if (pass === 0 && Math.abs(wx * n.ux + wz * n.uz) < 0.6) return [x, z]
      // which side: the point's own, or the side the walkway keeps to when it is on the middle line
      const signed = (px - n.x) * n.uz - (pz - n.z) * n.ux
      let side = Math.abs(signed) > 0.05 ? Math.sign(signed) : (lean.get(r) ?? 0) < 0 ? -1 : 1
      // a divided road's pavement is on its outer side, never on the median
      const other = r.divided ? near.find((q) => q.id === r.divided) : undefined
      if (other) {
        const m = nearestOnLine(other, n.x, n.z)
        side = (m.x - n.x) * n.uz - (m.z - n.z) * n.ux > 0 ? -1 : 1
      }
      // the pavement's middle beyond the kerb; nearer the kerb where a building stands there (buildings are at 1:6, roads wider)
      const at = (o: number): XZ => [n.x + n.uz * side * (r.width / 2 + o), n.z - n.ux * side * (r.width / 2 + o)]
      ;[px, pz] = [PAVEMENT_OFFSET, 0.6, 0.35].map(at).find(([qx, qz]) => !inBuilding(qx, qz)) ?? at(PAVEMENT_OFFSET)
    }
    return [Math.round(px * 100) / 100, Math.round(pz * 100) / 100]
  })
}

/** The map's lines, fitted to the widened roads (see the notes above). */
function tidyLines(lines: TracedLine[]): TracedLine[] {
  const cars = lines.filter(isCar)
  const divided = divideCarriageways(cars)
  const k = (p: XZ) => `${p[0]},${p[1]}`
  // a side street that meets a carriageway shares its point; where the carriageway moved, the side
  // street's end goes with it, so the two still meet (junctions, traffic and street signs need that)
  // A point two carriageways share (one way of a road running on into the next, or a slip road joining)
  // takes the place the first carriageway gave it, moved or not, so the two stay joined too
  const shifted = new Map<string, XZ>()
  for (const [was, now] of divided) was.pts.forEach((p, j) => !shifted.has(k(p)) && shifted.set(k(p), now.pts[j]))
  const fitted = lines.map((l) => {
    const d = divided.get(l)
    if (d) return { ...d, pts: l.pts.map((p, j) => shifted.get(k(p)) ?? d.pts[j]) }
    if (WALKWAY.has(l.kind) || !l.pts.some((p) => shifted.has(k(p)))) return l
    return { ...l, pts: l.pts.map((p) => shifted.get(k(p)) ?? p) }
  })
  const roads = fitted.filter(isCar)
  // a point shared by two walkways (a pavement and a crossing that starts from it) must move the same
  // way for both, or the paths come apart: the first walkway to move a point decides where it goes
  const moved = new Map<string, XZ>()
  const first = fitted.map((l) => (!WALKWAY.has(l.kind) || l.under || l.over ? null : toPavement(l, roads)))
  fitted.forEach((l, i) => first[i]?.forEach((p, j) => (p[0] !== l.pts[j][0] || p[1] !== l.pts[j][1]) && !moved.has(k(l.pts[j])) && moved.set(k(l.pts[j]), p)))
  return fitted.map((l) => {
    if (!WALKWAY.has(l.kind) && l.kind !== 'steps') return l
    if (l.under || l.over) return l
    const pts = l.pts.map((p) => moved.get(k(p)) ?? p)
    return pts.some((p, i) => p !== l.pts[i]) ? { ...l, pts, pavement: true } : l
  })
}

/** Does a road (a way cars use, on the ground) run at least `metres` inside this outline? */
function roadThrough(ring: XZ[], lines: TracedLine[], metres = 4) {
  const b = bounds(ring)
  let inside = 0
  for (const l of lines) {
    if (!isCar(l)) continue
    for (let i = 1; i < l.pts.length; i++) {
      const [ax, az] = l.pts[i - 1]
      const [bx, bz] = l.pts[i]
      if (Math.max(ax, bx) < b.x0 || Math.min(ax, bx) > b.x1 || Math.max(az, bz) < b.z0 || Math.min(az, bz) > b.z1) continue
      const len = Math.hypot(bx - ax, bz - az)
      for (let s = 0.25; s < len; s += 0.5) if (inRing(ax + ((bx - ax) * s) / len, az + ((bz - az) * s) / len, ring) && (inside += 0.5) >= metres) return true
    }
  }
  return false
}

/** Outlines left out of the buildings because they are underground (tagged so, or a road runs through them). */
export const UNDERGROUND = CONVERTED.buildings.filter((b) => b.underground || roadThrough(b.ring, CONVERTED.lines))
const UNDER_IDS = new Set(UNDERGROUND.map((b) => b.id))
export const TRACED = { ...CONVERTED, buildings: CONVERTED.buildings.filter((b) => !UNDER_IDS.has(b.id)) }

// buildings near a point, from a coarse grid, so asking stays cheap
const BCELL = 8
const buildingCells = new Map<number, TracedArea[]>()
const bkey = (i: number, j: number) => (i + 1000) * 2000 + (j + 1000)
for (const b of TRACED.buildings) {
  const bb = bounds(b.ring)
  for (let i = Math.floor(bb.x0 / BCELL); i <= Math.floor(bb.x1 / BCELL); i++)
    for (let j = Math.floor(bb.z0 / BCELL); j <= Math.floor(bb.z1 / BCELL); j++) buildingCells.set(bkey(i, j), [...(buildingCells.get(bkey(i, j)) ?? []), b])
}
/** The traced building standing at (x, z), if any (underground outlines are not buildings). */
export function buildingAt(x: number, z: number): TracedArea | undefined {
  return buildingCells.get(bkey(Math.floor(x / BCELL), Math.floor(z / BCELL)))?.find((b) => inRing(x, z, b.ring))
}
export const inBuilding = (x: number, z: number) => !!buildingAt(x, z)

// --- what the trace holds, kept to the district -----------------------------------------------------

/** Ways people walk along that sit beside a road when they run next to one (a pavement). */
const WALKWAY = new Set(['footway', 'path', 'pedestrian', 'cycleway'])

/** Every road and path with a point near the district, as the map draws them (see the notes below). */
export const LINES: TracedLine[] = tidyLines(CONVERTED.lines.filter((l) => l.pts.some(([x, z]) => within(x, z, HALF + 12))))
/** Roads and paths drawn on the ground: what runs underground (an underpass, a subway) is left out. */
export const ROADS = LINES.filter((l) => VEHICLE.has(l.kind) && !l.under)
export const FOOTPATHS = LINES.filter((l) => !VEHICLE.has(l.kind) && !l.under)

const named = (list: TracedArea[], name: string) => {
  const hit = list.find((a) => a.name === name)
  if (!hit) throw new Error(`The Cubbon Park trace has no "${name}". Re-run the "Trace Cubbon Park map" workflow.`)
  return hit
}

export const PARK = named(TRACED.areas, 'Cubbon Park')
export const inPark = (x: number, z: number) => inRing(x, z, PARK.ring)
/** The traced woods, where the park's trees stand closest. */
export const WOODS = TRACED.areas.filter((a) => a.kind === 'natural:wood' && a.ring.some(([x, z]) => Math.abs(x) < HALF && Math.abs(z) < HALF))
export const inWood = (x: number, z: number) => WOODS.some((w) => inRing(x, z, w.ring))

export const VS_OUTLINE = named(TRACED.buildings, 'Vidhana Soudha')
export const HC_OUTLINE = named(TRACED.buildings, 'Karnataka High Court')
export const SCL_OUTLINE = named(TRACED.buildings, 'State Central Library')
export const CHILDRENS_OUTLINE = named(TRACED.buildings, "Indira Priyadarshini Children's Library")
export const BANDSTAND_OUTLINE = named(TRACED.buildings, 'Band Stand')

export const POINTS: TracedPoint[] = TRACED.points.filter((p) => within(p.x, p.z))
export const pointNamed = (name: string) => {
  const p = POINTS.find((q) => q.name === name)
  if (!p) throw new Error(`The Cubbon Park trace has no "${name}".`)
  return p
}

/** Where the nearest road (a way cars use) runs past a point: its distance and the closest spot on it. */
export function nearestRoad(x: number, z: number, kinds: Set<string> = VEHICLE) {
  let best = { d: Infinity, x: 0, z: 0, width: 0 }
  for (const l of LINES) {
    if (!kinds.has(l.kind)) continue
    for (let i = 1; i < l.pts.length; i++) {
      const a = l.pts[i - 1]
      const b = l.pts[i]
      const d = segDist(x, z, a, b)
      if (d < best.d) {
        const dx = b[0] - a[0]
        const dz = b[1] - a[1]
        const l2 = dx * dx + dz * dz || 1
        const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2))
        best = { d, x: a[0] + t * dx, z: a[1] + t * dz, width: l.width }
      }
    }
  }
  return best
}

/** The two metro stations, from their cited centres; each traced entrance belongs to the nearer one. */
const AMBEDKAR_AT = toGame(CITED.ambedkarStation.lat, CITED.ambedkarStation.lng)
const CUBBON_STN_AT = toGame(CITED.cubbonParkStation.lat, CITED.cubbonParkStation.lng)
export type Station = 'ambedkar' | 'cubbon'
export const stationOf = (x: number, z: number): Station =>
  Math.hypot(x - AMBEDKAR_AT.x, z - AMBEDKAR_AT.z) < Math.hypot(x - CUBBON_STN_AT.x, z - CUBBON_STN_AT.z) ? 'ambedkar' : 'cubbon'
export const STATIONS = { ambedkar: AMBEDKAR_AT, cubbon: CUBBON_STN_AT }

// --- the ground, as a grid: what is under your feet --------------------------------------------------

/** Ground kinds, in the order they are painted (a later one covers an earlier one). */
export const G = { City: 0, Lawn: 1, Pitch: 2, Track: 3, Water: 4, Paving: 5, Road: 6, Path: 7 } as const
export type G = (typeof G)[keyof typeof G]

const CELL = 0.5
const N = Math.ceil((HALF * 2) / CELL)
let grid: Uint8Array | null = null

/** Area kinds that change the ground, and what they become. */
export const AREA_GROUND: Record<string, G> = {
  'leisure:pitch': G.Pitch,
  'leisure:garden': G.Lawn,
  'leisure:playground': G.Paving,
  'leisure:track': G.Track,
  'leisure:stadium': G.Lawn,
  'landuse:grass': G.Lawn,
  'natural:wood': G.Lawn,
  'leisure:swimming_pool': G.Water,
  'natural:water': G.Water,
  'amenity:parking': G.Paving,
  'amenity:fountain': G.Water,
}

function paintRing(g: Uint8Array, ring: XZ[], v: G) {
  const b = bounds(ring)
  const j0 = Math.max(0, Math.floor((b.z0 + HALF) / CELL))
  const j1 = Math.min(N - 1, Math.floor((b.z1 + HALF) / CELL))
  const xs: number[] = []
  for (let j = j0; j <= j1; j++) {
    const z = -HALF + (j + 0.5) * CELL
    xs.length = 0
    for (let i = 0, k = ring.length - 1; i < ring.length; k = i++) {
      const [xi, zi] = ring[i]
      const [xk, zk] = ring[k]
      if (zi > z !== zk > z) xs.push(xi + ((z - zi) * (xk - xi)) / (zk - zi))
    }
    xs.sort((a, c) => a - c)
    for (let q = 0; q + 1 < xs.length; q += 2) {
      const i0 = Math.max(0, Math.ceil((xs[q] + HALF) / CELL - 0.5))
      const i1 = Math.min(N - 1, Math.floor((xs[q + 1] + HALF) / CELL - 0.5))
      for (let i = i0; i <= i1; i++) g[j * N + i] = v
    }
  }
}

function paintLine(g: Uint8Array, l: TracedLine, v: G) {
  const r = l.width / 2
  for (let s = 1; s < l.pts.length; s++) {
    const a = l.pts[s - 1]
    const b = l.pts[s]
    const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - r + HALF) / CELL))
    const i1 = Math.min(N - 1, Math.floor((Math.max(a[0], b[0]) + r + HALF) / CELL))
    const j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - r + HALF) / CELL))
    const j1 = Math.min(N - 1, Math.floor((Math.max(a[1], b[1]) + r + HALF) / CELL))
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        if (segDist(-HALF + (i + 0.5) * CELL, -HALF + (j + 0.5) * CELL, a, b) <= r) g[j * N + i] = v
      }
  }
}

function groundGrid() {
  if (grid) return grid
  const g = new Uint8Array(N * N)
  paintRing(g, PARK.ring, G.Lawn)
  for (const a of TRACED.areas) {
    const v = AREA_GROUND[a.kind]
    if (v !== undefined) paintRing(g, a.ring, v)
  }
  for (const l of ROADS) paintLine(g, l, G.Road)
  for (const l of FOOTPATHS) paintLine(g, l, G.Path)
  return (grid = g)
}

/** What the ground is at a point. */
export function groundAt(x: number, z: number): G {
  const i = Math.floor((x + HALF) / CELL)
  const j = Math.floor((z + HALF) / CELL)
  if (i < 0 || j < 0 || i >= N || j >= N) return G.City
  return groundGrid()[j * N + i] as G
}
export const onRoad = (x: number, z: number) => groundAt(x, z) === G.Road
export const onPath = (x: number, z: number) => groundAt(x, z) === G.Path

export type { TracedArea, TracedLine, TracedPoint, TracedTree }
