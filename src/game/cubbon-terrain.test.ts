import { describe, expect, it } from 'vitest'
import { BASE } from './layout'
import { HALF, HC_OUTLINE, VS_OUTLINE, centroid } from './districts/cubbon/map'
import { EDGE, footY, groundY, heightAt, onGround, riseUnder, tessellate } from './districts/cubbon/terrain'

// The ground's real slopes (Copernicus GLO-30): gentle, smooth, level under the landmarks and
// level again at the district's edge, where it meets the flat city.

describe('Cubbon Park ground', () => {
  it('is level at the origin and at the edge of the district', () => {
    expect(Math.abs(heightAt(0, 0))).toBeLessThan(0.5)
    for (const [x, z] of [
      [EDGE + 1, 0],
      [0, -(EDGE + 5)],
      [-(EDGE + 30), EDGE + 30],
    ])
      expect(heightAt(x, z)).toBe(0)
    expect(groundY(0, 0) - BASE).toBeCloseTo(heightAt(0, 0), 6)
  })

  it('falls from the Vidhana Soudha side in the north to the south, gently', () => {
    const north = heightAt(...centroid(VS_OUTLINE.ring))
    const south = heightAt(0, 120)
    expect(north).toBeGreaterThan(south)
    let lo = Infinity
    let hi = -Infinity
    let steepest = 0
    for (let z = -EDGE; z <= EDGE; z += 2)
      for (let x = -EDGE; x <= EDGE; x += 2) {
        const h = heightAt(x, z)
        lo = Math.min(lo, h)
        hi = Math.max(hi, h)
        steepest = Math.max(steepest, Math.abs(heightAt(x + 2, z) - h) / 2, Math.abs(heightAt(x, z + 2) - h) / 2)
      }
    // about 35 real metres across the district, at 1:6: a few game metres; the steepest (north of
    // Vidhana Soudha, rising towards Raj Bhavan) is about 1 in 8, never a cliff
    expect(hi - lo).toBeGreaterThan(2)
    expect(hi - lo).toBeLessThan(10)
    expect(steepest).toBeLessThan(0.15)
  })

  it('is level under the hand-built landmarks', () => {
    for (const r of [VS_OUTLINE.ring, HC_OUTLINE.ring]) expect(riseUnder(r)).toBeLessThan(0.02)
    expect(footY(VS_OUTLINE.ring)).toBeCloseTo(groundY(...centroid(VS_OUTLINE.ring)), 1)
  })

  it('moves colliders onto the slope', () => {
    const b = onGround({ min: [40, 0, 80], max: [42, 1, 82] })
    expect(b.min[1]).toBeCloseTo(Math.min(heightAt(40, 80), heightAt(42, 82), heightAt(40, 82), heightAt(42, 80)), 5)
    expect(b.max[1] - b.min[1]).toBeGreaterThanOrEqual(1)
  })

  it('cuts big triangles small enough to follow the slope, keeping their area', () => {
    const { pos } = tessellate([0, 0, 0, 10, 0, 0, 0, 0, 10], null, 1.5)
    let area = 0
    for (let i = 0; i < pos.length; i += 9) {
      const ax = pos[i + 3] - pos[i]
      const az = pos[i + 5] - pos[i + 2]
      const bx = pos[i + 6] - pos[i]
      const bz = pos[i + 8] - pos[i + 2]
      area += Math.abs(ax * bz - az * bx) / 2
      for (const [p, q] of [
        [0, 3],
        [3, 6],
        [6, 0],
      ])
        expect(Math.hypot(pos[i + p] - pos[i + q], pos[i + p + 2] - pos[i + q + 2])).toBeLessThanOrEqual(1.5 + 1e-9)
    }
    expect(area).toBeCloseTo(50, 6)
  })
})
