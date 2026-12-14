import { describe, expect, it } from 'vitest'
import raw from '@/data/cubbon-osm.json'
import { convert, type OsmTrace } from './districts/cubbon/trace'
import { CITED, toGame } from './districts/cubbon/geo'

// The OpenStreetMap trace is run in GitHub Actions, so these check the conversion on a small
// hand-made sample: the right things become buildings, paths and points, at the right place.

const vs = CITED.vidhanaSoudha
const square = (lat: number, lng: number, d = 0.0002): [number, number][] => [
  [lat - d, lng - d],
  [lat - d, lng + d],
  [lat + d, lng + d],
  [lat + d, lng - d],
  [lat - d, lng - d],
]

const sample: OsmTrace = {
  generatedAt: '2026-12-14T00:00:00Z',
  attribution: '© OpenStreetMap contributors',
  bbox: [12.968, 77.586, 12.984, 77.601],
  elements: [
    { type: 'way', id: 1, tags: { building: 'government', name: 'Vidhana Soudha', 'building:levels': '4' }, geometry: square(vs.lat, vs.lng) },
    { type: 'way', id: 2, tags: { highway: 'footway' }, geometry: [[12.975, 77.594], [12.976, 77.595]] },
    { type: 'way', id: 3, tags: { highway: 'bus_stop' }, geometry: [[12.975, 77.594], [12.976, 77.595]] },
    { type: 'way', id: 4, tags: { leisure: 'park', name: 'Cubbon Park' }, geometry: square(12.975, 77.594, 0.003) },
    { type: 'node', id: 5, tags: { historic: 'memorial', name: 'Queen Victoria statue' }, at: [12.9745, 77.597] },
    { type: 'node', id: 6, tags: { tourism: 'information' }, at: [12.9745, 77.597] },
    { type: 'node', id: 7, tags: { railway: 'subway_entrance', ref: 'A' }, at: [12.9799, 77.5925] },
    { type: 'node', id: 8, tags: { amenity: 'fountain' }, at: [12.975, 77.594] },
    { type: 'node', id: 9, tags: { natural: 'tree', species: 'Roystonea regia' }, at: [12.975, 77.594] },
  ],
}

describe('Cubbon Park map trace', () => {
  it('turns OpenStreetMap shapes into buildings, paths, areas and named points', () => {
    const m = convert(sample)
    expect(m.buildings.map((b) => b.name)).toEqual(['Vidhana Soudha'])
    expect(m.buildings[0].ring).toHaveLength(4)
    expect(m.buildings[0].levels).toBe(4)
    expect(m.lines.map((l) => [l.kind, l.width])).toEqual([['footway', 1.5]])
    expect(m.areas.map((a) => a.kind)).toEqual(['leisure:park'])
    expect(m.points.map((p) => p.name ?? p.kind)).toEqual(['Queen Victoria statue', 'Exit A', 'fountain'])
    expect(m.points[1].ref).toBe('A')
    expect(m.trees).toEqual([{ id: 9, ...toGame(12.975, 77.594), species: 'Roystonea regia' }].map((t) => ({ ...t, x: Math.round(t.x * 10) / 10, z: Math.round(t.z * 10) / 10 })))
  })

  it('puts a traced building where the projection says', () => {
    const b = convert(sample).buildings[0]
    const cx = b.ring.reduce((s, [x]) => s + x, 0) / b.ring.length
    const cz = b.ring.reduce((s, [, z]) => s + z, 0) / b.ring.length
    const at = toGame(vs.lat, vs.lng)
    expect(Math.abs(cx - at.x)).toBeLessThan(0.2)
    expect(Math.abs(cz - at.z)).toBeLessThan(0.2)
  })

  it('ships a file the converter can read, traced or not', () => {
    const m = convert(raw as unknown as OsmTrace)
    expect(Array.isArray(m.buildings)).toBe(true)
  })
})
