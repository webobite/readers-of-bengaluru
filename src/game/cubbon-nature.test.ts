import { describe, expect, it } from 'vitest'
import './districts/cubbon'
import { G, LIMIT, groundAt, inRing, inWood, segDist } from './districts/cubbon/map'
import {
  BAL_BHAVAN,
  BOATS,
  FOREST,
  LOTUS_POND,
  LOTUS_PADS,
  NATURE_NOTES,
  POTS,
  NURSERIES,
  ROSES,
  ROSE_GARDEN,
  TRAIN_TRACK,
  alongTrack,
} from './districts/cubbon/nature'
import { BUILDINGS } from './districts/cubbon/layout'
import { treeGeometry } from './districts/cubbon/Green'
import { getDistrict } from './districts/active'

// The park's green. Nothing here can be seen in a test, so these check what would quietly go wrong:
// trees on roads or in buildings, gardens outside their outlines, a toy train off its grounds.

describe('Cubbon Park green', () => {
  it('fills the park with a canopy, closest in the mapped woods', () => {
    expect(FOREST.length).toBeGreaterThan(500)
    const woods = FOREST.filter((t) => inWood(t.x, t.z)).length
    expect(woods).toBeGreaterThan(150)
    // every mapped tree that isn't a palm or a pine is in the forest
    expect(FOREST.filter((t) => t.source === 'map').length).toBeGreaterThan(70)
  })

  it('never stands a tree on a road, path or water, inside a building, or off the map', () => {
    const bad = FOREST.filter((t) => {
      if (Math.abs(t.x) > LIMIT || Math.abs(t.z) > LIMIT) return true
      if (t.source !== 'filled') return false // mapped trees stand where the map puts them
      const g = groundAt(t.x, t.z)
      return g === G.Road || g === G.Path || g === G.Water || BUILDINGS.some((b) => inRing(t.x, t.z, b.ring))
    })
    expect(bad).toEqual([])
  })

  it('keeps filled trees apart', () => {
    const filled = FOREST.filter((t) => t.source === 'filled')
    let closest = Infinity
    for (let i = 0; i < filled.length; i++)
      for (let j = i + 1; j < filled.length; j++) closest = Math.min(closest, Math.hypot(filled[i].x - filled[j].x, filled[i].z - filled[j].z))
    expect(closest).toBeGreaterThan(2)
  })

  it('draws the mapped bamboo as bamboo', () => {
    expect(FOREST.filter((t) => t.kind === 'bamboo' && t.source === 'map').length).toBeGreaterThanOrEqual(4)
  })

  it('adds every tree trunk to the colliders', () => {
    const cubbon = getDistrict('cubbon')
    const hit = (x: number, z: number) => cubbon.colliders.some((b) => x > b.min[0] && x < b.max[0] && z > b.min[2] && z < b.max[2])
    expect(FOREST.filter((t) => !hit(t.x, t.z)).length).toBe(0)
  })

  it('puts the roses in the Rose Garden and the pots in the nurseries', () => {
    expect(ROSE_GARDEN).toBeTruthy()
    expect(ROSES.length).toBeGreaterThan(50)
    expect(ROSES.every((r) => inRing(r.x, r.z, ROSE_GARDEN!.ring))).toBe(true)
    expect(POTS.length).toBeGreaterThan(50)
    expect(POTS.every(([x, z]) => NURSERIES.some((n) => inRing(x, z, n.ring)))).toBe(true)
  })

  it('runs the toy train on a closed loop inside Bal Bhavan', () => {
    expect(BAL_BHAVAN).toBeTruthy()
    const p = TRAIN_TRACK.pts
    expect(p.length).toBeGreaterThan(20)
    expect(p[0]).toEqual(p[p.length - 1])
    expect(p.every(([x, z]) => inRing(x, z, BAL_BHAVAN!.ring))).toBe(true)
    expect(p.every(([x, z]) => groundAt(x, z) !== G.Water)).toBe(true)
    // a loop we drew keeps off the roads; the mapped track is the map's own line, and at 1:6 the
    // roads beside it are drawn wider than the gap the real track keeps from them
    if (!TRAIN_TRACK.mapped) expect(p.every(([x, z]) => groundAt(x, z) !== G.Road)).toBe(true)
    // the cars stay on the line
    for (const d of [0, 7.3, 21, 40, 999]) {
      const c = alongTrack(d)
      const off = Math.min(...p.slice(1).map((b, i) => segDist(c.x, c.z, p[i], b)))
      expect(off).toBeLessThan(0.01)
    }
  })

  it('floats the boats and lotus pads on the Lotus Pond', () => {
    expect(LOTUS_POND).toBeTruthy()
    expect(BOATS.length).toBeGreaterThan(0)
    expect(BOATS.every((b) => inRing(b.x, b.z, LOTUS_POND!.ring))).toBe(true)
    expect(LOTUS_PADS.every(([x, z]) => inRing(x, z, LOTUS_POND!.ring))).toBe(true)
  })

  it('keeps each tree light enough to draw by the thousand', () => {
    for (const k of ['rain', 'mahogany', 'silverOak', 'ficus', 'gulmohar', 'polyalthia', 'bamboo'] as const) {
      expect(treeGeometry(k, false).getAttribute('position').count).toBeLessThan(2500)
      expect(treeGeometry(k, true).getAttribute('position').count).toBeLessThan(600)
    }
  })

  it('writes down everything that is filled in or approximate', () => {
    expect(NATURE_NOTES.length).toBeGreaterThanOrEqual(6)
    expect(NATURE_NOTES.every((n) => n.what && n.note.length > 30)).toBe(true)
  })
})
