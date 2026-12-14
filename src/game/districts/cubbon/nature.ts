import raw from '@/data/cubbon-osm.json'
import {
  BANDSTAND,
  CHILDRENS,
  CUBBON_PORTAL,
  CUBBON_TREES,
  ENTRANCES,
  FORECOURT,
  GROVE,
  LIBRARY,
  READING_LAWN,
  STALLS,
  STALL_Z,
  STATUE,
  TEJAS,
  VS_FOOT,
  cubbonColliders,
  rectFree,
} from './layout'
import { G, HALF, LIMIT, PARK, TRACED, bounds, centroid, groundAt, inRing, minRect, segDist, type TracedArea, type XZ } from './map'
import { toGame } from './geo'
import type { OsmTrace } from './trace'

// Cubbon Park's green: the canopy, the woods and bamboo, the gardens, the nursery, and Bal Bhavan's
// pond and toy train. Data © OpenStreetMap contributors, ODbL.
//
// What comes from the map, and what is filled in for looks, is written down in NATURE_NOTES. In short:
//   MAP     the 170 mapped trees, the 6 mapped tree rows, the 4 mapped bamboo clumps, every wood,
//           lawn, garden, nursery, pond and the Bal Bhavan outline stand where OpenStreetMap puts them.
//   FILLED  the trees inside the woods and across the lawns. The map marks the woods but not each
//           tree in them; Wikipedia gives the park "around 6000 plants/trees" of 96 species. Each tree
//           here is drawn at about 1:4 like the buildings, so fewer, wider crowns cover the same ground.
//           Their species are a mix of those Wikipedia names, not a survey.
//   FILLED  the rose beds, flowerbeds and nursery pots inside their mapped outlines.
//   APPROX  the toy train's track and the boats (see NATURE_NOTES).

const PI = Math.PI

export type TreeKind = 'rain' | 'mahogany' | 'silverOak' | 'ficus' | 'gulmohar' | 'polyalthia' | 'bamboo'
export type Source = 'map' | 'row' | 'filled'
export type ForestTree = { x: number; z: number; s: number; yaw: number; kind: TreeKind; source: Source; tint: number }

/** One note for each thing in this file that the map doesn't give: what was done, and why. */
export const NATURE_NOTES: { what: string; note: string; src?: string }[] = [
  {
    what: 'Trees in the woods and on the lawns',
    note: 'OpenStreetMap maps 170 single trees, 6 tree rows and 21 woods, but not each tree in a wood. The rest are filled in for looks: close together inside the mapped woods, further apart on the open park, sparse on mapped lawns. Each crown is drawn larger than the map\'s 1:6, so about 700 trees close the canopy the way the real 6000 do. Species are a mix of those Wikipedia lists for the park, not a survey.',
    src: 'Wikipedia, Cubbon Park: "about 68 genera and 96 species with a total of around 6000 plants/trees"',
  },
  {
    what: 'Bamboo',
    note: 'The four clumps OpenStreetMap names "Bamboo" stand where it puts them. A few more clumps are scattered through the woods, because the park\'s bamboo is "spread all across the park"; where each one stands is not known.',
    src: 'The News Minute, "40-yr-old bamboo grove in B\'luru\'s Cubbon Park nears end of lifespan" (around 200 bamboo trees)',
  },
  {
    what: 'Rose Garden beds',
    note: 'The garden\'s outline is from OpenStreetMap, in front of the State Central Library as Wikipedia says. The rows of rose beds inside it are drawn for looks; the real bed layout is not mapped.',
    src: 'Wikipedia, Cubbon Park (the rose garden fronts the Seshadri Iyer Memorial Hall)',
  },
  { what: 'Flowerbeds and small gardens', note: 'Outlines from OpenStreetMap; the flowering shrubs inside are for looks.' },
  { what: 'Nurseries', note: 'The two nursery outlines are from OpenStreetMap; the rows of potted saplings and the shade-net house are for looks.' },
  {
    what: 'Bal Bhavan toy train',
    note: 'Bal Bhavan runs the Putani Express, a toy train with three coaches on a 1.2 km loop. OpenStreetMap does not map its track yet, so a short oval loop is drawn in the open part of the mapped Bal Bhavan grounds, clear of its buildings. It is much shorter than the real loop. If a later map trace has the track, it is used instead.',
    src: 'Wikipedia, Cubbon Park (Putani Express, 1.2 km); Deccan Herald, "Refurbished Putani Express sees high footfall on weekends" (three compartments)',
  },
  {
    what: 'Bal Bhavan boats',
    note: 'Bal Bhavan offers row, pedal and motor boat rides, but no source says which water they use. The boats float on the Lotus Pond, the mapped pond at the edge of Bal Bhavan.',
    src: 'Public TV, "Bal Bhavan in Cubbon Park drawing crowds after renovation"',
  },
  { what: 'Lotus Pond', note: 'The pond is mapped and named Lotus Pond; the pads and flowers on it are for looks.' },
]

// --- small tools ------------------------------------------------------------------------------------

function seeded(seed: number) {
  let s = seed >>> 0
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296
}
const r1 = (v: number) => Math.round(v * 10) / 10
const within = (x: number, z: number, m = LIMIT) => Math.abs(x) < m && Math.abs(z) < m
const nearDistrict = (ring: XZ[]) => ring.some(([x, z]) => within(x, z, HALF))
const areaOf = (ring: XZ[]) => {
  let a = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1])
  return Math.abs(a / 2)
}
const RAW = raw as unknown as OsmTrace
const xz = ([lat, lng]: [number, number]): XZ => {
  const p = toGame(lat, lng)
  return [r1(p.x), r1(p.z)]
}

/** A 1 m raster of a set of outlines, filled by scanline: cheap "is this point in any of them?". */
const RC = 1
const RN = Math.ceil((HALF * 2) / RC)
function raster(rings: XZ[][]) {
  const g = new Uint8Array(RN * RN)
  for (const ring of rings) {
    const b = bounds(ring)
    const j0 = Math.max(0, Math.floor((b.z0 + HALF) / RC))
    const j1 = Math.min(RN - 1, Math.floor((b.z1 + HALF) / RC))
    const xs: number[] = []
    for (let j = j0; j <= j1; j++) {
      const z = -HALF + (j + 0.5) * RC
      xs.length = 0
      for (let i = 0, k = ring.length - 1; i < ring.length; k = i++) {
        const [xi, zi] = ring[i]
        const [xk, zk] = ring[k]
        if (zi > z !== zk > z) xs.push(xi + ((z - zi) * (xk - xi)) / (zk - zi))
      }
      xs.sort((a, c) => a - c)
      for (let q = 0; q + 1 < xs.length; q += 2) {
        const i0 = Math.max(0, Math.ceil((xs[q] + HALF) / RC - 0.5))
        const i1 = Math.min(RN - 1, Math.floor((xs[q + 1] + HALF) / RC - 0.5))
        for (let i = i0; i <= i1; i++) g[j * RN + i] = 1
      }
    }
  }
  return (x: number, z: number) => {
    const i = Math.floor((x + HALF) / RC)
    const j = Math.floor((z + HALF) / RC)
    return i >= 0 && j >= 0 && i < RN && j < RN && g[j * RN + i] === 1
  }
}

// --- the mapped green areas ---------------------------------------------------------------------------

const areas = (kind: string) => TRACED.areas.filter((a) => a.kind === kind && nearDistrict(a.ring))
const WOOD = [...areas('natural:wood'), ...areas('natural:scrub')]
const GRASS = areas('landuse:grass')
const PARKS = areas('leisure:park')
const GARDENS = areas('leisure:garden')
/** Planted gardens big enough to be wooded grounds (Raj Bhavan's) get trees, not flowerbeds. */
const BIG_GARDEN = 1000
export const ROSE_GARDEN: TracedArea | undefined = GARDENS.find((a) => a.name === 'Rose Garden')
export const NURSERIES = areas('landuse:plant_nursery')
export const FLOWER_GARDENS: TracedArea[] = [
  ...areas('landuse:flowerbed'),
  ...GARDENS.filter((a) => a !== ROSE_GARDEN && areaOf(a.ring) < BIG_GARDEN && areaOf(a.ring) > 6),
]
export const BAL_BHAVAN: TracedArea | undefined =
  PARKS.find((a) => a.name === 'Jawahar Bal Bhavan Childrens Park') ?? PARKS.find((a) => /bal bhavan/i.test(a.name ?? ''))
export const LOTUS_POND: TracedArea | undefined = TRACED.areas.find((a) => a.kind === 'natural:water' && a.name === 'Lotus Pond')

const inWood = raster(WOOD.map((a) => a.ring))
const inGrass = raster(GRASS.map((a) => a.ring))
const inGreen = raster([PARK.ring, ...PARKS.map((a) => a.ring), ...GARDENS.filter((a) => areaOf(a.ring) >= BIG_GARDEN).map((a) => a.ring)])
/** Ground kept for beds, pots and pads: no tree stands here. */
const inBeds = raster([...(ROSE_GARDEN ? [ROSE_GARDEN.ring] : []), ...NURSERIES.map((a) => a.ring), ...FLOWER_GARDENS.map((a) => a.ring)])

// --- Bal Bhavan's toy train ----------------------------------------------------------------------------

/** The loop the Putani Express runs, closed (last point = first). From the map if it has the track. */
export const TRAIN_TRACK: { pts: XZ[]; mapped: boolean } = (() => {
  if (!BAL_BHAVAN) return { pts: [], mapped: false }
  const ring = BAL_BHAVAN.ring
  // a mapped miniature railway with most of its points in Bal Bhavan
  for (const el of RAW.elements) {
    if (el.type !== 'way' || !['miniature', 'narrow_gauge'].includes(el.tags.railway ?? '')) continue
    const pts = el.geometry.map(xz)
    if (pts.filter(([x, z]) => inRing(x, z, ring)).length < pts.length * 0.6) continue
    const closed = pts.length > 3 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1
    return { pts: closed ? pts : [...pts, pts[0]], mapped: true }
  }
  // APPROX: an oval inside the grounds, kept off the buildings and the water
  const m = minRect(ring)
  const vx = -m.uz
  const vz = m.ux
  const ok = (x: number, z: number) => {
    if (!inRing(x, z, ring)) return false
    for (const [dx, dz] of [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]]) {
      const g = groundAt(x + dx, z + dz)
      if (g === G.Water || g === G.Road) return false
      if (!rectFree(x + dx, z + dz, 0.3, 0.3)) return false
    }
    return true
  }
  // the biggest oval that fits anywhere in the grounds, lying along them
  const oval = (cx: number, cz: number, a: number, b: number) => {
    const n = Math.max(32, Math.round((PI * (a + b)) / 1.5))
    const pts: XZ[] = []
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * PI * 2
      pts.push([r1(cx + m.ux * Math.cos(t) * a + vx * Math.sin(t) * b), r1(cz + m.uz * Math.cos(t) * a + vz * Math.sin(t) * b)])
    }
    pts[n] = pts[0]
    return pts
  }
  for (let a = (m.long / 2) * 0.85; a >= 7; a -= 1) {
    const b = Math.max(3.5, Math.min((m.short / 2) * 0.8, a / 2.2))
    for (let u = -m.long / 2 + a; u <= m.long / 2 - a; u += 2)
      for (let v = -m.short / 2 + b; v <= m.short / 2 - b; v += 2) {
        const pts = oval(m.cx + m.ux * u + vx * v, m.cz + m.uz * u + vz * v, a, b)
        if (pts.every(([x, z]) => ok(x, z))) return { pts, mapped: false }
      }
  }
  return { pts: [], mapped: false }
})()
/** Engine + three coaches (Deccan Herald: "the train has three compartments"). */
export const TRAIN_CARS = 4
const nearTrack = (x: number, z: number, d: number) => {
  const p = TRAIN_TRACK.pts
  for (let i = 1; i < p.length; i++) if (segDist(x, z, p[i - 1], p[i]) < d) return true
  return false
}

// --- Bal Bhavan's boats, on the Lotus Pond --------------------------------------------------------------

export type Boat = { x: number; z: number; yaw: number; kind: 'pedal' | 'row'; colour: string }
export const BOATS: Boat[] = (() => {
  if (!LOTUS_POND) return []
  const ring = LOTUS_POND.ring
  const m = minRect(ring)
  const out: Boat[] = []
  const colours = ['#E8552E', '#F2C230', '#2E6FB7', '#F3EDE1']
  // moored in a row along the pond's long side nearest Bal Bhavan, the rest out on the water
  // the boat's bow (local +Z) points along the pond's long side, give or take a little
  const spots: [number, number][] = [
    [-0.3, 0.15],
    [-0.1, 0.18],
    [0.12, -0.12],
    [0.3, 0.05],
  ]
  spots.forEach(([a, b], i) => {
    const x = m.cx + m.ux * a * m.long + -m.uz * b * m.short
    const z = m.cz + m.uz * a * m.long + m.ux * b * m.short
    if (!inRing(x, z, ring)) return
    out.push({ x: r1(x), z: r1(z), yaw: Math.atan2(m.ux, m.uz) + (i % 2 ? 0.5 : -0.3), kind: i === 3 ? 'row' : 'pedal', colour: colours[i % colours.length] })
  })
  return out
})()

/** Lotus pads on the Lotus Pond: x, z, radius, flowering. */
export const LOTUS_PADS: [number, number, number, boolean][] = (() => {
  if (!LOTUS_POND) return []
  const r = seeded(5150)
  const b = bounds(LOTUS_POND.ring)
  const out: [number, number, number, boolean][] = []
  for (let k = 0; k < 900 && out.length < 90; k++) {
    const x = r1(b.x0 + r() * (b.x1 - b.x0))
    const z = r1(b.z0 + r() * (b.z1 - b.z0))
    if (!inRing(x, z, LOTUS_POND.ring) || BOATS.some((q) => Math.hypot(q.x - x, q.z - z) < 1.8)) continue
    const rad = 0.25 + r() * 0.3
    // the whole pad on the water, not over the bank
    const ring = LOTUS_POND.ring
    if (ring.some((p, i) => segDist(x, z, p, ring[(i + 1) % ring.length]) < rad)) continue
    if (out.some(([px, pz, pr]) => Math.hypot(px - x, pz - z) < pr + rad)) continue
    out.push([x, z, Math.round(rad * 100) / 100, r() < 0.22])
  }
  return out
})()

// --- the trees ----------------------------------------------------------------------------------------

/** Places people gather, kept clear of new trees so they stay open to stand in. */
const CLEAR: [number, number, number][] = [
  [BANDSTAND.x, BANDSTAND.z, 11],
  [STATUE.x, STATUE.z, 6],
  [LIBRARY.x, (FORECOURT.z0 + FORECOURT.z1) / 2, 9],
  [CHILDRENS.x, CHILDRENS.z + CHILDRENS.d / 2 + 2.5, 7],
  [(STALLS[0].x + STALLS[2].x) / 2, STALL_Z - 2.5, 10],
  [(READING_LAWN.x0 + READING_LAWN.x1) / 2, (READING_LAWN.z0 + READING_LAWN.z1) / 2, 11],
  [VS_FOOT[0], VS_FOOT[1], 10],
  [CUBBON_PORTAL.x, CUBBON_PORTAL.z, 9],
  [TEJAS.x, TEJAS.z, 6],
  [GROVE.x, GROVE.z + 11, 4],
  ...ENTRANCES.map((e): [number, number, number] => [e.x, e.z, 5]),
]
const clearOf = (x: number, z: number) => CLEAR.every(([cx, cz, r]) => Math.hypot(x - cx, z - cz) > r)

/** Ground a trunk can stand on: no road, path, paving, pitch, water or bed, and nothing built. */
function canStand(x: number, z: number, hw = 0.6) {
  if (!within(x, z)) return false
  const g = groundAt(x, z)
  if (g !== G.Lawn) return false
  // a trunk beside a path is fine, on its edge is not
  for (const [dx, dz] of [[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]]) {
    const h = groundAt(x + dx, z + dz)
    if (h === G.Road || h === G.Water || h === G.Path) return false
  }
  if (inBeds(x, z) || !clearOf(x, z) || nearTrack(x, z, 2.2)) return false
  return rectFree(x, z, hw, hw)
}

/** How far apart filled trees stand here, or null where none are filled in. */
function spacingAt(x: number, z: number) {
  if (inWood(x, z)) return 3.2
  if (!inGreen(x, z)) return null
  // the mapped lawns stay open, with a tree here and there
  if (inGrass(x, z)) return 12
  return 4.6
}

/** Species mixes for looks, from the trees Wikipedia names for the park. */
const WOOD_MIX: [TreeKind, number][] = [
  ['mahogany', 0.28],
  ['rain', 0.22],
  ['ficus', 0.14],
  ['silverOak', 0.16],
  ['polyalthia', 0.06],
  ['gulmohar', 0.06],
  ['bamboo', 0.08],
]
const LAWN_MIX: [TreeKind, number][] = [
  ['rain', 0.34],
  ['mahogany', 0.18],
  ['silverOak', 0.16],
  ['gulmohar', 0.16],
  ['ficus', 0.1],
  ['polyalthia', 0.06],
]
const pick = (mix: [TreeKind, number][], u: number) => {
  for (const [k, w] of mix) if ((u -= w) < 0) return k
  return mix[0][0]
}

/** Trunk collider half-width, by kind (a bamboo clump is wider). */
export const TRUNK: Record<TreeKind, number> = { rain: 0.4, mahogany: 0.35, silverOak: 0.28, ficus: 0.6, gulmohar: 0.3, polyalthia: 0.25, bamboo: 0.8 }

function plant(): ForestTree[] {
  const r = seeded(6007)
  const out: ForestTree[] = []
  // a hash of trees by 4 m cell, for spacing checks
  const CELL = 4
  const hash = new Map<string, ForestTree[]>()
  const key = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`
  const add = (t: ForestTree) => {
    out.push(t)
    const k = key(t.x, t.z)
    hash.set(k, [...(hash.get(k) ?? []), t])
  }
  const tooClose = (x: number, z: number, gap: number) => {
    const n = Math.ceil(gap / CELL)
    const ci = Math.floor(x / CELL)
    const cj = Math.floor(z / CELL)
    for (let dj = -n; dj <= n; dj++)
      for (let di = -n; di <= n; di++) for (const t of hash.get(`${ci + di},${cj + dj}`) ?? []) if (Math.hypot(t.x - x, t.z - z) < gap) return true
    return false
  }

  // MAP: every mapped tree (layout.ts has already stepped each off its path); palms and pines stay there
  for (const t of CUBBON_TREES) {
    if (t.kind === 'palm' || t.kind === 'pine') {
      hash.set(key(t.x, t.z), [...(hash.get(key(t.x, t.z)) ?? []), { ...t, yaw: 0, kind: 'rain', source: 'map', tint: 0 }])
      continue
    }
    const kind: TreeKind = t.kind === 'bamboo' ? 'bamboo' : t.kind === 'gulmohar' ? 'gulmohar' : t.banyan ? 'ficus' : 'rain'
    add({ x: t.x, z: t.z, s: kind === 'bamboo' ? 1.1 : t.s, yaw: r() * PI * 2, kind, source: 'map', tint: r() })
  }
  // MAP: the mapped bamboo is a clump, so each gets companions close round it
  for (const t of out.filter((q) => q.kind === 'bamboo')) {
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * PI * 2 + r()
      const d = 2.2 + r() * 1.2
      const x = r1(t.x + Math.cos(a) * d)
      const z = r1(t.z + Math.sin(a) * d)
      if (canStand(x, z, 0.8) && !tooClose(x, z, 1.8)) add({ x, z, s: 0.85 + r() * 0.3, yaw: r() * PI * 2, kind: 'bamboo', source: 'map', tint: r() })
    }
  }

  // ROW: the mapped tree rows, a tree every 3.5 m along each (the map gives the line, not the trees)
  for (const el of RAW.elements) {
    if (el.type !== 'way' || el.tags.natural !== 'tree_row') continue
    const pts = el.geometry.map(xz)
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1]
      const [bx, bz] = pts[i]
      const len = Math.hypot(bx - ax, bz - az)
      for (let d = 0; d <= len; d += 3.5) {
        let x = ax + ((bx - ax) * d) / (len || 1)
        let z = az + ((bz - az) * d) / (len || 1)
        // a row lines a path: step onto the verge if the line is on it
        if (!canStand(x, z, 0.4))
          for (const off of [1.2, -1.2, 2, -2]) {
            const nx = x + (-(bz - az) / (len || 1)) * off
            const nz = z + ((bx - ax) / (len || 1)) * off
            if (canStand(nx, nz, 0.4)) {
              ;[x, z] = [nx, nz]
              break
            }
          }
        if (!canStand(x, z, 0.4) || tooClose(x, z, 2.5)) continue
        add({ x: r1(x), z: r1(z), s: 0.9 + r() * 0.15, yaw: r() * PI * 2, kind: 'polyalthia', source: 'row', tint: r() })
      }
    }
  }

  // FILLED: every open metre of the green, visited in a shuffled order, gets a tree if none stands
  // within the spacing for its ground: closest in the woods, open on the mapped lawns
  const spots: XZ[] = []
  for (let x = -LIMIT; x <= LIMIT; x += 1) for (let z = -LIMIT; z <= LIMIT; z += 1) if (spacingAt(x, z) !== null) spots.push([x + (r() - 0.5) * 0.9, z + (r() - 0.5) * 0.9])
  for (let i = spots.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[spots[i], spots[j]] = [spots[j], spots[i]]
  }
  for (const [sx, sz] of spots) {
    const x = r1(sx)
    const z = r1(sz)
    const gap = spacingAt(x, z)
    if (gap === null) continue
    const wood = gap < 5
    const kind = pick(wood ? WOOD_MIX : LAWN_MIX, r())
    const hw = Math.min(0.9, TRUNK[kind] + 0.2)
    if (tooClose(x, z, kind === 'bamboo' ? Math.max(3, gap * 0.9) : gap * (0.8 + r() * 0.4)) || !canStand(x, z, hw)) continue
    const s = kind === 'polyalthia' ? 0.9 + r() * 0.2 : wood ? 0.85 + r() * 0.35 : 0.8 + r() * 0.35
    add({ x, z, s: Math.round(s * 100) / 100, yaw: r() * PI * 2, kind, source: 'filled', tint: r() })
  }
  return out
}

/** Every tree this file draws (palms and pines are drawn by World.tsx). */
export const FOREST: ForestTree[] = plant()
for (const t of FOREST) {
  if (t.source === 'map' && t.kind !== 'bamboo' && CUBBON_TREES.some((q) => q.x === t.x && q.z === t.z)) continue // layout.ts has its collider
  const h = TRUNK[t.kind] * (t.kind === 'bamboo' ? t.s : Math.min(1.2, t.s))
  cubbonColliders.push({ min: [t.x - h, 0, t.z - h], max: [t.x + h, 4, t.z + h] })
}

// --- the Rose Garden: rows of beds, one colour a row --------------------------------------------------

export type Rose = { x: number; z: number; colour: string }
const ROSE_COLOURS = ['#C8102E', '#E75480', '#F5EFE6', '#F2C230', '#F07A55', '#B0174F']
export const ROSES: Rose[] = (() => {
  if (!ROSE_GARDEN) return []
  const ring = ROSE_GARDEN.ring
  const m = minRect(ring)
  const vx = -m.uz
  const vz = m.ux
  const out: Rose[] = []
  // beds run along the garden's long side: 2 rows of roses, then a 1 m walk
  let row = 0
  for (let b = -m.short / 2 + 0.8; b < m.short / 2 - 0.5; b += 0.75) {
    if (row % 3 === 2) {
      row++
      continue
    }
    const colour = ROSE_COLOURS[Math.floor(row / 3) % ROSE_COLOURS.length]
    for (let a = -m.long / 2 + 0.8; a < m.long / 2 - 0.5; a += 0.7) {
      const x = m.cx + m.ux * a + vx * b
      const z = m.cz + m.uz * a + vz * b
      if (!inRing(x, z, ring)) continue
      const g = groundAt(x, z)
      if (g === G.Path || g === G.Road || g === G.Water || g === G.Paving) continue
      out.push({ x: r1(x), z: r1(z), colour })
    }
    row++
  }
  return out
})()
/** The rose beds' long direction, so the soil strips line up with the rows. */
export const ROSE_YAW = ROSE_GARDEN ? (() => { const m = minRect(ROSE_GARDEN.ring); return Math.atan2(m.ux, m.uz) })() : 0

// --- flowerbeds and small gardens: flowering shrubs ----------------------------------------------------

const SHRUB_COLOURS = ['#C2185B', '#E8552E', '#F2C230', '#F5EFE6', '#9C27B0', '#FF8A3D']
export const SHRUBS: Rose[] = (() => {
  const out: Rose[] = []
  const r = seeded(7311)
  for (const gdn of FLOWER_GARDENS) {
    const b = bounds(gdn.ring)
    const step = 1.3
    for (let z = b.z0 + 0.6; z < b.z1; z += step)
      for (let x = b.x0 + 0.6; x < b.x1; x += step) {
        const jx = x + (r() - 0.5) * 0.5
        const jz = z + (r() - 0.5) * 0.5
        if (!within(jx, jz) || !inRing(jx, jz, gdn.ring)) continue
        const g = groundAt(jx, jz)
        if (g === G.Path || g === G.Road || g === G.Water || g === G.Paving) continue
        if (!rectFree(jx, jz, 0.3, 0.3) || r() < 0.25) continue
        out.push({ x: r1(jx), z: r1(jz), colour: SHRUB_COLOURS[Math.floor(r() * SHRUB_COLOURS.length)] })
        if (out.length > 1400) return out
      }
  }
  return out
})()

// --- the nurseries: rows of potted saplings, and a shade-net house --------------------------------------

export const POTS: [number, number, number][] = []
export const SHADE_HOUSES: { x: number; z: number; w: number; d: number; yaw: number }[] = []
for (const n of NURSERIES) {
  if (!nearDistrict(n.ring)) continue
  const m = minRect(n.ring)
  const vx = -m.uz
  const vz = m.ux
  const r = seeded(n.id % 100000)
  // the shade house: the middle third, along the long side
  const house = { x: m.cx, z: m.cz, w: Math.min(12, m.long * 0.45), d: Math.min(6, m.short * 0.35), yaw: Math.atan2(m.ux, m.uz) }
  const inHouse = (a: number, b: number) => Math.abs(a) < house.w / 2 + 0.4 && Math.abs(b) < house.d / 2 + 0.4
  let placed = false
  for (let b = -m.short / 2 + 0.6; b < m.short / 2 - 0.4; b += 0.7) {
    if (Math.round((b + m.short) / 0.7) % 5 === 4) continue // an aisle every fifth row
    for (let a = -m.long / 2 + 0.6; a < m.long / 2 - 0.4; a += 0.6) {
      const x = r1(m.cx + m.ux * a + vx * b)
      const z = r1(m.cz + m.uz * a + vz * b)
      if (!within(x, z) || !inRing(x, z, n.ring)) continue
      const g = groundAt(x, z)
      if (g === G.Path || g === G.Road || g === G.Water) continue
      if (!rectFree(x, z, 0.25, 0.25)) continue
      if (inHouse(a, b)) placed = true
      POTS.push([r1(x), r1(z), 0.7 + r() * 0.6])
    }
  }
  if (placed) {
    SHADE_HOUSES.push({ ...house, x: r1(house.x), z: r1(house.z) })
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const x = house.x + m.ux * sx * (house.w / 2) + vx * sz * (house.d / 2)
      const z = house.z + m.uz * sx * (house.w / 2) + vz * sz * (house.d / 2)
      cubbonColliders.push({ min: [x - 0.1, 0, z - 0.1], max: [x + 0.1, 3, z + 0.1] })
    }
  }
}

/** Where the toy train's sleepers go, and which way each lies. */
export function trackSleepers(step = 0.9) {
  const out: [number, number, number][] = []
  const p = TRAIN_TRACK.pts
  for (let i = 1; i < p.length; i++) {
    const [ax, az] = p[i - 1]
    const [bx, bz] = p[i]
    const len = Math.hypot(bx - ax, bz - az)
    const yaw = Math.atan2(bx - ax, bz - az)
    for (let d = 0; d < len; d += step) out.push([ax + ((bx - ax) * d) / len, az + ((bz - az) * d) / len, yaw])
  }
  return out
}

/** A point `dist` metres round the track, and the way it faces. */
export function alongTrack(dist: number): { x: number; z: number; yaw: number } {
  const p = TRAIN_TRACK.pts
  if (p.length < 2) return { x: 0, z: 0, yaw: 0 }
  const total = TRACK_LENGTH
  let d = ((dist % total) + total) % total
  for (let i = 1; i < p.length; i++) {
    const [ax, az] = p[i - 1]
    const [bx, bz] = p[i]
    const len = Math.hypot(bx - ax, bz - az)
    if (d <= len || i === p.length - 1) {
      const t = len ? Math.min(1, d / len) : 0
      return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, yaw: Math.atan2(bx - ax, bz - az) }
    }
    d -= len
  }
  return { x: p[0][0], z: p[0][1], yaw: 0 }
}
export const TRACK_LENGTH = TRAIN_TRACK.pts.reduce((s, p, i, a) => (i ? s + Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) : 0), 0)

/** Centre of the woods, for anyone wanting to know where the park is thickest. */
export const WOOD_CENTRES: XZ[] = WOOD.map((w) => centroid(w.ring))
