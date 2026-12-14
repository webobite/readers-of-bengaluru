import type * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildingGeometry, flat, ribbons } from './districts/cubbon/Traced'
import { BUILDINGS } from './districts/cubbon/layout'
import { FOOTPATHS, PARK, ROADS } from './districts/cubbon/map'

// The traced map is drawn from thousands of outlines: check the shapes come out whole.
const finite = (a: ArrayLike<number>) => Array.from(a).every(Number.isFinite)
function facesAgree(g: THREE.BufferGeometry) {
  const p = g.getAttribute('position').array
  const n = g.getAttribute('normal').array
  for (let i = 0; i < p.length; i += 9) {
    const ux = p[i + 3] - p[i]
    const uy = p[i + 4] - p[i + 1]
    const uz = p[i + 5] - p[i + 2]
    const vx = p[i + 6] - p[i]
    const vy = p[i + 7] - p[i + 1]
    const vz = p[i + 8] - p[i + 2]
    const c = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
    const len = Math.hypot(c[0], c[1], c[2])
    if (len < 1e-3) continue // slivers: float rounding can tip them either way, and they are too thin to see
    if (c[0] * n[i] + c[1] * n[i + 1] + c[2] * n[i + 2] <= 0) return false
  }
  return true
}

describe('drawing the traced Cubbon Park', () => {
  it('builds every building, the park lawn, the roads and the paths', () => {
    const b = buildingGeometry(BUILDINGS)
    const pos = b.getAttribute('position')
    expect(pos.count).toBeGreaterThan(BUILDINGS.length * 30)
    expect(pos.count % 3).toBe(0)
    expect(finite(pos.array)).toBe(true)
    const lawn = flat([PARK.ring], 0.16)
    expect(lawn.getAttribute('position').count).toBeGreaterThan(30)
    // every lawn triangle faces up
    const n = lawn.getAttribute('position').array
    for (let i = 0; i < n.length; i += 9) {
      const [ax, az, bx, bz, cx, cz] = [n[i], n[i + 2], n[i + 3], n[i + 5], n[i + 6], n[i + 8]]
      expect((bx - ax) * (cz - az) - (bz - az) * (cx - ax)).toBeLessThanOrEqual(1e-6)
    }
    for (const g of [ribbons(ROADS, 0.2), ribbons(FOOTPATHS, 0.2)]) {
      expect(finite(g.getAttribute('position').array)).toBe(true)
      expect(facesAgree(g)).toBe(true)
    }
    // walls and roofs: each triangle's winding faces the way its normal says, so it's lit and not culled
    expect(facesAgree(b)).toBe(true)
    expect(facesAgree(lawn)).toBe(true)
  })
})
