import { active } from '../districts/active'

// Routes along a district's mapped walkways (Cubbon Park's footpaths and pavements, from
// OpenStreetMap), so people out for a walk keep to the paths instead of cutting across lawns,
// roads and flower beds. A district without walkways leaves people to the open-ground route finder.

export type Walkways = {
  nodes: { x: number; z: number; out: number[] }[]
  edges: { a: number; b: number; len: number }[]
}

type Index = { w: Walkways; cells: Map<number, number[]>; joined: Uint8Array; comp: Int32Array; members: number[][] }
const CELL = 6
const key = (i: number, j: number) => (i + 2048) * 4096 + (j + 2048)
let index: Index | null = null

function indexOf(w: Walkways): Index {
  if (index?.w === w) return index
  const cells = new Map<number, number[]>()
  // only nodes that join the network (a path's own ends count) are useful to route through
  const joined = new Uint8Array(w.nodes.length)
  w.nodes.forEach((n, i) => {
    if (!n.out.length) return
    joined[i] = 1
    const k = key(Math.floor(n.x / CELL), Math.floor(n.z / CELL))
    const c = cells.get(k)
    if (c) c.push(i)
    else cells.set(k, [i])
  })
  // mapped paths don't all join up (a footway that stops short of the next one, a garden's own paths),
  // so each point knows which connected piece it is on: walks start and end on the same piece
  const comp = new Int32Array(w.nodes.length).fill(-1)
  const links: number[][] = w.nodes.map(() => [])
  for (const e of w.edges) {
    links[e.a].push(e.b)
    links[e.b].push(e.a)
  }
  const members: number[][] = []
  for (let i = 0; i < w.nodes.length; i++) {
    if (!joined[i] || comp[i] >= 0) continue
    const c = members.length
    const list: number[] = []
    const stack = [i]
    comp[i] = c
    while (stack.length) {
      const n = stack.pop()!
      list.push(n)
      for (const m of links[n]) if (comp[m] < 0) (comp[m] = c), stack.push(m)
    }
    members.push(list)
  }
  return (index = { w, cells, joined, comp, members })
}

/** How many walkway points share node `n`'s connected piece. */
export const pieceSize = (w: Walkways, n: number) => (n < 0 ? 0 : (indexOf(w).members[indexOf(w).comp[n]]?.length ?? 0))

/** The walkway point nearest (x, z), within `reach` metres, on a piece of at least `minPiece` points. */
export function nearestNode(w: Walkways, x: number, z: number, reach = 18, minPiece = 1): number {
  const ix = indexOf(w)
  let best = -1
  let bestD = reach
  const r = Math.ceil(reach / CELL)
  const ci = Math.floor(x / CELL)
  const cj = Math.floor(z / CELL)
  for (let i = ci - r; i <= ci + r; i++)
    for (let j = cj - r; j <= cj + r; j++)
      for (const n of ix.cells.get(key(i, j)) ?? []) {
        const d = Math.hypot(w.nodes[n].x - x, w.nodes[n].z - z)
        if (d < bestD && ix.members[ix.comp[n]].length >= minPiece) {
          bestD = d
          best = n
        }
      }
  return best
}

/** A random walkway point inside the box, or -1; with `from`, only one that a walk from `from` can reach. */
export function randomNode(w: Walkways, a: { minX: number; maxX: number; minZ: number; maxZ: number }, rnd = Math.random, from = -1): number {
  const ix = indexOf(w)
  const pool = from >= 0 ? ix.members[ix.comp[from]] : null
  for (let tries = 0; tries < 40; tries++) {
    const n = pool ? pool[Math.floor(rnd() * pool.length)] : Math.floor(rnd() * w.nodes.length)
    const p = w.nodes[n]
    if (p.out.length && p.x > a.minX && p.x < a.maxX && p.z > a.minZ && p.z < a.maxZ) return n
  }
  return -1
}

/** Shortest walk along the walkways from node `from` to node `to`, as points; null if they don't connect. */
export function walkRoute(w: Walkways, from: number, to: number, maxNodes = 6000): [number, number][] | null {
  if (from < 0 || to < 0) return null
  if (from === to) return [[w.nodes[from].x, w.nodes[from].z]]
  const g = new Map<number, number>([[from, 0]])
  const came = new Map<number, number>()
  const goal = w.nodes[to]
  const h = (n: number) => Math.hypot(w.nodes[n].x - goal.x, w.nodes[n].z - goal.z)
  const open: [number, number][] = [[h(from), from]]
  const done = new Set<number>()
  while (open.length && done.size < maxNodes) {
    // a small binary heap on f
    const [, cur] = open[0]
    const last = open.pop()!
    if (open.length) {
      open[0] = last
      let c = 0
      for (;;) {
        const l = c * 2 + 1
        const r = l + 1
        let m = c
        if (l < open.length && open[l][0] < open[m][0]) m = l
        if (r < open.length && open[r][0] < open[m][0]) m = r
        if (m === c) break
        ;[open[m], open[c]] = [open[c], open[m]]
        c = m
      }
    }
    if (cur === to) break
    if (done.has(cur)) continue
    done.add(cur)
    for (const e of w.nodes[cur].out) {
      const edge = w.edges[e]
      const n = edge.b
      const cost = g.get(cur)! + edge.len
      if (cost < (g.get(n) ?? Infinity)) {
        g.set(n, cost)
        came.set(n, cur)
        open.push([cost + h(n), n])
        let c = open.length - 1
        while (c > 0) {
          const p = (c - 1) >> 1
          if (open[p][0] <= open[c][0]) break
          ;[open[p], open[c]] = [open[c], open[p]]
          c = p
        }
      }
    }
  }
  if (!came.has(to)) return null
  const out: [number, number][] = []
  for (let c: number | undefined = to; c !== undefined; c = came.get(c)) out.push([w.nodes[c].x, w.nodes[c].z])
  return out.reverse()
}

/** The loaded district's walkways, if it has any. */
export const activeWalkways = (): Walkways | undefined => active.def.walkways
