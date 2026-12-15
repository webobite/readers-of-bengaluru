import { active, activeBounds } from './districts/active'
import { BASE } from './layout'

// Walkability grid + A* over the district, for "take me to them".
// Each district has its own size (shared/net/config.ts), so each gets its own grid.

const INFLATE = 0.45

type Grid = {
  half: number
  cell: number
  n: number
  blocked: Uint8Array
  // scratch for the search, reused so a long walk doesn't churn memory
  gScore: Float32Array
  came: Int32Array
  closed: Uint8Array
}

const grids = new Map<string, Grid>()

function build(): Grid {
  const half = activeBounds()
  // the big real-map park uses 1 m cells; the street districts keep 0.75 m
  const cell = half > 60 ? 1 : 0.75
  const n = Math.ceil((half * 2) / cell)
  const blocked = new Uint8Array(n * n)
  for (const b of active.def.colliders) {
    // on a sloping district (Cubbon Park) colliders stand on the ground under them, which can be
    // metres above or below flat: measure head and knee height from that ground, or a building up
    // the slope would look too high to bump into and people would be routed through it
    const rise = active.def.ground((b.min[0] + b.max[0]) / 2, (b.min[2] + b.max[2]) / 2) - BASE
    const lift = Math.abs(rise) > 0.2 ? rise : 0
    if (b.min[1] - lift > 1.6 || b.max[1] - lift < 0.3) continue
    // a cell is blocked when its middle is within INFLATE of the thing (a walker's body fits past it);
    // blocking every cell the inflated box touches sealed off the 2 m gaps between lamp posts
    const first = (v: number) => Math.ceil((v + half) / cell - 0.5)
    const last = (v: number) => Math.floor((v + half) / cell - 0.5)
    const i0 = Math.max(0, first(b.min[0] - INFLATE))
    const i1 = Math.min(n - 1, last(b.max[0] + INFLATE))
    const j0 = Math.max(0, first(b.min[2] - INFLATE))
    const j1 = Math.min(n - 1, last(b.max[2] + INFLATE))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) blocked[j * n + i] = 1
  }
  return { half, cell, n, blocked, gScore: new Float32Array(n * n), came: new Int32Array(n * n), closed: new Uint8Array(n * n) }
}

function gridFor(): Grid {
  let g = grids.get(active.def.id)
  if (!g) grids.set(active.def.id, (g = build()))
  return g
}

/** Grid A* (8-way, no corner cutting) + line-of-sight smoothing. Returns world XZ waypoints. */
export function findPath(fx: number, fz: number, tx: number, tz: number): [number, number][] | null {
  const G = gridFor()
  const { n: N, half: HALF, cell: CELL, blocked: g } = G
  const cell = (v: number) => Math.floor((v + HALF) / CELL)
  const center = (i: number) => -HALF + (i + 0.5) * CELL
  const inside = (i: number, j: number) => i >= 0 && j >= 0 && i < N && j < N
  const free = (i: number, j: number) => inside(i, j) && g[j * N + i] === 0
  const nearestFree = (i: number, j: number): [number, number] | null => {
    if (free(i, j)) return [i, j]
    for (let r = 1; r < 8; r++)
      for (let dj = -r; dj <= r; dj++)
        for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue
          if (free(i + di, j + dj)) return [i + di, j + dj]
        }
    return null
  }
  const lineOfSight = (ax: number, az: number, bx: number, bz: number) => {
    const d = Math.hypot(bx - ax, bz - az)
    const steps = Math.ceil(d / (CELL * 0.4))
    for (let k = 1; k < steps; k++) {
      const t = k / steps
      if (!free(cell(ax + (bx - ax) * t), cell(az + (bz - az) * t))) return false
    }
    return true
  }
  const s = nearestFree(cell(fx), cell(fz))
  const e = nearestFree(cell(tx), cell(tz))
  if (!s || !e) return null
  const start = s[1] * N + s[0]
  const goal = e[1] * N + e[0]

  const gScore = G.gScore.fill(Infinity)
  const came = G.came.fill(-1)
  const closed = G.closed.fill(0)
  const heap: [number, number][] = [] // [f, idx]
  const push = (f: number, idx: number) => {
    heap.push([f, idx])
    let c = heap.length - 1
    while (c > 0) {
      const p = (c - 1) >> 1
      if (heap[p][0] <= heap[c][0]) break
      ;[heap[p], heap[c]] = [heap[c], heap[p]]
      c = p
    }
  }
  const pop = () => {
    const top = heap[0]
    const last = heap.pop()!
    if (heap.length) {
      heap[0] = last
      let c = 0
      for (;;) {
        const l = c * 2 + 1
        const r = l + 1
        let m = c
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r
        if (m === c) break
        ;[heap[m], heap[c]] = [heap[c], heap[m]]
        c = m
      }
    }
    return top
  }
  const h = (idx: number) => {
    const dx = Math.abs((idx % N) - e[0])
    const dz = Math.abs(Math.floor(idx / N) - e[1])
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz)
  }

  gScore[start] = 0
  push(h(start), start)
  while (heap.length) {
    const [, cur] = pop()
    if (cur === goal) break
    if (closed[cur]) continue
    closed[cur] = 1
    const ci = cur % N
    const cj = Math.floor(cur / N)
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue
        const ni = ci + di
        const nj = cj + dj
        if (!free(ni, nj)) continue
        if (di && dj && (!free(ci + di, cj) || !free(ci, cj + dj))) continue
        const n = nj * N + ni
        const cost = gScore[cur] + (di && dj ? Math.SQRT2 : 1)
        if (cost < gScore[n]) {
          gScore[n] = cost
          came[n] = cur
          push(cost + h(n), n)
        }
      }
  }
  if (came[goal] === -1 && goal !== start) return null

  const raw: [number, number][] = []
  for (let c = goal; c !== -1; c = came[c]) raw.push([center(c % N), center(Math.floor(c / N))])
  raw.reverse()
  raw[0] = [fx, fz]

  // string-pull: keep only the corners we actually need
  const out: [number, number][] = [raw[0]]
  let a = 0
  while (a < raw.length - 1) {
    let b = raw.length - 1
    while (b > a + 1 && !lineOfSight(raw[a][0], raw[a][1], raw[b][0], raw[b][1])) b--
    out.push(raw[b])
    a = b
  }
  return out
}
