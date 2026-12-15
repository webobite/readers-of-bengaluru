import { LINES } from '../map'
import { BUS_ROUTES, ROAD_NET, WALK_NET, type Net } from './net'

// Street life that moves: cars, autos and buses on the traced roads, walkers on the traced paths.
// These are background figures, not readers: no name, no profile, nothing to click. Traffic keeps
// left, holds its distance, and slows for anyone standing in front of it.

export type Kind = 'car' | 'auto' | 'bus' | 'walker'
export type Agent = {
  kind: Kind
  net: Net
  edge: number
  /** Metres along the edge. */
  s: number
  speed: number
  top: number
  /** Half the agent's length, for keeping distance. */
  half: number
  /** Extra sideways offset (lane jitter on one-way roads, which side of the path a walker keeps). */
  side: number
  next: number
  yaw: number
  /** A bus keeps to the roads of its one mapped route. */
  route: Set<number> | null
  /** Metres driven so far on the looped road it is on (a road that closes on itself), so it goes round once at most. */
  lap: number
  /** Seconds it has been standing still. After a while at a jammed junction it edges in anyway, as drivers do. */
  wait: number
  /** Where it is now, written by step(). */
  x: number
  z: number
}

/** A small seeded random, so the city starts the same way each time. */
export function rand(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const BUSY: Record<string, number> = { trunk: 4, primary: 4, secondary: 3, tertiary: 2.2, unclassified: 1, residential: 0.8, living_street: 0.5 }
const TOP: Record<Kind, [number, number]> = { car: [5.5, 7.5], auto: [4.5, 6], bus: [4, 5], walker: [1.0, 1.5] }
const HALF_LEN: Record<Kind, number> = { car: 1.9, auto: 1.3, bus: 5, walker: 0.25 }

const allowed = (a: Agent, e: number) => !a.route || a.route.has(a.net.edges[e].way)

/**
 * Roads that close on themselves (a one-way ring round a lawn in the park, a loop of service lane),
 * with their length. Going straight on along the same road is usually right, but on a ring it sends a
 * car round and round: on a ring a car leaves at an exit, and never goes round more than once.
 */
const RINGS = new Map<number, number>()
for (const l of LINES) {
  const [f, t] = [l.pts[0], l.pts[l.pts.length - 1]]
  if (l.pts.length > 3 && Math.hypot(f[0] - t[0], f[1] - t[1]) < 0.01) {
    let len = 0
    for (let i = 1; i < l.pts.length; i++) len += Math.hypot(l.pts[i][0] - l.pts[i - 1][0], l.pts[i][1] - l.pts[i - 1][1])
    RINGS.set(l.id, len)
  }
}

/**
 * How many nodes are in the connected piece of the network each node belongs to. A stub of road or
 * path that the map leaves joined to nothing would keep whoever starts on it pacing up and down, so
 * nobody starts on a piece smaller than MIN_PIECE.
 */
const MIN_PIECE = 30
const pieces = new WeakMap<Net, number[]>()
function pieceSizes(net: Net) {
  let out = pieces.get(net)
  if (out) return out
  const link: number[][] = net.nodes.map(() => [])
  for (const e of net.edges) {
    link[e.a].push(e.b)
    link[e.b].push(e.a)
  }
  const piece = new Array<number>(net.nodes.length).fill(-1)
  const size: number[] = []
  for (let s = 0; s < net.nodes.length; s++) {
    if (piece[s] >= 0) continue
    const stack = [s]
    piece[s] = size.length
    let n = 0
    while (stack.length) {
      const v = stack.pop()!
      n++
      for (const w of link[v]) if (piece[w] < 0) (piece[w] = size.length), stack.push(w)
    }
    size.push(n)
  }
  out = piece.map((p) => size[p])
  pieces.set(net, out)
  return out
}

/** Edges an agent may start on, weighted so the main roads carry most of the traffic. */
function starts(net: Net, kind: Kind, ways: Set<number> | null = null) {
  const list: { e: number; w: number }[] = []
  const piece = pieceSizes(net)
  net.edges.forEach((e, i) => {
    if (!net.nodes[e.a].inside || !net.nodes[e.b].inside) return
    if (piece[e.a] < MIN_PIECE) return
    if (ways && !ways.has(e.way)) return
    list.push({ e: i, w: e.len * (kind === 'walker' ? (e.kind === 'steps' ? 0.3 : 1) : (BUSY[e.kind] ?? 1)) })
  })
  const total = list.reduce((a, b) => a + b.w, 0)
  return { list, total }
}

/** Edges coming in from beyond the district's edge: where traffic that drove off re-enters. */
function entries(net: Net, ways: Set<number> | null = null) {
  const piece = pieceSizes(net)
  return net.edges.map((e, i) => ({ e, i })).filter(({ e }) => !net.nodes[e.a].inside && net.nodes[e.b].inside && piece[e.a] >= MIN_PIECE && (ways ? ways.has(e.way) : (BUSY[e.kind] ?? 0) >= 2)).map(({ i }) => i)
}

type Starts = ReturnType<typeof starts>
export type Life = { agents: Agent[]; r: () => number; pick: Map<Kind | Set<number>, Starts>; enter: Map<Kind | Set<number>, number[]> }

/** The mapped bus routes with the most road in the district, each as the set of its ways. */
function busRoutes(n: number, r: () => number) {
  const routes = BUS_ROUTES.map((b) => ({ ref: b.ref, ways: new Set(b.ways) }))
    .map((b) => ({ ...b, len: starts(ROAD_NET, 'bus', b.ways).total }))
    .filter((b) => b.len > 40)
    .sort((x, y) => y.len - x.len || (x.ref ?? '').localeCompare(y.ref ?? ''))
  const out: Set<number>[] = []
  for (let i = 0; i < n && routes.length; i++) out.push(routes[Math.floor(r() * Math.min(routes.length, 12))].ways)
  return out
}

export function createLife(counts: Record<Kind, number>, seed = 2024): Life {
  const r = rand(seed)
  const life: Life = { agents: [], r, pick: new Map(), enter: new Map() }
  for (const kind of Object.keys(counts) as Kind[]) {
    const net = kind === 'walker' ? WALK_NET : ROAD_NET
    life.pick.set(kind, starts(net, kind))
    life.enter.set(kind, entries(net))
    // buses only where the map has a bus route, each on one route
    const routes = kind === 'bus' ? busRoutes(counts.bus, r) : null
    for (const w of routes ?? []) {
      life.pick.set(w, starts(net, kind, w))
      life.enter.set(w, entries(net, w))
    }
    const n = routes ? routes.length : counts[kind]
    for (let i = 0; i < n; i++) {
      const [lo, hi] = TOP[kind]
      const route = routes ? routes[i] : null
      const a: Agent = { kind, net, edge: 0, s: 0, speed: 0, top: lo + r() * (hi - lo), half: HALF_LEN[kind], side: 0, next: -1, yaw: 0, route, lap: 0, wait: 0, x: 0, z: 0 }
      spawn(life, a, false)
      a.speed = a.top
      life.agents.push(a)
    }
  }
  return life
}

function spawn(life: Life, a: Agent, atEdge: boolean) {
  const { r } = life
  const enter = life.enter.get(a.route ?? a.kind)!
  // come in where the road is clear, so arrivals don't pile up on top of each other at the edge of the map
  let placed = false
  if (atEdge && enter.length)
    for (let k = 0; k < 6 && !placed; k++) {
      a.edge = enter[Math.floor(r() * enter.length)]
      a.s = 0
      placed = clear(life, a)
    }
  const { list, total } = life.pick.get(a.route ?? a.kind)!
  for (let k = 0; k < 12 && !placed; k++) {
    let t = r() * total
    let i = 0
    while (i < list.length - 1 && (t -= list[i].w) > 0) i++
    a.edge = list[i].e
    a.s = r() * a.net.edges[a.edge].len
    placed = clear(life, a)
  }
  a.lap = 0
  a.wait = 0
  const e = a.net.edges[a.edge]
  a.side = a.kind === 'walker' ? (r() - 0.5) * Math.max(0, e.width - 0.6) : e.lane === 0 ? (r() - 0.5) * e.width * 0.4 : 0
  a.yaw = Math.atan2(e.dx, e.dz)
  a.next = chooseNext(life, a)
  place(a)
}

/** Is there room for `a` where it stands, with no other vehicle on its edge within a car's length? */
function clear(life: Life, a: Agent) {
  if (a.kind === 'walker') return true
  for (const b of life.agents) if (b !== a && b.kind !== 'walker' && b.edge === a.edge && b.net === a.net && Math.abs(b.s - a.s) < a.half + b.half + 3) return false
  return true
}

/** Where to go at the end of this edge: straight on is likelier than a turn; a dead end turns round. */
function chooseNext(life: Life, a: Agent): number {
  const e = a.net.edges[a.edge]
  const end = a.net.nodes[e.b]
  if (!end.inside) return -1
  const opts = end.out.filter((o) => a.net.edges[o].b !== e.a && allowed(a, o))
  if (!opts.length) {
    const back = end.out.find((o) => allowed(a, o))
    return back ?? -1
  }
  const ring = RINGS.get(e.way)
  let pool = opts
  if (ring !== undefined) {
    // on a ring: take an exit about half the time, and always once it has been all the way round
    const exits = opts.filter((o) => a.net.edges[o].way !== e.way)
    if (exits.length && (a.lap + e.len >= ring * 0.9 || life.r() < 0.5)) pool = exits
  }
  let best = pool[0]
  let bestW = -1
  for (const o of pool) {
    const n = a.net.edges[o]
    const straight = n.dx * e.dx + n.dz * e.dz
    const w = (n.way === e.way && ring === undefined ? 3 : 1) * (0.6 + straight) * (0.3 + life.r())
    if (w > bestW) {
      bestW = w
      best = o
    }
  }
  return best
}

function place(a: Agent) {
  const e = a.net.edges[a.edge]
  const n = a.net.nodes[e.a]
  // keep left: left of the way you're facing is (dz, −dx)
  const off = e.lane + a.side
  a.x = n.x + e.dx * a.s + e.dz * off
  a.z = n.z + e.dz * a.s - e.dx * off
}

const damp = (a: number, b: number, k: number) => {
  let d = b - a
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return a + d * k
}

/** Seconds a vehicle waits at a jammed join before it edges in anyway. */
const JAM = 10

/** Would `a`, stepping onto its next edge at `s`, sit on top of a vehicle already there (or just beyond)? */
function blocked(life: Life, a: Agent, s: number) {
  let edge = a.next
  let from = 0
  for (let hops = 0; edge >= 0 && from < s + a.half + 5 && hops < 6; hops++) {
    for (const b of life.agents)
      if (b !== a && b.kind !== 'walker' && b.net === a.net && b.edge === edge && Math.abs(from + b.s - s) < a.half + b.half) return true
    const ne = a.net.edges[edge]
    from += ne.len
    const onward = a.net.nodes[ne.b].out.filter((o) => a.net.edges[o].b !== ne.a)
    edge = onward.length === 1 ? onward[0] : -1
  }
  return false
}

/** Moves everyone on by dt seconds. `people` are where readers and the player stand. */
export function step(life: Life, dt: number, people: Iterable<{ x: number; z: number }>) {
  dt = Math.min(dt, 0.1)
  const crowd = [...people]
  // cars stop for the street's own walkers too, where one steps onto the road (not over a tunnel)
  const walking: Agent[] = []
  for (const a of life.agents) if (a.kind === 'walker' && !a.net.edges[a.edge].under) walking.push(a)
  const onEdge = new Map<Net, Map<number, Agent[]>>()
  const heading = new Map<number, Agent[]>()
  for (const a of life.agents) {
    if (a.kind === 'walker') continue
    if (a.next >= 0) heading.set(a.next, [...(heading.get(a.next) ?? []), a])
    let m = onEdge.get(a.net)
    if (!m) onEdge.set(a.net, (m = new Map()))
    const list = m.get(a.edge)
    if (list) list.push(a)
    else m.set(a.edge, [a])
  }
  for (const a of life.agents) {
    const e = a.net.edges[a.edge]
    let want = a.top
    let room = Infinity
    if (a.kind !== 'walker') {
      // keep a gap to whoever is ahead on this edge or the next
      // At 1:6 a road is cut into edges often shorter than a car, so look along the road ahead (this edge,
      // the next, and on while the road has no turning) far enough to see a bus's tail
      let gap = Infinity
      const m = onEdge.get(a.net)!
      for (const b of m.get(a.edge) ?? []) if (b !== a && b.s > a.s) gap = Math.min(gap, b.s - a.s - a.half - b.half)
      let ahead = e.len - a.s
      let nxt = a.next
      for (let hops = 0; nxt >= 0 && ahead < a.half + 5 + 8 && hops < 40; hops++) {
        for (const b of m.get(nxt) ?? []) if (b !== a) gap = Math.min(gap, ahead + b.s - a.half - b.half)
        const ne = a.net.edges[nxt]
        ahead += ne.len
        const onward = a.net.nodes[ne.b].out.filter((o) => a.net.edges[o].b !== ne.a)
        nxt = onward.length === 1 ? onward[0] : -1
      }
      // where two roads join, take turns: whoever is nearer the join goes first, as if already ahead in one queue
      if (a.next >= 0 && a.wait < JAM)
        for (const b of heading.get(a.next) ?? []) {
          if (b === a || b.edge === a.edge || b.net !== a.net) continue
          const mine = e.len - a.s
          const theirs = a.net.edges[b.edge].len - b.s
          if (mine > a.half + 8 || theirs > mine || (theirs === mine && life.agents.indexOf(b) > life.agents.indexOf(a))) continue
          gap = Math.min(gap, mine - theirs - a.half - b.half)
        }
      // and stop for people in the way
      const fx = Math.sin(a.yaw)
      const fz = Math.cos(a.yaw)
      for (const p of crowd) {
        const dx = p.x - a.x
        const dz = p.z - a.z
        const ahead = dx * fx + dz * fz
        if (ahead > 0 && ahead < a.half + 5 && Math.abs(dx * fz - dz * fx) < 1.4) gap = Math.min(gap, ahead - a.half - 0.8)
      }
      // and for a walker crossing in front (one walking along beside the road is no reason to stop)
      if (!e.under)
        for (const w of walking) {
          const dx = w.x - a.x
          const dz = w.z - a.z
          const ahead = dx * fx + dz * fz
          if (ahead <= 0 || ahead >= a.half + 4 || Math.abs(dx * fz - dz * fx) >= 1.1) continue
          if (Math.abs(Math.sin(w.yaw) * fx + Math.cos(w.yaw) * fz) > 0.6) continue
          gap = Math.min(gap, ahead - a.half - 0.6)
        }
      want = a.top * Math.max(0, Math.min(1, (gap - 1) / 6))
      room = Math.max(0, gap - 0.3)
      // ease off for a sharp turn
      if (a.next >= 0 && e.len - a.s < 4) {
        const n = a.net.edges[a.next]
        want = Math.min(want, a.top * (0.45 + 0.55 * Math.max(0, n.dx * e.dx + n.dz * e.dz)))
      }
    }
    a.speed += (want - a.speed) * Math.min(1, dt * (want < a.speed ? 6 : 1.5))
    // never closer than a hand's breadth to whoever is ahead: easing off alone lets a queue creep into a pile
    const move = Math.min(a.speed * dt, room)
    if (move < a.speed * dt) a.speed = move / dt
    a.s += move
    while (a.s >= a.net.edges[a.edge].len) {
      const over = a.s - a.net.edges[a.edge].len
      if (a.next < 0) {
        spawn(life, a, true)
        break
      }
      // where two roads join, wait at the end of this one rather than drive into someone already on the next
      if (a.kind !== 'walker' && a.wait < JAM && blocked(life, a, over)) {
        a.s = a.net.edges[a.edge].len - 1e-3
        a.speed = 0
        break
      }
      const was = a.net.edges[a.edge]
      a.lap = a.net.edges[a.next].way === was.way ? a.lap + was.len : 0
      a.edge = a.next
      a.s = over
      a.next = chooseNext(life, a)
    }
    a.wait = a.speed < 0.05 ? a.wait + dt : 0
    place(a)
    const cur = a.net.edges[a.edge]
    a.yaw = damp(a.yaw, Math.atan2(cur.dx, cur.dz), Math.min(1, dt * (a.kind === 'walker' ? 8 : 5)))
  }
}
