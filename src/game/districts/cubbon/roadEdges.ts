import { FOOTPATHS, MEDIAN, ROADS, segDist, type TracedLine, type XZ } from './map'

// The edges of the roads: kerbs along both sides, a raised median between the two carriageways of a
// divided road, and lane lines where the map says how many lanes a road has.
//
// From the map: where the roads run, how wide (trace.ts WIDTH), which are divided (map.ts), how many
// lanes (the OSM lanes tag) and where footpaths cross. Not in the map: whether a stretch really has a
// raised kerb or painted lines. Bengaluru's main roads mostly have both, and the black-and-yellow
// painted kerb is the city's usual one, so the main roads get them; service lanes and driveways get
// none. A kerb opens where another road joins and where a footpath crosses, so nobody steps up into a
// junction or a crossing. Lane lines are drawn only on roads whose lanes tag says two lanes or more.

/** Kerb height above the road, and width (game metres; people are life size). */
export const KERB_H = 0.12
export const KERB_W = 0.18
/** Pieces of kerb, each this long or less, so it follows the slope and alternates colour. */
const PIECE = 1

export type KerbPiece = { a: XZ; b: XZ; /** outward from the road */ nx: number; nz: number; w: number; yellow: boolean; median: boolean }
export type Dash = { a: XZ; b: XZ; w: number }

const KERBED = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link'])

type Seg = { a: XZ; b: XZ; l: TracedLine }
class Grid {
  cells = new Map<string, Seg[]>()
  constructor(lines: TracedLine[]) {
    for (const l of lines)
      for (let i = 1; i < l.pts.length; i++) {
        const a = l.pts[i - 1]
        const b = l.pts[i]
        const s: Seg = { a, b, l }
        for (let x = Math.floor(Math.min(a[0], b[0]) / 8) - 1; x <= Math.floor(Math.max(a[0], b[0]) / 8) + 1; x++)
          for (let z = Math.floor(Math.min(a[1], b[1]) / 8) - 1; z <= Math.floor(Math.max(a[1], b[1]) / 8) + 1; z++) {
            const k = `${x},${z}`
            const c = this.cells.get(k)
            if (c) c.push(s)
            else this.cells.set(k, [s])
          }
      }
  }
  near(x: number, z: number) {
    return this.cells.get(`${Math.floor(x / 8)},${Math.floor(z / 8)}`) ?? []
  }
}

/** Is (x, z) on the surface of a road other than `self` (its partner carriageway aside)? */
function onOtherRoad(g: Grid, x: number, z: number, self: TracedLine) {
  return g.near(x, z).some((s) => s.l !== self && s.l.id !== self.divided && segDist(x, z, s.a, s.b) < s.l.width / 2 + 0.15)
}

/** Does a footpath run across the road's edge between a and b (with a little room either side)? */
function crossedHere(g: Grid, a: XZ, b: XZ, room = 0.8) {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const len = Math.hypot(dx, dz) || 1
  const A: XZ = [a[0] - (dx / len) * room, a[1] - (dz / len) * room]
  const B: XZ = [b[0] + (dx / len) * room, b[1] + (dz / len) * room]
  const seen = new Set<Seg>()
  for (const c of [a, b])
    for (const s of g.near(c[0], c[1])) {
      if (seen.has(s)) continue
      seen.add(s)
      if (crosses(A, B, s.a, s.b)) return true
    }
  return false
}

function crosses(a: XZ, b: XZ, c: XZ, d: XZ) {
  const o = (p: XZ, q: XZ, r: XZ) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0
}

export function roadEdges(roads: TracedLine[] = ROADS, paths: TracedLine[] = FOOTPATHS, within = Infinity) {
  const cars = roads.filter((l) => !l.under && !l.over && l.kind !== 'service' && l.kind !== 'construction')
  // a service lane (a driveway, a car park's way in) opens the kerb only where it crosses it; one that
  // runs alongside a widened main road is not a junction
  const roadGrid = new Grid(roads.filter((l) => !l.under && !l.over && l.kind !== 'construction' && l.kind !== 'service'))
  const laneGrid = new Grid(roads.filter((l) => !l.under && !l.over && l.kind === 'service'))
  const pathGrid = new Grid(paths.filter((l) => !l.under && !l.over))
  const byId = new Map(roads.map((l) => [l.id, l]))
  const kerbs: KerbPiece[] = []
  const dashes: Dash[] = []
  const inside = (x: number, z: number) => Math.abs(x) < within && Math.abs(z) < within

  for (const l of cars) {
    if (!KERBED.has(l.kind)) continue
    const half = l.width / 2
    const partner = l.divided !== undefined ? byId.get(l.divided) : undefined
    let along = 0
    for (let i = 1; i < l.pts.length; i++) {
      const [ax, az] = l.pts[i - 1]
      const [bx, bz] = l.pts[i]
      const len = Math.hypot(bx - ax, bz - az)
      if (len < 1e-3) continue
      const ux = (bx - ax) / len
      const uz = (bz - az) / len
      const n = Math.max(1, Math.ceil(len / PIECE))
      for (let k = 0; k < n; k++) {
        const t0 = (k / n) * len
        const t1 = ((k + 1) / n) * len
        const mx = ax + ux * ((t0 + t1) / 2)
        const mz = az + uz * ((t0 + t1) / 2)
        if (!inside(mx, mz)) continue
        const yellow = Math.floor((along + (t0 + t1) / 2) / 1.2) % 2 === 0
        for (const side of [1, -1]) {
          const nx = -uz * side
          const nz = ux * side
          // the side facing the other carriageway is the median: half of it belongs to each carriageway
          const median = !!partner && segDistLine(partner, mx + nx * (half + MEDIAN / 2), mz + nz * (half + MEDIAN / 2)) < partner.width / 2 + MEDIAN
          const w = median ? MEDIAN / 2 + 0.02 : KERB_W
          const px = mx + nx * (half + w / 2)
          const pz = mz + nz * (half + w / 2)
          if (!median && onOtherRoad(roadGrid, px + nx * 0.3, pz + nz * 0.3, l)) continue
          if (onOtherRoad(roadGrid, px, pz, l)) continue
          const ka: XZ = [ax + ux * t0 + nx * half, az + uz * t0 + nz * half]
          const kb: XZ = [ax + ux * t1 + nx * half, az + uz * t1 + nz * half]
          if (!median && crossedHere(pathGrid, ka, kb)) continue
          if (!median && crossedHere(laneGrid, ka, kb, 1.5)) continue
          kerbs.push({ a: ka, b: kb, nx, nz, w, yellow, median })
        }
      }
      along += len
    }

    // lane lines, only where the map gives the lanes
    const lanes = l.lanes ?? 0
    if (lanes < 2) continue
    const lines: { off: number; w: number; dash: boolean }[] = []
    if (l.oneway || partner) for (let k = 1; k < lanes; k++) lines.push({ off: -half + (l.width * k) / lanes, w: 0.1, dash: true })
    else {
      // two-way: a centre line, and lane lines either side of it on a wide road
      lines.push({ off: 0, w: 0.12, dash: lanes < 4 })
      const each = Math.floor(lanes / 2)
      for (let k = 1; k < each; k++) for (const s of [1, -1]) lines.push({ off: (s * half * k) / each, w: 0.1, dash: true })
    }
    for (const ln of lines) {
      let run = 0
      for (let i = 1; i < l.pts.length; i++) {
        const [ax, az] = l.pts[i - 1]
        const [bx, bz] = l.pts[i]
        const len = Math.hypot(bx - ax, bz - az)
        if (len < 1e-3) continue
        const ux = (bx - ax) / len
        const uz = (bz - az) / len
        const ox = -uz * ln.off
        const oz = ux * ln.off
        const step = ln.dash ? 1 : 1.5
        for (let t = 0; t < len; t += step) {
          const s = run + t
          if (ln.dash && Math.floor(s / 1) % 3 !== 0) continue // 1 m line, 2 m gap
          const t1 = Math.min(len, t + (ln.dash ? 1 : step))
          const mx = ax + ux * ((t + t1) / 2) + ox
          const mz = az + uz * ((t + t1) / 2) + oz
          if (!inside(mx, mz) || onOtherRoad(roadGrid, mx, mz, l)) continue
          dashes.push({ a: [ax + ux * t + ox, az + uz * t + oz], b: [ax + ux * t1 + ox, az + uz * t1 + oz], w: ln.w })
        }
        run += len
      }
    }
  }
  return { kerbs, dashes }
}

function segDistLine(l: TracedLine, x: number, z: number) {
  let d = Infinity
  for (let i = 1; i < l.pts.length; i++) d = Math.min(d, segDist(x, z, l.pts[i - 1], l.pts[i]))
  return d
}
