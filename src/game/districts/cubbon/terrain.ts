import raw from '@/data/cubbon-elevation.json'
import { BASE } from '../../layout'
import { MAP_SCALE } from './geo'
import { BANDSTAND_OUTLINE, CHILDRENS_OUTLINE, HALF, HC_OUTLINE, SCL_OUTLINE, TRACED, VS_OUTLINE, bounds, inRing, segDist, type XZ } from './map'

// The lie of the land: Cubbon Park's real slopes, from the Copernicus GLO-30 elevation model
// (src/data/cubbon-elevation.json, made by scripts/elevation-cubbon.py). The park sits on a
// ridge: the ground falls from the Vidhana Soudha side in the north towards Hudson Circle and
// the stadiums in the south, about 35 m in all, which at the map's 1:6 is about 6 game metres.
//
// Use it for everything that stands on the ground:
//
//   groundY(x, z)       the height of the ground surface (BASE included): put a thing's foot here
//   heightAt(x, z)      the same without BASE, how far the ground has risen or fallen from flat
//   footY(ring)         the lowest ground under an outline: stand a building there, so no wall floats
//   drapePositions(p)   lifts every vertex of a flat ground geometry onto the slopes
//   EDGE                how far out the ground's shape reaches: draw the ground to here
//   tessellate(...)     cuts big flat triangles small enough to follow the slopes
//   onGround(box)       moves a collider onto the slope
//
// Flat by nature: the hand-built landmarks' footprints, sports pitches, tracks, pools and water
// stand on level pads that blend into the slope around them.
//
// What this data can't show: GLO-30 is a 30 m model of the surface (tree tops and roofs), so the
// ground is estimated from its low points and smoothed. The broad slopes are real; the park's
// small mounds (a metre or two across a few dozen metres) are not in any open data this game can
// reach, so they are left out rather than made up.

type Elevation = { cell: number; half: number; n: number; metresAboveSea: number[] }
const DEM = raw as unknown as Elevation

/** The real slopes run out to the drawn edge of the district (Traced.tsx EXT)... */
const REAL = HALF + 15
/** ...then ease back to level ground across the distant city, which stands on flat ground beyond. */
export const EDGE = REAL + 100

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

/** Real metres above sea level at the game's origin; everything is measured from here. */
const ORIGIN_ASL = rawAt(0, 0)

/** Catmull-Rom across the 5 m grid: smooth, so the ground never creases at a grid line. */
function rawAt(x: number, z: number) {
  const { cell, half, n, metresAboveSea: h } = DEM
  const fx = (x + half) / cell
  const fz = (z + half) / cell
  const i = Math.floor(fx)
  const j = Math.floor(fz)
  const tx = fx - i
  const tz = fz - j
  const get = (a: number, b: number) => h[Math.max(0, Math.min(n - 1, b)) * n + Math.max(0, Math.min(n - 1, a))]
  const cr = (p0: number, p1: number, p2: number, p3: number, t: number) =>
    0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t)
  const row = (b: number) => cr(get(i - 1, b), get(i, b), get(i + 1, b), get(i + 2, b), tx)
  return cr(row(j - 1), row(j), row(j + 1), row(j + 2), tz)
}

/** The real slope in game metres (1:6, like the map), faded to level at the district's edge. */
function slopeAt(x: number, z: number) {
  const fade = 1 - smooth(REAL, EDGE, Math.max(Math.abs(x), Math.abs(z)))
  return fade ? ((rawAt(x, z) - ORIGIN_ASL) / MAP_SCALE) * fade : 0
}

// the baked ground: a 1 m grid, filled the first time it is asked for (see bake())
const STEP = 1
const SIDE = Math.ceil((EDGE * 2) / STEP) + 1
let fine: Float32Array | null = null

// --- level pads ---------------------------------------------------------------------------------

/** How far a pad's level blends out into the slope around it, at least; a pad that sits further from the slope around it blends further, so the blend stays gentle. */
const BLEND = 8
const BLEND_PER_METRE = 30
const FLAT_KINDS = new Set(['leisure:pitch', 'leisure:track', 'leisure:stadium', 'leisure:swimming_pool', 'natural:water', 'amenity:fountain'])

type Pad = { ring: XZ[]; first: boolean; area: number; b: { x0: number; x1: number; z0: number; z1: number } }
const pads: Pad[] = []
/**
 * Level the ground under an outline, at the average height around it, blending out into the slope.
 * Bigger pads are levelled first, so a pond inside a forecourt takes the forecourt's level;
 * `first: false` (the hand-built landmarks) are levelled last and win.
 */
export function addPad(ring: XZ[], first = true) {
  if (ring.length < 3) return
  let area = 0
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i]
    const [bx, bz] = ring[(i + 1) % ring.length]
    area += (ax * bz - bx * az) / 2
  }
  pads.push({ ring, first, area: Math.abs(area), b: bounds(ring) })
  fine = null
}
for (const a of TRACED.areas) if (FLAT_KINDS.has(a.kind) && a.ring.some(([x, z]) => Math.abs(x) < REAL && Math.abs(z) < REAL)) addPad(a.ring)
for (const r of [VS_OUTLINE, HC_OUTLINE, SCL_OUTLINE, CHILDRENS_OUTLINE, BANDSTAND_OUTLINE]) addPad(r.ring, false)

function ringDist(x: number, z: number, ring: XZ[]) {
  if (inRing(x, z, ring)) return 0
  let d = Infinity
  for (let i = 0; i < ring.length; i++) d = Math.min(d, segDist(x, z, ring[i], ring[(i + 1) % ring.length]))
  return d
}

// --- the baked ground ---------------------------------------------------------------------------

function bake() {
  const g = new Float32Array(SIDE * SIDE)
  for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) g[j * SIDE + i] = slopeAt(-EDGE + i * STEP, -EDGE + j * STEP)
  const sample = (x: number, z: number) => {
    const i = Math.max(0, Math.min(SIDE - 1, Math.round((x + EDGE) / STEP)))
    const j = Math.max(0, Math.min(SIDE - 1, Math.round((z + EDGE) / STEP)))
    return g[j * SIDE + i]
  }
  const level = (p: Pad) => {
    let sum = 0
    for (const [x, z] of p.ring) sum += sample(x, z)
    const h = sum / p.ring.length
    let dev = 0
    for (const [x, z] of p.ring) dev = Math.max(dev, Math.abs(sample(x, z) - h))
    return { h, B: Math.max(BLEND, dev * BLEND_PER_METRE) }
  }
  const order = [...pads].sort((a, b) => b.area - a.area)
  for (const p of order.filter((q) => q.first)) flatten(g, p, level(p))
  // ease the seams where one pad's blend meets another's
  blur(g, 4)
  for (const p of order.filter((q) => !q.first)) flatten(g, p, level(p))
  return (fine = g)
}

function blur(g: Float32Array, r: number) {
  const tmp = new Float32Array(g.length)
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < SIDE; j++) {
      let acc = 0
      for (let i = -r; i <= r; i++) acc += g[j * SIDE + Math.max(0, Math.min(SIDE - 1, i))]
      for (let i = 0; i < SIDE; i++) {
        tmp[j * SIDE + i] = acc / (2 * r + 1)
        acc += g[j * SIDE + Math.min(SIDE - 1, i + r + 1)] - g[j * SIDE + Math.max(0, i - r)]
      }
    }
    for (let i = 0; i < SIDE; i++) {
      let acc = 0
      for (let j = -r; j <= r; j++) acc += tmp[Math.max(0, Math.min(SIDE - 1, j)) * SIDE + i]
      for (let j = 0; j < SIDE; j++) {
        g[j * SIDE + i] = acc / (2 * r + 1)
        acc += tmp[Math.min(SIDE - 1, j + r + 1) * SIDE + i] - tmp[Math.max(0, j - r) * SIDE + i]
      }
    }
  }
}

function flatten(g: Float32Array, p: Pad, { h: level, B }: { h: number; B: number }) {
  const i0 = Math.max(0, Math.floor((p.b.x0 - B + EDGE) / STEP))
  const i1 = Math.min(SIDE - 1, Math.ceil((p.b.x1 + B + EDGE) / STEP))
  const j0 = Math.max(0, Math.floor((p.b.z0 - B + EDGE) / STEP))
  const j1 = Math.min(SIDE - 1, Math.ceil((p.b.z1 + B + EDGE) / STEP))
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const w = 1 - smooth(0, B, ringDist(-EDGE + i * STEP, -EDGE + j * STEP, p.ring))
      if (w > 0) g[j * SIDE + i] += (level - g[j * SIDE + i]) * w
    }
}

/** How far the ground has risen (or fallen, below 0) from the flat district at (x, z), in game metres. */
export function heightAt(x: number, z: number) {
  const fx = (x + EDGE) / STEP
  const fz = (z + EDGE) / STEP
  if (fx <= 0 || fz <= 0 || fx >= SIDE - 1 || fz >= SIDE - 1) return 0
  const g = fine ?? bake()
  const i = Math.floor(fx)
  const j = Math.floor(fz)
  const tx = fx - i
  const tz = fz - j
  const a = g[j * SIDE + i]
  const b = g[j * SIDE + i + 1]
  const c = g[(j + 1) * SIDE + i]
  const d = g[(j + 1) * SIDE + i + 1]
  return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz
}

/** The ground surface at (x, z): where a person's feet, a bench's legs or a lamp post's base go. */
export const groundY = (x: number, z: number) => BASE + heightAt(x, z)

/** The lowest ground under an outline (its corners and middle): stand a building there and let its walls run into the slope. */
export function footY(ring: XZ[]) {
  let lo = Infinity
  let sx = 0
  let sz = 0
  for (const [x, z] of ring) {
    lo = Math.min(lo, heightAt(x, z))
    sx += x
    sz += z
  }
  if (ring.length) lo = Math.min(lo, heightAt(sx / ring.length, sz / ring.length))
  return BASE + (Number.isFinite(lo) ? lo : 0)
}

/** How much the ground rises across an outline: how far a wall must run down to meet the low side. */
export function riseUnder(ring: XZ[]) {
  let lo = Infinity
  let hi = -Infinity
  for (const [x, z] of ring) {
    const h = heightAt(x, z)
    lo = Math.min(lo, h)
    hi = Math.max(hi, h)
  }
  return Number.isFinite(lo) ? hi - lo : 0
}

/** An axis-aligned box (a collider) moved onto the ground beneath it: its floor stays the same height above the lowest corner. */
export function onGround<T extends { min: number[]; max: number[] }>(b: T): T {
  const hs = [heightAt(b.min[0], b.min[2]), heightAt(b.max[0], b.min[2]), heightAt(b.min[0], b.max[2]), heightAt(b.max[0], b.max[2])]
  const lo = Math.min(...hs)
  const hi = Math.max(...hs)
  return { ...b, min: [b.min[0], b.min[1] + lo, b.min[2]], max: [b.max[0], b.max[1] + hi, b.max[2]] }
}

// --- laying flat ground geometry onto the slopes --------------------------------------------------

/** Splits triangles (x, y, z per vertex, three vertices each) until no edge is longer than `max`. */
export function tessellate(pos: ArrayLike<number>, uvs: ArrayLike<number> | null, max = 1.5) {
  const outP: number[] = []
  const outU: number[] = []
  const m2 = max * max
  // one vertex: x, y, z, u, v
  const split = (a: number[], b: number[], c: number[], depth: number): void => {
    const ab = (a[0] - b[0]) ** 2 + (a[2] - b[2]) ** 2
    const bc = (b[0] - c[0]) ** 2 + (b[2] - c[2]) ** 2
    const ca = (c[0] - a[0]) ** 2 + (c[2] - a[2]) ** 2
    const top = Math.max(ab, bc, ca)
    if (top <= m2 || depth > 24) {
      for (const v of [a, b, c]) {
        outP.push(v[0], v[1], v[2])
        outU.push(v[3], v[4])
      }
      return
    }
    // halve the longest edge: two triangles, same winding
    const mid = (p: number[], q: number[]) => p.map((x, i) => (x + q[i]) / 2)
    if (top === ab) {
      const m = mid(a, b)
      split(a, m, c, depth + 1)
      split(m, b, c, depth + 1)
    } else if (top === bc) {
      const m = mid(b, c)
      split(b, m, a, depth + 1)
      split(m, c, a, depth + 1)
    } else {
      const m = mid(c, a)
      split(c, m, b, depth + 1)
      split(m, a, b, depth + 1)
    }
  }
  const vert = (k: number) => [pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2], uvs ? uvs[k * 2] : 0, uvs ? uvs[k * 2 + 1] : 0]
  for (let t = 0; t < pos.length / 3; t += 3) split(vert(t), vert(t + 1), vert(t + 2), 0)
  return { pos: outP, uvs: uvs ? outU : null }
}

/** Lifts every vertex of a position array (x, y, z, ...) by the ground's height under it. */
export function drapePositions(pos: ArrayLike<number> & { [i: number]: number }) {
  for (let i = 0; i < pos.length; i += 3) pos[i + 1] += heightAt(pos[i], pos[i + 2])
  return pos
}
