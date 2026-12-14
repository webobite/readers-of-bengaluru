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

export const TRACED = convert(raw as unknown as OsmTrace)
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

// --- what the trace holds, kept to the district -----------------------------------------------------

export const VEHICLE = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'service', 'living_street'])

/** Every road and path with a point near the district. */
export const LINES: TracedLine[] = TRACED.lines.filter((l) => l.pts.some(([x, z]) => within(x, z, HALF + 12)))
export const ROADS = LINES.filter((l) => VEHICLE.has(l.kind))
export const FOOTPATHS = LINES.filter((l) => !VEHICLE.has(l.kind))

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
