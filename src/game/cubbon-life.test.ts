import { describe, expect, it } from 'vitest'
import raw from '@/data/cubbon-osm.json'
import { G, LIMIT, groundAt } from './districts/cubbon/map'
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
})
