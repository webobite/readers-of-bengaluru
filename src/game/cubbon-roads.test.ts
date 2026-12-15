import { describe, expect, it } from 'vitest'
import { activateDistrict, active } from './districts/active'
import './districts/cubbon'
import { WALK_NET } from './districts/cubbon/life/net'
import { LINES, MEDIAN, ROADS, TRACED, UNDERGROUND, inBuilding, nearestOnLine } from './districts/cubbon/map'
import { roadEdges } from './districts/cubbon/roadEdges'
import { heightAt } from './districts/cubbon/terrain'
import { nearestNode, pieceSize, randomNode, walkRoute } from './people/walkways'

// Roads, pavements and walks as the real map has them: divided roads with a median, pavements
// beside the kerb, no road running through a building, the road in front of Vidhana Soudha level,
// and people who keep to the paths.

const ambedkar = LINES.filter((l) => l.name === 'Doctor B R Ambedkar Veedhi' && l.kind === 'primary')

describe('Cubbon Park roads', () => {
  it('leaves out the underground metro station that sat on Ambedkar Veedhi', () => {
    expect(UNDERGROUND.length).toBeGreaterThan(0)
    for (const b of UNDERGROUND) expect(TRACED.buildings.some((t) => t.id === b.id)).toBe(false)
  })

  it('splits divided roads into two carriageways with a median between them', () => {
    expect(ambedkar.some((l) => l.divided !== undefined)).toBe(true)
    // where two carriageways run side by side, most of their length keeps the median clear (they
    // come together where they meet a junction or merge)
    let clear = 0
    let all = 0
    for (const l of LINES) {
      if (l.divided === undefined) continue
      const partner = LINES.find((p) => p.id === l.divided)!
      for (const [x, z] of l.pts) {
        const need = (l.width + partner.width) / 2 + MEDIAN
        const d = nearestOnLine(partner, x, z).d
        if (d > need + 1.5) continue
        all++
        if (d >= need - 0.3) clear++
      }
    }
    expect(all).toBeGreaterThan(100)
    expect(clear / all).toBeGreaterThan(0.7)
  })

  it('keeps the road in front of Vidhana Soudha level across, not sunk like an underpass', () => {
    let worst = 0
    for (const l of ambedkar)
      for (let i = 1; i < l.pts.length; i++) {
        const [ax, az] = l.pts[i - 1]
        const [bx, bz] = l.pts[i]
        const len = Math.hypot(bx - ax, bz - az)
        if (len < 1) continue
        const nx = -(bz - az) / len
        const nz = (bx - ax) / len
        const x = (ax + bx) / 2
        const z = (az + bz) / 2
        if (Math.abs(x) > 140 || Math.abs(z) > 140) continue
        const o = l.width / 2
        // the middle of the road no more than 20 cm below both its edges
        worst = Math.max(worst, Math.min(heightAt(x + nx * o, z + nz * o), heightAt(x - nx * o, z - nz * o)) - heightAt(x, z))
      }
    expect(worst).toBeLessThan(0.2)
  })

  it('draws kerbs along the main roads and opens them at junctions and crossings', () => {
    const { kerbs, dashes } = roadEdges(ROADS, undefined, 160)
    const length = kerbs.reduce((s, k) => s + Math.hypot(k.b[0] - k.a[0], k.b[1] - k.a[1]), 0)
    expect(length).toBeGreaterThan(3000)
    expect(kerbs.some((k) => k.median)).toBe(true)
    expect(dashes.length).toBeGreaterThan(100)
    for (const k of kerbs) expect(Number.isFinite(k.a[0] + k.a[1] + k.b[0] + k.b[1])).toBe(true)
  })
})

describe('Cubbon Park walkers', () => {
  it('walk the mapped paths without passing through buildings', () => {
    activateDistrict('cubbon')
    const w = active.def.walkways!
    expect(w).toBe(WALK_NET)
    let seed = 1
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const area = { minX: -140, maxX: 140, minZ: -140, maxZ: 140 }
    let inside = 0
    let samples = 0
    for (let k = 0; k < 60; k++) {
      const a = randomNode(w, area, rnd)
      const b = randomNode(w, area, rnd, a)
      const r = walkRoute(w, a, b)
      expect(r, `walk ${k}`).not.toBeNull()
      for (let i = 1; i < r!.length; i++)
        for (let s = 0; s <= 1; s += 0.25) {
          samples++
          if (inBuilding(r![i - 1][0] + (r![i][0] - r![i - 1][0]) * s, r![i - 1][1] + (r![i][1] - r![i - 1][1]) * s)) inside++
        }
    }
    expect(inside / samples).toBeLessThan(0.005)
  })

  it('join a proper stretch of path, not a scrap of one', () => {
    const w = WALK_NET
    const n = nearestNode(w, 0, 0, 30, 30)
    expect(n).toBeGreaterThanOrEqual(0)
    expect(pieceSize(w, n)).toBeGreaterThanOrEqual(30)
  })
})
