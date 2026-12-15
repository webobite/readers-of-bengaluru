import raw from '@/data/cubbon-osm.json'
import type { OsmTrace } from '../trace'
import { STREET } from '../streetMap'
import { G, LIMIT, LINES, TRACED, bounds, groundAt, inBuilding as standsInBuilding, segDist, type TracedArea, type TracedLine, type XZ } from '../map'

// Street life for Cubbon Park, read from the OpenStreetMap trace (src/data/cubbon-osm.json):
//   - the road network cars and autos drive on, and the path network walkers use
//   - where road-name signs and place boards stand, and what they say
//
// Names come only from the map: English from name:en or name, Kannada from name:kn (or a name
// written in Kannada script). A road or place the map gives no name gets no sign, and a name the
// map has in only one language is shown in that language alone. MISSING lists what was left out.
// Data © OpenStreetMap contributors, ODbL.

type Tags = Record<string, string>
type BusRoute = { id: number; ref: string | null; name: string | null; ways: number[] }
const trace = raw as unknown as OsmTrace & { busRoutes?: BusRoute[] }

const TAGS = new Map<number, Tags>()
for (const el of trace.elements) if (el.type === 'way') TAGS.set(el.id, el.tags)
export const tagsOf = (id: number): Tags => TAGS.get(id) ?? {}

const KANNADA = /[ಀ-೿]/
/** A map feature's names: English and Kannada, either of which may be missing. */
export function namesOf(t: Tags): { en?: string; kn?: string } {
  const name = t.name?.trim()
  const nameIsKn = !!name && KANNADA.test(name)
  const en = t['name:en']?.trim() || (name && !nameIsKn ? name : undefined)
  const kn = t['name:kn']?.trim() || (nameIsKn ? name : undefined)
  return { ...(en ? { en } : {}), ...(kn ? { kn } : {}) }
}

/**
 * Names are shown as the map has them. Where the map gives one Kannada name to places with
 * different English names (a piece of Vittal Mallya Road carries Lavelle Road's), the sign still
 * shows it, and MISSING.sharedKannada lists it so the map can be checked and corrected.
 */
const PAIRS = new Map<string, Set<string>>()
for (const el of trace.elements) {
  const n = namesOf(el.tags)
  if (!n.en || !n.kn) continue
  PAIRS.set(n.kn, (PAIRS.get(n.kn) ?? new Set<string>()).add(n.en))
}
/** The names a sign shows. */
export const signNames = namesOf

const inside = (x: number, z: number, m = LIMIT) => Math.abs(x) < m && Math.abs(z) < m
const key = (p: XZ) => `${p[0]},${p[1]}`

// --- networks -------------------------------------------------------------------------------------

export type NetNode = { x: number; z: number; out: number[]; inside: boolean }
/** One straight piece of a road or path, travelled from a to b. `lane` is how far left of centre to keep. */
export type NetEdge = { a: number; b: number; len: number; dx: number; dz: number; way: number; kind: string; width: number; lane: number; under?: boolean }
export type Net = { nodes: NetNode[]; edges: NetEdge[] }

type Dir = 'both' | 'fwd' | 'back'

/** Does the straight piece from a to b pass through a building (more than `metres` of it inside)? */
function throughBuilding(a: XZ, b: XZ, metres = 0.4) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  let inside = 0
  for (let s = 0.1; s < len; s += 0.2) if (standsInBuilding(a[0] + ((b[0] - a[0]) * s) / len, a[1] + ((b[1] - a[1]) * s) / len) && (inside += 0.2) > metres) return true
  return false
}

// the mapped walls, fences and road barriers (not the kerbs you step over), on a grid, and the gaps the
// open gates make in them
type Seg = [number, number, number, number]
const WALLS = new Map<string, Seg[]>()
const WCELL = 8
for (const b of STREET.barriers) {
  if (b.kind === 'kerb') continue
  for (const run of b.runs)
    for (let i = 1; i < run.length; i++) {
      const seg: Seg = [run[i - 1][0], run[i - 1][1], run[i][0], run[i][1]]
      for (let x = Math.floor(Math.min(seg[0], seg[2]) / WCELL); x <= Math.floor(Math.max(seg[0], seg[2]) / WCELL); x++)
        for (let z = Math.floor(Math.min(seg[1], seg[3]) / WCELL); z <= Math.floor(Math.max(seg[1], seg[3]) / WCELL); z++) {
          const k = `${x},${z}`
          const c = WALLS.get(k)
          if (c) c.push(seg)
          else WALLS.set(k, [seg])
        }
    }
}
const OPEN_GATES = STREET.gates.filter((g) => !g.closed)
/** Where the straight piece from a to b crosses a mapped wall or fence away from an open gate, if it does. */
function throughWall(a: XZ, b: XZ) {
  const seen = new Set<Seg>()
  for (let x = Math.floor(Math.min(a[0], b[0]) / WCELL); x <= Math.floor(Math.max(a[0], b[0]) / WCELL); x++)
    for (let z = Math.floor(Math.min(a[1], b[1]) / WCELL); z <= Math.floor(Math.max(a[1], b[1]) / WCELL); z++)
      for (const s of WALLS.get(`${x},${z}`) ?? []) {
        if (seen.has(s)) continue
        seen.add(s)
        const d = (b[0] - a[0]) * (s[3] - s[1]) - (b[1] - a[1]) * (s[2] - s[0])
        if (Math.abs(d) < 1e-9) continue
        const t = ((s[0] - a[0]) * (s[3] - s[1]) - (s[1] - a[1]) * (s[2] - s[0])) / d
        const u = ((s[0] - a[0]) * (b[1] - a[1]) - (s[1] - a[1]) * (b[0] - a[0])) / d
        if (t <= 0 || t >= 1 || u <= 0 || u >= 1) continue
        const cx = a[0] + (b[0] - a[0]) * t
        const cz = a[1] + (b[1] - a[1]) * t
        if (!OPEN_GATES.some((g) => Math.hypot(g.x - cx, g.z - cz) < g.w / 2 + 1)) return true
      }
  return false
}

function buildNet(lines: TracedLine[], dir: (l: TracedLine) => Dir | null, lane: (l: TracedLine, d: Dir) => number, solid = false): Net {
  const nodes: NetNode[] = []
  const edges: NetEdge[] = []
  const ids = new Map<string, number>()
  const node = (p: XZ) => {
    const k = key(p)
    let i = ids.get(k)
    if (i === undefined) {
      i = nodes.length
      ids.set(k, i)
      nodes.push({ x: p[0], z: p[1], out: [], inside: inside(p[0], p[1]) })
    }
    return i
  }
  const edge = (a: number, b: number, l: TracedLine, off: number) => {
    const dx = nodes[b].x - nodes[a].x
    const dz = nodes[b].z - nodes[a].z
    const len = Math.hypot(dx, dz)
    if (len < 0.05) return
    nodes[a].out.push(edges.length)
    edges.push({ a, b, len, dx: dx / len, dz: dz / len, way: l.id, kind: l.kind, width: l.width, lane: off, ...(l.under ? { under: true } : {}) })
  }
  for (const l of lines) {
    const d = dir(l)
    if (!d) continue
    const off = lane(l, d)
    for (let i = 1; i < l.pts.length; i++) {
      // walkers keep out of buildings: a mapped path through one (a courtyard walk, a metro outline) is left out
      if (solid && !l.under && (throughBuilding(l.pts[i - 1], l.pts[i]) || throughWall(l.pts[i - 1], l.pts[i]))) continue
      const a = node(l.pts[i - 1])
      const b = node(l.pts[i])
      if (d !== 'back') edge(a, b, l, off)
      if (d !== 'fwd') edge(b, a, l, off)
    }
  }
  return { nodes, edges }
}

/** Roads cars, autos and buses drive on (service lanes, driveways and car parks are left out; slip roads are in). */
export const CAR_KINDS = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link'])
/** Ways people walk along. */
export const WALK_KINDS = new Set(['footway', 'path', 'pedestrian', 'steps', 'track', 'living_street'])

function carDir(l: TracedLine): Dir | null {
  if (!CAR_KINDS.has(l.kind)) return null
  const t = tagsOf(l.id)
  if (t.access === 'no' || t.access === 'private') return null
  const one = t.oneway
  if (one === '-1') return 'back'
  if (one === 'yes' || one === 'true' || one === '1' || t.junction === 'roundabout') return 'fwd'
  return 'both'
}

/** Traffic keeps left: two-way roads split in halves, one-way roads use the whole width. */
export const ROAD_NET = buildNet(LINES, carDir, (l, d) => (d === 'both' ? l.width / 4 : 0))
export const WALK_NET = buildNet(
  LINES,
  (l) => (WALK_KINDS.has(l.kind) && !l.under ? 'both' : null),
  () => 0,
  true,
)

/** Bus routes on the traced roads (from the trace's busRoutes, when the trace has them). */
export const BUS_ROUTES: BusRoute[] = (trace.busRoutes ?? []).filter((r) => r.ways.length)
export const BUS_WAYS = new Set(BUS_ROUTES.flatMap((r) => r.ways))

// --- signs ------------------------------------------------------------------------------------------

export type SignText = { en?: string; kn?: string }
/** A road-name sign on a pole: `rot` turns the blade to run along the road, readable from both sides. */
export type RoadSign = { x: number; z: number; rot: number; text: SignText; way: number }
/** A place's name board: on its front wall (`wall`), or on two legs at the edge of a ground; `rot` = the way it faces. */
export type PlaceBoard = { x: number; z: number; rot: number; text: SignText; id: number; wall: boolean; w: number }

export const textKey = (t: SignText) => `${t.en ?? ''}|${t.kn ?? ''}`

const clearGround = (x: number, z: number) => {
  const g = groundAt(x, z)
  return g !== G.Road && g !== G.Path && g !== G.Water && !inBuilding(x, z)
}

/** A board may stand on a pavement, just not on the road, in water or in a building. */
const standable = (x: number, z: number) => {
  const g = groundAt(x, z)
  return g !== G.Road && g !== G.Water && !inBuilding(x, z, 0.4)
}

// buildings near a point, from a coarse grid so a lookup stays cheap
const CELL = 8
const buildingGrid = new Map<string, TracedArea[]>()
for (const b of TRACED.buildings) {
  const bb = bounds(b.ring)
  for (let i = Math.floor(bb.x0 / CELL); i <= Math.floor(bb.x1 / CELL); i++)
    for (let j = Math.floor(bb.z0 / CELL); j <= Math.floor(bb.z1 / CELL); j++) {
      const k = `${i},${j}`
      buildingGrid.set(k, [...(buildingGrid.get(k) ?? []), b])
    }
}
function inBuilding(x: number, z: number, pad = 0.6) {
  for (const b of buildingGrid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []) {
    if (pointInRing(x, z, b.ring)) return true
    for (let i = 0; i < b.ring.length; i++) if (segDist(x, z, b.ring[i], b.ring[(i + 1) % b.ring.length]) < pad) return true
  }
  return false
}
function pointInRing(x: number, z: number, ring: XZ[]) {
  let c = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i]
    const [xj, zj] = ring[j]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c
  }
  return c
}

/** Every named car road near the district, with its names. */
const NAMED_ROADS = LINES.filter((l) => CAR_KINDS.has(l.kind) || l.kind === 'service').map((l) => ({ l, text: signNames(tagsOf(l.id)) }))

function roadSigns(): RoadSign[] {
  // which named roads meet at each point
  const at = new Map<string, { p: XZ; roads: { l: TracedLine; i: number; text: SignText }[] }>()
  for (const r of NAMED_ROADS) {
    r.l.pts.forEach((p, i) => {
      const k = key(p)
      const e = at.get(k) ?? { p, roads: [] }
      e.roads.push({ l: r.l, i, text: r.text })
      at.set(k, e)
    })
  }
  const out: RoadSign[] = []
  const tooClose = (x: number, z: number, k: string | null, d: number) =>
    out.some((s) => Math.hypot(s.x - x, s.z - z) < (k !== null && textKey(s.text) === k ? d : 3))

  const place = (l: TracedLine, i: number, text: SignText, back: number) => {
    // walk `back` metres from point i along the road (forwards, or backwards at the road's end)
    const step = i < l.pts.length - 1 ? 1 : -1
    const a = l.pts[i]
    const b = l.pts[i + step]
    if (!b) return
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (len < 0.5) return
    const ux = (b[0] - a[0]) / len
    const uz = (b[1] - a[1]) / len
    const s = Math.min(back, len * 0.8)
    // on the verge by the kerb, or beyond the pavement where one runs there (map.ts moves pavements beside the kerb)
    for (const side of [l.width / 2 + 0.9, l.width / 2 + 2.2])
      for (const sgn of [1, -1]) {
        const x = a[0] + ux * s - uz * side * sgn
        const z = a[1] + uz * s + ux * side * sgn
        if (!inside(x, z, LIMIT - 2) || !clearGround(x, z)) continue
        if (tooClose(x, z, textKey(text), 32)) return
        out.push({ x, z, rot: Math.atan2(ux, uz) + Math.PI / 2, text, way: l.id })
        return
      }
  }

  // at junctions: a sign for each named road, a little way along it
  for (const { p, roads } of at.values()) {
    if (!inside(p[0], p[1])) continue
    const names = new Set(roads.map((r) => textKey(r.text)))
    const meeting = roads.length >= 2 && (names.size >= 2 || roads.some((r) => r.i > 0 && r.i < r.l.pts.length - 1))
    if (!meeting) continue
    const widest = Math.max(...roads.map((r) => r.l.width))
    for (const r of roads) if (r.text.en || r.text.kn) place(r.l, r.i, r.text, widest / 2 + 2.2)
  }
  // a named road that meets nothing in the district still gets one sign, halfway along
  for (const r of NAMED_ROADS) {
    if (!(r.text.en || r.text.kn) || !CAR_KINDS.has(r.l.kind)) continue
    if (out.some((s) => textKey(s.text) === textKey(r.text))) continue
    const mid = Math.floor(r.l.pts.length / 2)
    if (r.l.pts[mid] && inside(r.l.pts[mid][0], r.l.pts[mid][1])) place(r.l, Math.min(mid, r.l.pts.length - 2), r.text, 1)
  }
  return out
}

/** Places that already carry a hand-made name sign in World.tsx. */
const HAND_SIGNED = new Set(['Vidhana Soudha', 'Karnataka High Court', 'State Central Library', "Indira Priyadarshini Children's Library", 'Cubbon Park', 'Band Stand', 'LCA Tejas Model'])
/** Area kinds that name a place someone would go to (land use and woods are left unsigned). */
const BOARD_AREA = /^(amenity|tourism|leisure|historic):/

/** Buildings people go to get a board; homes and apartment blocks keep their names off the street. */
const PUBLIC_BUILDING = new Set(['public', 'government', 'civic', 'church', 'cathedral', 'chapel', 'temple', 'mosque', 'shrine', 'religious', 'school', 'college', 'university', 'hospital', 'hotel', 'museum', 'train_station', 'transportation', 'stadium', 'sports_hall', 'pavilion', 'library', 'office', 'commercial', 'retail', 'kindergarten', 'fire_station', 'grandstand'])
function worthABoard(t: Tags) {
  if (t.building && ['apartments', 'residential', 'house', 'dormitory', 'detached', 'terrace'].includes(t.building)) return false
  return !!(t['name:kn'] || t.amenity || t.tourism || t.leisure || t.historic || t.shop || t.office || PUBLIC_BUILDING.has(t.building ?? ''))
}

type Candidate = { id: number; ring: XZ[]; text: SignText; size: number }

function candidates(): Candidate[] {
  const best = new Map<string, Candidate>()
  const add = (a: TracedArea, t: Tags) => {
    if (!worthABoard(t)) return
    const text = signNames(t)
    if (!(text.en || text.kn) || (text.en && HAND_SIGNED.has(text.en))) return
    const bb = bounds(a.ring)
    const cx = (bb.x0 + bb.x1) / 2
    const cz = (bb.z0 + bb.z1) / 2
    if (!inside(cx, cz, LIMIT - 4)) return
    const size = (bb.x1 - bb.x0) * (bb.z1 - bb.z0)
    const k = textKey(text)
    const was = best.get(k)
    if (!was || was.size < size) best.set(k, { id: a.id, ring: a.ring, text, size })
  }
  const tagsById = new Map<number, Tags>()
  for (const el of trace.elements) if (el.type !== 'node') tagsById.set(el.id, el.tags)
  for (const b of TRACED.buildings) add(b, tagsById.get(b.id) ?? {})
  for (const a of TRACED.areas) if (BOARD_AREA.test(a.kind) && a.kind !== 'leisure:park') add(a, tagsById.get(a.id) ?? {})
  return [...best.values()]
}

/** The point on a line nearest (x, z). */
function nearestOn(lines: TracedLine[], x: number, z: number) {
  let best = { d: Infinity, x: 0, z: 0, width: 0 }
  for (const l of lines)
    for (let i = 1; i < l.pts.length; i++) {
      const a = l.pts[i - 1]
      const b = l.pts[i]
      const d = segDist(x, z, a, b)
      if (d >= best.d) continue
      const dx = b[0] - a[0]
      const dz = b[1] - a[1]
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)))
      best = { d, x: a[0] + t * dx, z: a[1] + t * dz, width: l.width }
    }
  return best
}

const ROAD_LINES = LINES.filter((l) => CAR_KINDS.has(l.kind) || l.kind === 'service')
const WALK_LINES = LINES.filter((l) => WALK_KINDS.has(l.kind))

function placeBoards(unplaced: SignText[]): PlaceBoard[] {
  const out: PlaceBoard[] = []
  const isBuilding = new Set(TRACED.buildings.map((x) => x.id))
  for (const c of candidates()) {
    // the side of the place that faces the nearest road (or, failing that, a path) is its front
    let best: { score: number; x: number; z: number; nx: number; nz: number; len: number } | null = null
    for (const lines of [ROAD_LINES, WALK_LINES]) {
      for (let i = 0; i < c.ring.length; i++) {
        const [ax, az] = c.ring[i]
        const [bx, bz] = c.ring[(i + 1) % c.ring.length]
        const len = Math.hypot(bx - ax, bz - az)
        if (len < 1.2) continue
        const mx = (ax + bx) / 2
        const mz = (az + bz) / 2
        let nx = -(bz - az) / len
        let nz = (bx - ax) / len
        if (pointInRing(mx + nx * 0.3, mz + nz * 0.3, c.ring)) [nx, nz] = [-nx, -nz]
        const d = nearestOn(lines, mx + nx * 0.5, mz + nz * 0.5).d
        if (d > 18) continue
        const score = d - Math.min(len, 6) * 0.4
        if (!best || score < best.score) best = { score, x: mx, z: mz, nx, nz, len }
      }
      if (best) break
    }
    const rot = best ? Math.atan2(best.nx, best.nz) : 0
    const w = best ? Math.max(1.4, Math.min(best.len * 0.8, 3.6)) : 0
    if (best && isBuilding.has(c.id)) {
      // fixed to the front wall, above the door
      out.push({ x: best.x + best.nx * 0.07, z: best.z + best.nz * 0.07, rot, text: c.text, id: c.id, wall: true, w })
      continue
    }
    // grounds and gardens: a board on legs just outside the edge
    const spot = best && [0.8, 1.6, 0.3, -0.8, -1.6, -2.6].map((o) => [best!.x + best!.nx * o, best!.z + best!.nz * o] as XZ).find(([x, z]) => standable(x, z) && !out.some((q) => Math.hypot(q.x - x, q.z - z) < 3))
    if (best && spot) out.push({ x: spot[0], z: spot[1], rot, text: c.text, id: c.id, wall: false, w: Math.min(w, 2.6) })
    else unplaced.push(c.text)
  }
  return out
}

const unplacedBoards: SignText[] = []
export const ROAD_SIGNS = roadSigns()
export const PLACE_BOARDS = placeBoards(unplacedBoards)

/** What the map leaves out, kept as a note rather than filled in (his rule: real data only). */
export const MISSING = (() => {
  const unnamedRoads = LINES.filter((l) => CAR_KINDS.has(l.kind) && inside(l.pts[0][0], l.pts[0][1]) && !namesOf(tagsOf(l.id)).en && !namesOf(tagsOf(l.id)).kn).length
  const signed = [...ROAD_SIGNS.map((s) => s.text), ...PLACE_BOARDS.map((b) => b.text)]
  const uniq = (list: SignText[], f: (t: SignText) => string | undefined) => [...new Set(list.filter((t) => !f(t)).map((t) => t.en ?? t.kn ?? ''))].sort()
  return {
    /** Road pieces in the district with no name on the map: no sign. */
    unnamedRoads,
    /** Signs shown in English only, because the map has no Kannada name for them. */
    noKannada: uniq(signed, (t) => t.kn),
    /** Signs shown in Kannada only, because the map has no English name for them. */
    noEnglish: uniq(signed, (t) => t.en),
    /** Named places with no road or path near enough to stand a board by. */
    noBoardSpot: unplacedBoards.map((t) => t.en ?? t.kn ?? ''),
    /** Kannada names the map gives to places with different English names (shown as the map has them). */
    sharedKannada: [...PAIRS].filter(([, en]) => en.size > 1).map(([kn, en]) => `${kn}: ${[...en].sort().join(' / ')}`),
    busRoutes: BUS_ROUTES.length,
    oneWayKnown: trace.elements.some((e) => e.type === 'way' && 'oneway' in e.tags),
  }
})()
