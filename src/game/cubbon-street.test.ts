import { describe, expect, it } from 'vitest'
import { ORIGIN } from './districts/cubbon/geo'
import { streetFrom } from './districts/cubbon/street'
import { buildStreet } from './districts/cubbon/Street'
import { heightAt } from './districts/cubbon/terrain'
import type { OsmTrace, TracedLine } from './districts/cubbon/trace'

// A made-up patch of map, only for testing the rules; the game itself reads the real trace.
const ll = (x: number, z: number): [number, number] => [ORIGIN.lat - (z * 6) / 110_600, ORIGIN.lng + (x * 6) / 108_500]
const road: TracedLine = { id: 1, kind: 'secondary', pts: [[-60, 0], [60, 0]], width: 6 }
const path: TracedLine = { id: 2, kind: 'footway', pts: [[-30, -40], [-30, 40]], width: 1.5 }
const trace: OsmTrace = {
  generatedAt: 'test',
  attribution: '',
  bbox: [],
  elements: [
    { type: 'way', id: 10, tags: { barrier: 'wall' }, geometry: [ll(10, -20), ll(10, 20)] },
    { type: 'way', id: 11, tags: { barrier: 'fence', height: '2.2' }, geometry: [ll(-50, 2), ll(-10, 2)] },
    { type: 'way', id: 12, tags: { barrier: 'hedge' }, geometry: [ll(40, 10), ll(50, 10)] },
    { type: 'node', id: 20, tags: { barrier: 'gate', access: 'private' }, at: ll(10, -12) },
    { type: 'node', id: 21, tags: { amenity: 'bench' }, at: ll(0, 0.5) },
    { type: 'node', id: 22, tags: { highway: 'traffic_signals' }, at: ll(-20, 0) },
    { type: 'node', id: 23, tags: { highway: 'crossing', crossing: 'zebra' }, at: ll(30, 0.4) },
    { type: 'node', id: 24, tags: { highway: 'crossing', crossing: 'unmarked' }, at: ll(35, 0) },
    { type: 'node', id: 25, tags: { highway: 'bus_stop', shelter: 'yes' }, at: ll(20, 2) },
    { type: 'node', id: 26, tags: { highway: 'street_lamp' }, at: ll(-40, -6) },
    { type: 'node', id: 27, tags: { amenity: 'bench' }, at: ll(500, 500) },
  ],
}
const m = streetFrom(trace, [road], [path], 100)

describe('Cubbon Park walls and street furniture from the trace', () => {
  it('opens a wall where a road crosses it and where its gate is', () => {
    const wall = m.barriers.find((b) => b.id === 10)!
    expect(wall.runs.length).toBe(3)
    const all = wall.runs.flat()
    expect(all.every(([, z]) => Math.abs(z) > 3.5)).toBe(true)
    expect(all.every(([, z]) => Math.abs(z + 12) > 1.1)).toBe(true)
    const g = m.gates.find((x) => x.id === 20)!
    // the gate spans the wall (north-south), and stays shut: it's private and not on a road
    expect(Math.abs(Math.sin(g.yaw))).toBeLessThan(0.05)
    expect(g.closed).toBe(true)
  })
  it('nudges a fence off the widened road and keeps the mapped height', () => {
    const fence = m.barriers.find((b) => b.id === 11)!
    expect(fence.h).toBe(2.2)
    for (const [x, z] of fence.runs.flat()) if (Math.abs(x + 30) > 2) expect(z).toBeGreaterThanOrEqual(3.3)
    // and opens where the footpath crosses it
    expect(fence.runs.length).toBe(2)
  })
  it('puts furniture beside the road, facing it', () => {
    const bench = m.furniture.find((f) => f.id === 21)!
    expect(bench.z).toBeGreaterThanOrEqual(3.5)
    expect(Math.cos(bench.yaw)).toBeLessThan(-0.99) // facing north, to the road
    const bus = m.furniture.find((f) => f.id === 25)!
    expect(bus.shelter).toBe(true)
    expect(bus.z).toBeGreaterThanOrEqual(4.5)
    expect(m.furniture.some((f) => f.id === 27)).toBe(false) // outside the district
  })
  it('stands signal poles on both kerbs and paints only marked crossings', () => {
    const poles = m.signals.filter((s) => s.id === 22)
    expect(poles.length).toBe(2)
    expect(poles.every((p) => Math.abs(p.z) > 3)).toBe(true)
    expect(m.crossings.length).toBe(1)
    expect(m.crossings[0].z).toBeCloseTo(0, 5)
    expect(m.crossings[0].w).toBe(6)
  })
  it('counts what the map had', () => {
    expect(m.counts['barrier:wall']).toBe(1)
    expect(m.counts['crossing:unmarked']).toBe(1)
    expect(m.counts.bench).toBe(1)
  })
  it('builds the meshes on the ground', () => {
    const meshes = buildStreet(m)
    expect(meshes.length).toBeGreaterThan(5)
    let lowest = Infinity
    for (const { geo } of meshes) {
      const p = geo.getAttribute('position')
      for (let i = 0; i < p.count; i++) {
        expect(Number.isFinite(p.getY(i))).toBe(true)
        lowest = Math.min(lowest, p.getY(i) - heightAt(p.getX(i), p.getZ(i)))
      }
    }
    // nothing floats: the lowest corner of everything is at or under the ground
    expect(lowest).toBeLessThan(0.2)
  })
})
