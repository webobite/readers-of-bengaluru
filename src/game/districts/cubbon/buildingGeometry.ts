import * as THREE from 'three'
import { C } from '@/lib/palette'
import { centroid, inRing, minRect, segDist, type XZ } from './map'
import type { Look } from './buildings'

// One merged, vertex-coloured geometry for the traced buildings (buildings.ts says what each looks
// like; this draws it). Walls, windows, shopfronts, balconies, roofs of every shape, and the
// towers, domes, minarets and steeples of the places of worship, all in one draw call per area.

export type Drawn = { id: number; ring: XZ[]; look: Look; /** ground level under the building */ foot: number; /** how far the walls reach below `foot`, where the ground slopes away */ under: number }

type V = [number, number, number]
const GLASS = C.GLASS
const GOLD = C.AUTO_YELLOW

class Out {
  pos: number[] = []
  nor: number[] = []
  col: number[] = []
  private c = new THREE.Color()
  /** A triangle; turned round if needed so it faces `out` (a direction it should face). */
  tri(a: V, b: V, c: V, colour: string, out?: V) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    const len = Math.hypot(n[0], n[1], n[2])
    if (len < 1e-9) return
    n = n.map((k) => k / len)
    if (out && n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) {
      ;[b, c] = [c, b]
      n = n.map((k) => -k)
    }
    this.c.set(colour)
    for (const p of [a, b, c]) {
      this.pos.push(p[0], p[1], p[2])
      this.nor.push(n[0], n[1], n[2])
      this.col.push(this.c.r, this.c.g, this.c.b)
    }
  }
  quad(a: V, b: V, c: V, d: V, colour: string, out?: V) {
    this.tri(a, b, c, colour, out)
    this.tri(a, c, d, colour, out)
  }
  /** A box turned by `rot` about Y (radians), centred at x, z, from y0 to y1. Bottom left open. */
  box(x: number, z: number, y0: number, y1: number, w: number, d: number, rot: number, colour: string, bottom = false) {
    const cs = Math.cos(rot)
    const sn = Math.sin(rot)
    const at = (lx: number, lz: number, y: number): V => [x + lx * cs + lz * sn, y, z - lx * sn + lz * cs]
    const hw = w / 2
    const hd = d / 2
    const corners: [number, number][] = [
      [-hw, -hd],
      [hw, -hd],
      [hw, hd],
      [-hw, hd],
    ]
    for (let i = 0; i < 4; i++) {
      const [ax, az] = corners[i]
      const [bx, bz] = corners[(i + 1) % 4]
      const mx = (ax + bx) / 2
      const mz = (az + bz) / 2
      const o = at(mx, mz, 0)
      this.quad(at(ax, az, y0), at(bx, bz, y0), at(bx, bz, y1), at(ax, az, y1), colour, [o[0] - x, 0, o[2] - z])
    }
    this.quad(at(-hw, -hd, y1), at(hw, -hd, y1), at(hw, hd, y1), at(-hw, hd, y1), colour, [0, 1, 0])
    if (bottom) this.quad(at(-hw, -hd, y0), at(hw, -hd, y0), at(hw, hd, y0), at(-hw, hd, y0), colour, [0, -1, 0])
  }
  /** A round shape turned about a vertical axis: profile is [radius, height] pairs from the bottom up. */
  lathe(x: number, z: number, y: number, profile: [number, number][], colour: string, seg = 12) {
    for (let k = 0; k < seg; k++) {
      const a0 = (k / seg) * Math.PI * 2
      const a1 = ((k + 1) / seg) * Math.PI * 2
      for (let i = 0; i < profile.length - 1; i++) {
        const [r0, h0] = profile[i]
        const [r1, h1] = profile[i + 1]
        const p = (r: number, h: number, a: number): V => [x + Math.sin(a) * r, y + h, z + Math.cos(a) * r]
        const am = (a0 + a1) / 2
        const dr = r1 - r0
        const dh = h1 - h0
        // outward and up or down, along the profile's normal
        const out: V = [Math.sin(am) * dh, -dr, Math.cos(am) * dh]
        if (r0 < 1e-6) this.tri(p(r0, h0, am), p(r1, h1, a0), p(r1, h1, a1), colour, out)
        else if (r1 < 1e-6) this.tri(p(r0, h0, a0), p(r0, h0, a1), p(r1, h1, am), colour, out)
        else this.quad(p(r0, h0, a0), p(r0, h0, a1), p(r1, h1, a1), p(r1, h1, a0), colour, out)
      }
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.computeBoundingSphere()
    return g
  }
}

/** The outline walked so that each wall's outward side is on its left, x→z (as the old geometry did). */
function outward(ring: XZ[]) {
  let area = 0
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i]
    const [bx, bz] = ring[(i + 1) % ring.length]
    area += ax * bz - bx * az
  }
  return area > 0 ? [...ring].reverse() : ring
}

/** How far the middle of a shape is from its nearest wall: how big a tower or a dome can be. */
export function inradius(ring: XZ[]) {
  const [cx, cz] = centroid(ring)
  if (!inRing(cx, cz, ring)) return 0
  let d = Infinity
  for (let i = 0; i < ring.length; i++) d = Math.min(d, segDist(cx, cz, ring[i], ring[(i + 1) % ring.length]))
  return d
}

/** A flat face over an outline at height y (or under it, facing down). */
function cap(o: Out, ring: XZ[], y: number | ((p: XZ) => number), colour: string, down = false) {
  const contour = ring.map(([x, z]) => new THREE.Vector2(x, z))
  const yAt = typeof y === 'number' ? () => y : y
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(contour, [])) {
    const v = [ring[i], ring[j], ring[k]].map((p): V => [p[0], yAt(p), p[1]])
    o.tri(v[0], v[1], v[2], colour, [0, down ? -1 : 1, 0])
  }
}

// --- the facade kinds ------------------------------------------------------------------------------

type Front = { win: number; winH: number; sill: number; gap: number; chajja: boolean }
const FRONT: Partial<Record<Look['facade'], Front>> = {
  plain: { win: 1.0, winH: 0.5, sill: 0.3, gap: 2.0, chajja: true },
  house: { win: 0.9, winH: 0.45, sill: 0.32, gap: 2.0, chajja: true },
  apartments: { win: 0.9, winH: 0.45, sill: 0.32, gap: 1.8, chajja: true },
  shops: { win: 1.0, winH: 0.45, sill: 0.32, gap: 1.9, chajja: true },
  office: { win: 1.4, winH: 0.5, sill: 0.3, gap: 1.8, chajja: false },
  institution: { win: 1.5, winH: 0.45, sill: 0.3, gap: 2.0, chajja: true },
  heritage: { win: 0.8, winH: 0.58, sill: 0.22, gap: 1.6, chajja: false },
  granite: { win: 0.8, winH: 0.55, sill: 0.24, gap: 1.6, chajja: false },
  court: { win: 0.8, winH: 0.55, sill: 0.24, gap: 1.6, chajja: false },
  agiary: { win: 0.8, winH: 0.55, sill: 0.22, gap: 1.6, chajja: false },
  worship: { win: 0.7, winH: 0.5, sill: 0.3, gap: 1.8, chajja: false },
  church: { win: 0.55, winH: 0.65, sill: 0.2, gap: 1.4, chajja: false },
  mosque: { win: 0.7, winH: 0.55, sill: 0.25, gap: 1.6, chajja: false },
}

/** A window on a wall from a to b (outward normal n), centred `along` the wall, from y0 to y1. */
function windowAt(o: Out, a: XZ, ux: number, uz: number, n: V, along: number, w: number, y0: number, y1: number, glass: string, shade?: string) {
  const off = 0.03
  const p = (t: number, y: number, out = off): V => [a[0] + ux * t + n[0] * out, y, a[1] + uz * t + n[2] * out]
  o.quad(p(along - w / 2, y0), p(along + w / 2, y0), p(along + w / 2, y1), p(along - w / 2, y1), glass, n)
  if (shade) {
    // a chajja: the thin concrete sunshade over every window in Bengaluru
    const s0 = along - w / 2 - 0.15
    const s1 = along + w / 2 + 0.15
    const y = y1 + 0.12
    o.quad(p(s0, y, 0), p(s1, y, 0), p(s1, y, 0.32), p(s0, y, 0.32), shade, [0, 1, 0])
    o.quad(p(s0, y - 0.07, 0.32), p(s1, y - 0.07, 0.32), p(s1, y, 0.32), p(s0, y, 0.32), shade, n)
    o.quad(p(s0, y - 0.07, 0), p(s1, y - 0.07, 0), p(s1, y - 0.07, 0.32), p(s0, y - 0.07, 0.32), shade, [0, -1, 0])
  }
}

/** Evenly spaced slots along a wall of length len, `gap` apart, at least `min` from each end. */
function slots(len: number, gap: number, w: number) {
  const n = Math.floor((len - 0.4) / gap)
  if (n < 1) return len >= w + 0.5 ? [len / 2] : []
  const start = (len - (n - 1) * gap) / 2
  return Array.from({ length: n }, (_, i) => start + i * gap)
}

// --- one building ------------------------------------------------------------------------------------

export function drawBuilding(o: Out, b: Drawn) {
  const L = b.look
  const ring = outward(b.ring)
  const foot = b.foot + L.minH
  const bottom = b.foot - b.under + (L.minH > 0 ? L.minH : 0)
  const wallTop = foot + L.wallH
  const rect = minRect(ring)
  const [cx, cz] = centroid(ring)
  const rIn = inradius(ring)
  const stH = L.wallH / L.storeys

  // a skillion roof slopes its wall tops with it
  let topAt = (_p: XZ) => wallTop
  if (L.roof === 'skillion') {
    const d = L.roofDir ?? Math.atan2(-rect.uz, rect.ux) // OSM: the direction the roof slopes down to
    const dx = Math.sin(d)
    const dz = -Math.cos(d) // north is −z
    const proj = ring.map(([x, z]) => x * dx + z * dz)
    const lo = Math.min(...proj)
    const hi = Math.max(...proj)
    topAt = ([x, z]) => wallTop + L.roofH * (1 - (x * dx + z * dz - lo) / Math.max(1e-6, hi - lo))
  }

  // --- walls (a shelter is only a roof on posts)
  if (L.facade === 'shelter') {
    const y0 = wallTop - 0.3
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]
      const e = ring[(i + 1) % ring.length]
      o.quad([a[0], y0, a[1]], [e[0], y0, e[1]], [e[0], wallTop, e[1]], [a[0], wallTop, a[1]], L.wall)
      o.box(a[0], a[1], bottom, y0, 0.14, 0.14, 0, C.GRILLE)
    }
    cap(o, ring, wallTop, L.roofColour)
    cap(o, ring, y0, L.wall, true)
    return
  }
  if (L.facade === 'mantapa') {
    // an open pillared hall: a pillar at each corner, a stone slab on top
    for (const [x, z] of ring) o.box(x - Math.sign(x - cx) * 0.2, z - Math.sign(z - cz) * 0.2, bottom, wallTop - 0.3, 0.32, 0.32, 0, L.wall)
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]
      const e = ring[(i + 1) % ring.length]
      o.quad([a[0], wallTop - 0.3, a[1]], [e[0], wallTop - 0.3, e[1]], [e[0], wallTop, e[1]], [a[0], wallTop, a[1]], L.trim)
    }
    cap(o, ring, wallTop - 0.3, L.wall, true)
    cap(o, ring, wallTop, L.wall)
    plinth(o, ring, bottom, foot + 0.4, L.wall)
    templeTower(o, cx, cz, rect, Math.max(0.8, Math.min(rIn * 1.4, 2.2)), wallTop, L)
    return
  }

  const front = FRONT[L.facade]
  const striped = L.facade === 'temple'
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]
    const e = ring[(i + 1) % ring.length]
    const len = Math.hypot(e[0] - a[0], e[1] - a[1])
    if (len < 1e-3) continue
    const ux = (e[0] - a[0]) / len
    const uz = (e[1] - a[1]) / len
    const n: V = [-uz, 0, ux]
    const ta = topAt(a)
    const te = topAt(e)
    const wall = (y0: number, y1a: number, y1e: number, colour: string) => o.quad([a[0], y0, a[1]], [e[0], y0, e[1]], [e[0], y1e, e[1]], [a[0], y1a, a[1]], colour, n)
    const band = (y0: number, y1: number, colour: string, out = 0.04) => {
      const p = (t: number, y: number): V => [a[0] + ux * t + n[0] * out, y, a[1] + uz * t + n[2] * out]
      o.quad(p(0, y0), p(len, y0), p(len, y1), p(0, y1), colour, n)
    }

    if (striped) {
      // vertical red-ochre and white stripes, then a white band under the roof
      const k = Math.max(1, Math.round(len / 0.55))
      const yTop = Math.min(ta, te) - 0.4
      for (let s = 0; s < k; s++) {
        const p0: XZ = [a[0] + ux * (len * s) / k, a[1] + uz * (len * s) / k]
        const p1: XZ = [a[0] + ux * (len * (s + 1)) / k, a[1] + uz * (len * (s + 1)) / k]
        o.quad([p0[0], bottom, p0[1]], [p1[0], bottom, p1[1]], [p1[0], yTop, p1[1]], [p0[0], yTop, p0[1]], s % 2 ? L.wall : L.accent!, n)
      }
      wall(yTop, ta, te, L.wall)
      continue
    }
    wall(bottom, ta, te, L.wall)
    // a plinth, and a band of trim under the roof (the parapet)
    band(bottom, foot + 0.45, L.facade === 'glass' ? C.CONCRETE_AGED : L.trim, 0.02)
    if (L.roof === 'flat') band(wallTop - 0.4, wallTop, L.facade === 'mosque' || L.facade === 'dargah' ? L.accent! : L.trim, 0.05)

    if (L.facade === 'glass') {
      // a glass tower: a slab edge on every floor, a mullion every metre and a half
      for (let f = 1; f < L.storeys; f++) band(foot + f * stH - 0.18, foot + f * stH + 0.18, L.trim, 0.03)
      for (const t of slots(len, 1.5, 0.1)) {
        const p = (y: number, s: number): V => [a[0] + ux * (t + s) + n[0] * 0.05, y, a[1] + uz * (t + s) + n[2] * 0.05]
        o.quad(p(foot + 0.45, -0.04), p(foot + 0.45, 0.04), p(wallTop - 0.4, 0.04), p(wallTop - 0.4, -0.04), C.GRILLE, n)
      }
      continue
    }
    if (L.facade === 'bare' || L.facade === 'dargah' || !front) {
      if (L.facade === 'bare') for (let f = 1; f < L.storeys; f++) band(foot + f * stH - 0.12, foot + f * stH + 0.12, L.trim, 0.03)
      continue
    }

    // cornices on the old public buildings
    if (L.facade === 'heritage' || L.facade === 'granite' || L.facade === 'court' || L.facade === 'agiary')
      for (let f = 1; f < L.storeys; f++) band(foot + f * stH - 0.12, foot + f * stH + 0.12, L.trim, 0.06)

    const shopfront = L.facade === 'shops' || !!L.gallery
    for (let f = 0; f < L.storeys; f++) {
      const y = foot + f * stH
      if (f === 0 && shopfront && len >= 2) {
        // the ground floor: rolling shutters and glass under a shop board (a gallery: one big window)
        const h = Math.min(2.6, stH - 0.5)
        const w = len - 0.5
        if (L.gallery) windowAt(o, a, ux, uz, n, len / 2, w, y + 0.45, y + h, C.GLASS)
        else
          for (const t of slots(len, 2.4, 1.8)) windowAt(o, a, ux, uz, n, t, Math.min(2.0, w), y + 0.45, y + h, (Math.round(t * 7) + b.id) % 3 ? C.STEEL : GLASS)
        band(y + h + 0.1, y + h + 0.65, L.gallery ? C.WALL_WHITE : L.accent!, 0.09)
        continue
      }
      const winH = stH * front.winH
      const y0 = y + stH * front.sill
      const balcony = L.facade === 'apartments' && f > 0 && len >= 3
      const at = slots(len, front.gap, front.win)
      for (let s = 0; s < at.length; s++) {
        if (f === 0 && (L.facade === 'house' || L.facade === 'apartments') && s === Math.floor(at.length / 2) && len === longest(ring)) {
          // the front door
          windowAt(o, a, ux, uz, n, at[s], 0.95, y + 0.45, y + Math.min(2.2, stH - 0.4), C.WOOD, L.trim)
          continue
        }
        windowAt(o, a, ux, uz, n, at[s], front.win, y0, y0 + winH, GLASS, front.chajja ? L.trim : undefined)
      }
      if (balcony) balconyAt(o, a, ux, uz, n, len / 2, Math.min(len * 0.55, 3), y, L.trim)
    }
  }

  // --- the roof
  const pitchedOn = (L.roof === 'gabled' || L.roof === 'hipped') && ringArea(ring) / Math.max(1e-6, rect.long * rect.short) > 0.75
  if (L.roof === 'flat' || L.roof === 'skillion') {
    cap(o, ring, L.roof === 'skillion' ? topAt : wallTop - (L.facade === 'glass' ? 0 : 0.25), L.roofColour)
    if (L.roof === 'flat') rooftop(o, b, ring, cx, cz, rect, rIn, wallTop - 0.25)
  } else if (pitchedOn) pitched(o, rect, wallTop, L)
  else if (L.roof === 'dome' || L.roof === 'onion') {
    cap(o, ring, wallTop, L.wall)
    const r = Math.max(0.5, rIn * 0.95)
    o.lathe(cx, cz, wallTop, dome(r, L.roofH || r, L.roof === 'onion'), L.roofColour)
  } else {
    // pyramidal, and a gabled or hipped roof on an outline too far from a rectangle to carry one
    const apex: V = [cx, wallTop + (L.roofH || Math.min(3, rect.short * 0.45)), cz]
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]
      const e = ring[(i + 1) % ring.length]
      o.tri([a[0], wallTop, a[1]], [e[0], wallTop, e[1]], apex, L.roofColour, [-(e[1] - a[1]), 0.5, e[0] - a[0]])
    }
  }

  // --- what makes a place of worship itself
  const roofTop = L.roof === 'flat' ? wallTop : wallTop
  if (L.facade === 'temple') templeTower(o, cx, cz, rect, Math.max(0.9, Math.min(rIn * 1.5, 3.2)), roofTop, L)
  if (L.facade === 'mosque') {
    const r = Math.max(0.6, Math.min(rIn * 0.75, 3))
    o.lathe(cx, cz, wallTop, [[r * 0.9, 0], [r * 0.9, r * 0.35]], L.wall)
    o.lathe(cx, cz, wallTop + r * 0.35, dome(r, r * 1.15, true), L.roofColour)
    finial(o, cx, cz, wallTop + r * 0.35 + r * 1.15)
    const four = (L.minarets ?? 2) === 4
    const px = -rect.uz
    const pz = rect.ux
    const corners = [
      [1, 1],
      [-1, -1],
      [1, -1],
      [-1, 1],
    ].slice(0, four ? 4 : 2)
    const mr = Math.max(0.18, Math.min(0.35, rect.short * 0.08))
    for (const [sa, sb] of corners) {
      const x = rect.cx + rect.ux * sa * (rect.long / 2 - mr) + px * sb * (rect.short / 2 - mr)
      const z = rect.cz + rect.uz * sa * (rect.long / 2 - mr) + pz * sb * (rect.short / 2 - mr)
      minaret(o, x, z, bottom, wallTop + Math.max(2.5, L.wallH * 0.9), mr, L)
    }
  }
  if (L.facade === 'dargah') {
    const r = Math.max(0.45, Math.min(rIn * 0.85, 1.6))
    o.lathe(cx, cz, wallTop, [[r, 0], [r, r * 0.25]], L.wall)
    o.lathe(cx, cz, wallTop + r * 0.25, dome(r, r * 1.1, true), L.roofColour)
    finial(o, cx, cz, wallTop + r * 1.35)
  }
  if (L.facade === 'church') steeple(o, b, ring, rect, foot, bottom, wallTop, L)
}

const longest = (ring: XZ[]) => {
  let m = 0
  for (let i = 0; i < ring.length; i++) m = Math.max(m, Math.hypot(ring[(i + 1) % ring.length][0] - ring[i][0], ring[(i + 1) % ring.length][1] - ring[i][1]))
  return m
}
function ringArea(ring: XZ[]) {
  let a = 0
  for (let i = 0; i < ring.length; i++) a += ring[i][0] * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * ring[i][1]
  return Math.abs(a / 2)
}

function plinth(o: Out, ring: XZ[], y0: number, y1: number, colour: string) {
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]
    const e = ring[(i + 1) % ring.length]
    o.quad([a[0], y0, a[1]], [e[0], y0, e[1]], [e[0], y1, e[1]], [a[0], y1, a[1]], colour, [-(e[1] - a[1]), 0, e[0] - a[0]])
  }
  cap(o, ring, y1, colour)
}

function balconyAt(o: Out, a: XZ, ux: number, uz: number, n: V, along: number, w: number, y: number, slab: string) {
  const d = 0.7
  const p = (t: number, yy: number, out: number): V => [a[0] + ux * t + n[0] * out, yy, a[1] + uz * t + n[2] * out]
  const t0 = along - w / 2
  const t1 = along + w / 2
  o.quad(p(t0, y + 0.12, 0), p(t1, y + 0.12, 0), p(t1, y + 0.12, d), p(t0, y + 0.12, d), slab, [0, 1, 0])
  o.quad(p(t0, y, d), p(t1, y, d), p(t1, y + 0.12, d), p(t0, y + 0.12, d), slab, n)
  o.quad(p(t0, y, 0), p(t1, y, 0), p(t1, y, d), p(t0, y, d), slab, [0, -1, 0])
  // the railing: a low wall in front, open grille above it
  o.quad(p(t0, y + 0.12, d), p(t1, y + 0.12, d), p(t1, y + 0.55, d), p(t0, y + 0.55, d), slab, n)
  o.quad(p(t0, y + 0.55, d), p(t1, y + 0.55, d), p(t1, y + 1.0, d), p(t0, y + 1.0, d), C.GRILLE, n)
  for (const t of [t0, t1]) {
    const s: V = t === t0 ? [-ux, 0, -uz] : [ux, 0, uz]
    o.quad(p(t, y + 0.12, 0), p(t, y + 0.12, d), p(t, y + 1.0, d), p(t, y + 1.0, 0), C.GRILLE, s)
  }
}

/** On a flat roof in Bengaluru: the stair head room and a black water tank. */
function rooftop(o: Out, b: Drawn, ring: XZ[], cx: number, cz: number, rect: ReturnType<typeof minRect>, rIn: number, y: number) {
  const f = b.look.facade
  if (!['house', 'apartments', 'shops', 'plain', 'office', 'glass', 'institution'].includes(f) || rect.short < 2.6 || rIn < 1.2) return
  const rot = Math.atan2(rect.ux, rect.uz) - Math.PI / 2
  const along = Math.min(rect.long / 2 - 1, 1.2)
  const mx = cx + rect.ux * along
  const mz = cz + rect.uz * along
  if (!inRing(mx, mz, ring)) return
  if (f === 'glass' || f === 'office') {
    o.box(cx, cz, y, y + 2.2, Math.min(rect.long * 0.4, 4), Math.min(rect.short * 0.4, 3), rot, C.CONCRETE_AGED)
    return
  }
  o.box(mx, mz, y, y + 2.3, 1.3, 1.6, rot, b.look.wall)
  o.box(mx, mz, y + 2.3, y + 2.42, 1.5, 1.8, rot, b.look.trim)
  const tx = cx - rect.ux * Math.min(rect.long / 2 - 0.8, 0.9)
  const tz = cz - rect.uz * Math.min(rect.long / 2 - 0.8, 0.9)
  if (inRing(tx, tz, ring) && f !== 'institution') {
    o.box(tx, tz, y, y + 0.5, 0.9, 0.9, rot, C.CONCRETE_AGED)
    o.lathe(tx, tz, y + 0.5, [[0, 0], [0.36, 0], [0.38, 0.75], [0.2, 0.85], [0, 0.88]], C.TANK, 10)
  }
}

/** A gabled or hipped roof over the outline's rectangle, ridge along the long side. */
function pitched(o: Out, rect: ReturnType<typeof minRect>, y: number, L: Look) {
  const hip = L.roof === 'hipped'
  const rh = L.roofH || Math.min(4, rect.short * 0.45)
  const over = 0.25
  const hl = rect.long / 2 + over
  const hs = rect.short / 2 + over
  const px = -rect.uz
  const pz = rect.ux
  const at = (a: number, b: number, yy: number): V => [rect.cx + rect.ux * a + px * b, yy, rect.cz + rect.uz * a + pz * b]
  const ridge = hip ? Math.max(0, hl - hs) : hl
  const top = y + rh
  for (const s of [1, -1]) {
    o.quad(at(-hl, s * hs, y), at(hl, s * hs, y), at(ridge, 0, top), at(-ridge, 0, top), L.roofColour, [px * s, 1, pz * s])
    o.quad(at(-hl, s * hs, y - 0.12), at(hl, s * hs, y - 0.12), at(hl, s * hs, y), at(-hl, s * hs, y), L.trim, [px * s, 0, pz * s])
    if (hip) o.tri(at(s * hl, hs, y), at(s * hl, -hs, y), at(s * ridge, 0, top), L.roofColour, [rect.ux * s, 1, rect.uz * s])
    else o.tri(at(s * (hl - over), hs - over, y), at(s * (hl - over), -hs + over, y), at(s * (hl - over), 0, top - 0.05), L.wall, [rect.ux * s, 0, rect.uz * s])
  }
  // the underside of the eaves
  o.quad(at(-hl, -hs, y - 0.12), at(hl, -hs, y - 0.12), at(hl, hs, y - 0.12), at(-hl, hs, y - 0.12), L.trim, [0, -1, 0])
}

/** A dome's profile: a half sphere, or an onion that swells past its base and draws to a point. */
function dome(r: number, h: number, onion: boolean): [number, number][] {
  const out: [number, number][] = []
  const n = 7
  for (let i = 0; i <= n; i++) {
    const t = i / n
    if (onion) {
      const a = t * Math.PI
      const rr = r * (t < 0.55 ? 1 + 0.18 * Math.sin((t / 0.55) * Math.PI) : Math.max(0, Math.cos(((t - 0.55) / 0.45) * (Math.PI / 2)) * 1.0))
      out.push([Math.max(0, rr * (t < 0.55 ? 1 : 1)), h * (1 - Math.cos(a / 2 + 0.0)) * 1.0 + 0 * a])
    } else out.push([r * Math.cos((t * Math.PI) / 2), h * Math.sin((t * Math.PI) / 2)])
  }
  // keep heights rising
  for (let i = 1; i < out.length; i++) out[i][1] = Math.max(out[i][1], out[i - 1][1] + 1e-3)
  out[out.length - 1][0] = 0
  return out
}

function finial(o: Out, x: number, z: number, y: number) {
  o.lathe(x, z, y, [[0.06, 0], [0.06, 0.25], [0.14, 0.35], [0.05, 0.5], [0, 0.75]], GOLD, 8)
}

/**
 * A South Indian temple's tower over the shrine: tiers that step in as they rise, painted, with a
 * rounded crown and a gilded kalasha on top. Sized to the building, not to any one real temple.
 */
function templeTower(o: Out, cx: number, cz: number, rect: ReturnType<typeof minRect>, s: number, y: number, L: Look) {
  const rot = Math.atan2(rect.ux, rect.uz)
  const tiers = 4
  const th = s * 0.38
  let yy = y
  for (let k = 0; k < tiers; k++) {
    const w = s * (1 - k * 0.19)
    o.box(cx, cz, yy, yy + th, w, w, rot, k % 2 ? C.WALL_BUTTER : C.WALL_SALMON)
    o.box(cx, cz, yy + th - 0.06, yy + th + 0.06, w + 0.14, w + 0.14, rot, L.trim)
    yy += th + 0.06
  }
  const cr = s * 0.24
  o.lathe(cx, cz, yy, dome(cr, cr * 1.1, false), C.WALL_BUTTER, 10)
  o.lathe(cx, cz, yy + cr * 1.1 - 0.05, [[0.08, 0], [0.16, 0.12], [0.1, 0.3], [0.04, 0.45], [0, 0.6]], GOLD, 8)
}

function minaret(o: Out, x: number, z: number, y0: number, y1: number, r: number, L: Look) {
  o.lathe(x, z, y0, [[r * 1.1, 0], [r, 0.1], [r * 0.85, y1 - y0]], L.wall, 10)
  const b = y0 + (y1 - y0) * 0.72
  o.lathe(x, z, b, [[r * 0.85, 0], [r * 1.45, 0.12], [r * 1.45, 0.26], [r * 0.85, 0.3]], L.accent ?? L.trim, 10)
  o.lathe(x, z, y1, dome(r * 0.95, r * 1.6, true), L.roofColour, 10)
  finial(o, x, z, y1 + r * 1.6)
}

/** A church's bell tower and spire, at the end of the nave nearest the road. */
function steeple(o: Out, b: Drawn, ring: XZ[], rect: ReturnType<typeof minRect>, foot: number, bottom: number, wallTop: number, L: Look) {
  const s = Math.max(0.9, Math.min(rect.short * 0.5, 2.6))
  // which end is the front: the one whose middle is nearer the outline's own first point is arbitrary,
  // so use the end towards the south (most of Cubbon Park's churches face the road that way); a stated default
  const end = rect.uz > 0 ? 1 : -1
  const along = rect.long / 2 - s / 2
  const x = rect.cx + rect.ux * along * end
  const z = rect.cz + rect.uz * along * end
  const rot = Math.atan2(rect.ux, rect.uz)
  const top = wallTop + (L.roofH || rect.short * 0.45) + Math.max(1.2, s)
  o.box(x, z, bottom, top, s, s, rot, L.wall)
  o.box(x, z, top - 0.25, top, s + 0.2, s + 0.2, rot, L.trim)
  // louvred belfry openings
  for (const [dx, dz] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    const nx = rect.ux * dx - rect.uz * dz
    const nz = rect.uz * dx + rect.ux * dz
    const cxp = x + nx * (s / 2 + 0.02)
    const czp = z + nz * (s / 2 + 0.02)
    const tx = -nz
    const tz = nx
    const w = s * 0.22
    const y0 = top - 1.2
    o.quad([cxp - tx * w, y0, czp - tz * w], [cxp + tx * w, y0, czp + tz * w], [cxp + tx * w, top - 0.4, czp + tz * w], [cxp - tx * w, top - 0.4, czp - tz * w], C.GRILLE, [nx, 0, nz])
  }
  // the spire: four faces to a point
  const sh = s * 1.8
  const hs = s / 2
  const px = -rect.uz
  const pz = rect.ux
  const c = (a: number, bb: number): V => [x + rect.ux * a + px * bb, top, z + rect.uz * a + pz * bb]
  const apex: V = [x, top + sh, z]
  const cs = [c(-hs, -hs), c(hs, -hs), c(hs, hs), c(-hs, hs)]
  for (let i = 0; i < 4; i++) {
    const a = cs[i]
    const e = cs[(i + 1) % 4]
    o.tri(a, e, apex, L.roofColour, [(a[0] + e[0]) / 2 - x, 0.4, (a[2] + e[2]) / 2 - z])
  }
  // the cross
  o.box(x, z, top + sh, top + sh + 0.7, 0.08, 0.08, rot, C.WALL_WHITE)
  o.box(x, z, top + sh + 0.38, top + sh + 0.48, 0.4, 0.08, rot, C.WALL_WHITE)
  void b
  void foot
}

/** Every traced building, drawn into one geometry. */
export function buildingGeometry(list: Drawn[]) {
  const o = new Out()
  for (const b of list) drawBuilding(o, b)
  return o.geometry()
}

/** Where a gallery's name board goes: the middle of the wall nearest a road, facing out. */
export function frontOf(ring: XZ[], toward: (x: number, z: number) => { x: number; z: number }) {
  const r = outward(ring)
  const [cx, cz] = centroid(r)
  const road = toward(cx, cz)
  let best = { d: Infinity, x: cx, z: cz, rot: 0, len: 0 }
  for (let i = 0; i < r.length; i++) {
    const a = r[i]
    const e = r[(i + 1) % r.length]
    const len = Math.hypot(e[0] - a[0], e[1] - a[1])
    if (len < 1.5) continue
    const mx = (a[0] + e[0]) / 2
    const mz = (a[1] + e[1]) / 2
    const d = Math.hypot(mx - road.x, mz - road.z) - len * 0.2
    if (d < best.d) {
      const nx = -(e[1] - a[1]) / len
      const nz = (e[0] - a[0]) / len
      best = { d, x: mx, z: mz, rot: Math.atan2(nx, nz), len }
    }
  }
  return best
}
