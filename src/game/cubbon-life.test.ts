import { describe, expect, it } from 'vitest'
import raw from '@/data/cubbon-osm.json'
import { G, LIMIT, LINES, groundAt } from './districts/cubbon/map'
import { STREET } from './districts/cubbon/streetMap'
import { resolveVehicles } from './people/bodies'
import { BUS_ROUTES, CAR_KINDS, MISSING, PLACE_BOARDS, ROAD_NET, ROAD_SIGNS, WALK_NET, namesOf, tagsOf } from './districts/cubbon/life/net'
import { createLife, step } from './districts/cubbon/life/sim'

// Signs and traffic can't be seen in a test, so these check what would break them quietly:
// a sign saying something the map doesn't, a board standing in the road, cars wandering off it.

const tagsById = new Map<number, Record<string, string>>()
for (const el of (raw as { elements: { id: number; tags: Record<string, string> }[] }).elements) tagsById.set(el.id, el.tags)

describe('Cubbon Park signs', () => {
  it('names every sign only as the map does, in English and Kannada', () => {
    expect(ROAD_SIGNS.length).toBeGreaterThan(30)
    expect(PLACE_BOARDS.length).toBeGreaterThan(50)
    for (const s of ROAD_SIGNS) {
      expect(s.text.en || s.text.kn).toBeTruthy()
      expect(namesOf(tagsOf(s.way))).toEqual(s.text)
    }
    for (const b of PLACE_BOARDS) expect(namesOf(tagsById.get(b.id)!)).toEqual(b.text)
    const both = [...ROAD_SIGNS, ...PLACE_BOARDS].filter((s) => s.text.en && s.text.kn).length
    expect(both).toBeGreaterThan(60)
  })

  it('stands road signs off the road, inside the district', () => {
    for (const s of ROAD_SIGNS) {
      expect(Math.abs(s.x) < LIMIT && Math.abs(s.z) < LIMIT).toBe(true)
      expect(groundAt(s.x, s.z)).not.toBe(G.Road)
    }
  })

  it('keeps a note of what the map leaves out instead of making names up', () => {
    expect(MISSING.unnamedRoads).toBeGreaterThan(0)
    expect(Array.isArray(MISSING.noKannada)).toBe(true)
  })
})

describe('Cubbon Park traffic', () => {
  it('drives only on roads cars use, and walks only on paths', () => {
    for (const e of ROAD_NET.edges) expect(CAR_KINDS.has(e.kind)).toBe(true)
    expect(ROAD_NET.edges.length).toBeGreaterThan(500)
    expect(WALK_NET.edges.length).toBeGreaterThan(500)
  })

  it('keeps cars, autos and walkers on the roads and paths for a minute of play', () => {
    const life = createLife({ car: 40, auto: 25, bus: 4, walker: 60 }, 7)
    let onWay = 0
    let samples = 0
    for (let i = 0; i < 600; i++) {
      step(life, 0.1, [])
      for (const a of life.agents) {
        expect(Number.isFinite(a.x) && Number.isFinite(a.z)).toBe(true)
        expect(Math.abs(a.x) < LIMIT + 30 && Math.abs(a.z) < LIMIT + 30).toBe(true)
        const g = groundAt(a.x, a.z)
        samples++
        // pavements are mapped as paths alongside (and painted over the edge of) the roads
        if (g === G.Path || g === G.Road) onWay++
      }
    }
    expect(onWay / samples).toBeGreaterThan(0.95)
  })

  it('runs buses only on their own mapped route, and one-way streets one way', () => {
    expect(BUS_ROUTES.length).toBeGreaterThan(0)
    const life = createLife({ car: 30, auto: 0, bus: 6, walker: 0 }, 11)
    const buses = life.agents.filter((a) => a.kind === 'bus')
    expect(buses.length).toBe(6)
    const oneway = new Set((raw as { elements: { id: number; type: string; tags: Record<string, string> }[] }).elements.filter((e) => e.type === 'way' && e.tags.oneway === 'yes').map((e) => e.id))
    // a one-way street has no edge running back the other way
    const back = new Set(ROAD_NET.edges.map((e) => `${e.way}:${e.a}:${e.b}`))
    const oneWayEdges = ROAD_NET.edges.filter((e) => oneway.has(e.way))
    expect(oneWayEdges.length).toBeGreaterThan(50)
    for (const e of oneWayEdges) expect(back.has(`${e.way}:${e.b}:${e.a}`)).toBe(false)
    for (let i = 0; i < 600; i++) {
      step(life, 0.1, [])
      for (const b of buses) expect(b.route!.has(b.net.edges[b.edge].way)).toBe(true)
    }
  })

  it('stops for someone standing in the road', () => {
    const life = createLife({ car: 1, auto: 0, bus: 0, walker: 0 }, 3)
    const car = life.agents[0]
    step(life, 0.1, [])
    const ahead = { x: car.x + Math.sin(car.yaw) * 2.6, z: car.z + Math.cos(car.yaw) * 2.6 }
    for (let i = 0; i < 30; i++) step(life, 0.1, [ahead])
    expect(car.speed).toBeLessThan(0.5)
  })

  it('does not keep a car going round and round a small loop', () => {
    // a looped road (first point = last), and how far each car has driven on it without leaving
    const loops = new Map(LINES.filter((l) => l.pts.length > 3 && Math.hypot(l.pts[0][0] - l.pts[l.pts.length - 1][0], l.pts[0][1] - l.pts[l.pts.length - 1][1]) < 0.01).map((l) => {
      let len = 0
      for (let i = 1; i < l.pts.length; i++) len += Math.hypot(l.pts[i][0] - l.pts[i - 1][0], l.pts[i][1] - l.pts[i - 1][1])
      return [l.id, len] as const
    }))
    const life = createLife({ car: 46, auto: 28, bus: 6, walker: 0 }, 2024)
    const run = new Map<object, number>()
    for (let t = 0; t < 300; t += 0.1) {
      step(life, 0.1, [])
      for (const a of life.agents) {
        const way = a.net.edges[a.edge].way
        const loop = loops.get(way)
        const now = loop ? (run.get(a) ?? 0) + a.speed * 0.1 : 0
        run.set(a, now)
        if (loop) expect(now).toBeLessThan(loop * 2 + 5)
      }
    }
  })

  it('keeps a queue of cars from piling into each other', () => {
    const life = createLife({ car: 46, auto: 28, bus: 6, walker: 0 }, 99)
    let worst = 0
    for (let t = 0; t < 120; t += 0.1) {
      step(life, 0.1, [])
      if (t < 30) continue
      const byEdge = new Map<number, typeof life.agents>()
      for (const a of life.agents) byEdge.set(a.edge, [...(byEdge.get(a.edge) ?? []), a])
      for (const list of byEdge.values())
        for (const a of list) for (const b of list) if (a !== b && b.s >= a.s) worst = Math.max(worst, a.half + b.half - (b.s - a.s))
    }
    expect(worst).toBeLessThan(0.5)
  })

  it('walks people through walls and fences only at an open gate', () => {
    const walls: [number, number, number, number][] = []
    for (const b of STREET.barriers) if (b.kind !== 'kerb') for (const r of b.runs) for (let i = 1; i < r.length; i++) walls.push([r[i - 1][0], r[i - 1][1], r[i][0], r[i][1]])
    const open = STREET.gates.filter((g) => !g.closed)
    for (const e of WALK_NET.edges) {
      const A = WALK_NET.nodes[e.a]
      const B = WALK_NET.nodes[e.b]
      for (const s of walls) {
        const d = (B.x - A.x) * (s[3] - s[1]) - (B.z - A.z) * (s[2] - s[0])
        if (Math.abs(d) < 1e-9) continue
        const t = ((s[0] - A.x) * (s[3] - s[1]) - (s[1] - A.z) * (s[2] - s[0])) / d
        const u = ((s[0] - A.x) * (B.z - A.z) - (s[1] - A.z) * (B.x - A.x)) / d
        if (t <= 0 || t >= 1 || u <= 0 || u >= 1) continue
        const x = A.x + (B.x - A.x) * t
        const z = A.z + (B.z - A.z) * t
        expect(open.some((g) => Math.hypot(g.x - x, g.z - z) < g.w / 2 + 1)).toBe(true)
      }
    }
  })
})

describe('You and the traffic', () => {
  it('stops you walking through a car', () => {
    // a car facing +z at the origin, 3.8 m long and 1.6 m wide; you step into its side
    const car = { x: 0, z: 0, yaw: 0, half: 1.9, side: 0.81 }
    const you = { x: 0.5, y: 0, z: 0.3 }
    resolveVehicles(you, 0.38, [car])
    expect(Math.abs(you.x)).toBeGreaterThanOrEqual(0.81 + 0.38 - 1e-6)
    const behind = { x: 0, y: 0, z: -2 }
    resolveVehicles(behind, 0.38, [car])
    expect(behind.z).toBeLessThanOrEqual(-1.9 - 0.38 + 1e-6)
  })
})
