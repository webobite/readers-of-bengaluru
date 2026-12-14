import { BUS_WAYS, ROAD_NET, WALK_NET, type Net } from './net'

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

const allowed = (a: Agent, e: number) => a.kind !== 'bus' || BUS_WAYS.has(a.net.edges[e].way)

/** Edges an agent may start on, weighted so the main roads carry most of the traffic. */
function starts(net: Net, kind: Kind) {
  const list: { e: number; w: number }[] = []
  net.edges.forEach((e, i) => {
    if (!net.nodes[e.a].inside || !net.nodes[e.b].inside) return
    if (kind === 'bus' && !BUS_WAYS.has(e.way)) return
    list.push({ e: i, w: e.len * (kind === 'walker' ? (e.kind === 'steps' ? 0.3 : 1) : (BUSY[e.kind] ?? 1)) })
  })
  const total = list.reduce((a, b) => a + b.w, 0)
  return { list, total }
}

/** Edges coming in from beyond the district's edge: where traffic that drove off re-enters. */
function entries(net: Net, kind: Kind) {
  return net.edges.map((e, i) => ({ e, i })).filter(({ e }) => !net.nodes[e.a].inside && net.nodes[e.b].inside && (kind !== 'bus' || BUS_WAYS.has(e.way)) && (BUSY[e.kind] ?? 0) >= 2).map(({ i }) => i)
}

export type Life = { agents: Agent[]; r: () => number; pick: Map<Kind, ReturnType<typeof starts>>; enter: Map<Kind, number[]> }

export function createLife(counts: Record<Kind, number>, seed = 2024): Life {
  const r = rand(seed)
  const life: Life = { agents: [], r, pick: new Map(), enter: new Map() }
  for (const kind of Object.keys(counts) as Kind[]) {
    const net = kind === 'walker' ? WALK_NET : ROAD_NET
    const pick = starts(net, kind)
    life.pick.set(kind, pick)
    life.enter.set(kind, entries(net, kind))
    if (!pick.list.length) continue // no bus routes on the map yet: no buses
    for (let i = 0; i < counts[kind]; i++) {
      const [lo, hi] = TOP[kind]
      const a: Agent = { kind, net, edge: 0, s: 0, speed: 0, top: lo + r() * (hi - lo), half: HALF_LEN[kind], side: 0, next: -1, yaw: 0, x: 0, z: 0 }
      spawn(life, a, false)
      a.speed = a.top
      life.agents.push(a)
    }
  }
  return life
}

function spawn(life: Life, a: Agent, atEdge: boolean) {
  const { r } = life
  const enter = life.enter.get(a.kind)!
  if (atEdge && enter.length) {
    a.edge = enter[Math.floor(r() * enter.length)]
    a.s = 0
  } else {
    const { list, total } = life.pick.get(a.kind)!
    let t = r() * total
    let i = 0
    while (i < list.length - 1 && (t -= list[i].w) > 0) i++
    a.edge = list[i].e
    a.s = r() * a.net.edges[a.edge].len
  }
  const e = a.net.edges[a.edge]
  a.side = a.kind === 'walker' ? (r() - 0.5) * Math.max(0, e.width - 0.6) : e.lane === 0 ? (r() - 0.5) * e.width * 0.4 : 0
  a.yaw = Math.atan2(e.dx, e.dz)
  a.next = chooseNext(life, a)
  place(a)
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
  let best = opts[0]
  let bestW = -1
  for (const o of opts) {
    const n = a.net.edges[o]
    const straight = n.dx * e.dx + n.dz * e.dz
    const w = (n.way === e.way ? 3 : 1) * (0.6 + straight) * (0.3 + life.r())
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

/** Moves everyone on by dt seconds. `people` are where readers and the player stand. */
export function step(life: Life, dt: number, people: Iterable<{ x: number; z: number }>) {
  dt = Math.min(dt, 0.1)
  const crowd = [...people]
  const onEdge = new Map<Net, Map<number, Agent[]>>()
  for (const a of life.agents) {
    if (a.kind === 'walker') continue
    let m = onEdge.get(a.net)
    if (!m) onEdge.set(a.net, (m = new Map()))
    const list = m.get(a.edge)
    if (list) list.push(a)
    else m.set(a.edge, [a])
  }
  for (const a of life.agents) {
    const e = a.net.edges[a.edge]
    let want = a.top
    if (a.kind !== 'walker') {
      // keep a gap to whoever is ahead on this edge or the next
      let gap = Infinity
      const m = onEdge.get(a.net)!
      for (const b of m.get(a.edge) ?? []) if (b !== a && b.s > a.s) gap = Math.min(gap, b.s - a.s - a.half - b.half)
      if (a.next >= 0) for (const b of m.get(a.next) ?? []) gap = Math.min(gap, e.len - a.s + b.s - a.half - b.half)
      // and stop for people in the way
      const fx = Math.sin(a.yaw)
      const fz = Math.cos(a.yaw)
      for (const p of crowd) {
        const dx = p.x - a.x
        const dz = p.z - a.z
        const ahead = dx * fx + dz * fz
        if (ahead > 0 && ahead < a.half + 5 && Math.abs(dx * fz - dz * fx) < 1.4) gap = Math.min(gap, ahead - a.half - 0.8)
      }
      want = a.top * Math.max(0, Math.min(1, (gap - 1) / 6))
      // ease off for a sharp turn
      if (a.next >= 0 && e.len - a.s < 4) {
        const n = a.net.edges[a.next]
        want = Math.min(want, a.top * (0.45 + 0.55 * Math.max(0, n.dx * e.dx + n.dz * e.dz)))
      }
    }
    a.speed += (want - a.speed) * Math.min(1, dt * (want < a.speed ? 6 : 1.5))
    a.s += a.speed * dt
    while (a.s >= a.net.edges[a.edge].len) {
      const over = a.s - a.net.edges[a.edge].len
      if (a.next < 0) {
        spawn(life, a, true)
        break
      }
      a.edge = a.next
      a.s = over
      a.next = chooseNext(life, a)
    }
    place(a)
    const cur = a.net.edges[a.edge]
    a.yaw = damp(a.yaw, Math.atan2(cur.dx, cur.dz), Math.min(1, dt * (a.kind === 'walker' ? 8 : 5)))
  }
}
