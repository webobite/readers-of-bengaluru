import { describe, expect, it } from 'vitest'
import { GNEISS, LANDMARKS, LANDMARK_IDS, MARUT, STATUE_LOOKS, statueLook } from './districts/cubbon/landmarks'
import { BUILDINGS, MARUT_AT, THINGS } from './districts/cubbon/layout'
import { G, groundAt, inRing } from './districts/cubbon/map'
import { EDGE, heightAt, riseUnder } from './districts/cubbon/terrain'

// The named landmarks, statues and sights (landmarks.ts, Landmarks.tsx). Nothing here can be seen in a
// test, so these check what would quietly go missing: a landmark the map lost, a statue hidden again.

describe('Cubbon Park landmarks', () => {
  it('finds every named landmark on the traced map', () => {
    const kinds = LANDMARKS.map((l) => l.kind)
    for (const k of ['museum', 'gallery', 'vitm', 'aquarium', 'vikasa', 'gpo', 'cathedral', 'cricket', 'athletics', 'indoor'] as const) expect(kinds).toContain(k)
    expect(kinds.filter((k) => k === 'tower').length).toBe(3)
  })

  it('draws each landmark once: as its own model, not also as a plain building', () => {
    expect(LANDMARK_IDS.size).toBe(LANDMARKS.length)
    // they stay in BUILDINGS for their colliders and labels
    for (const l of LANDMARKS) expect(BUILDINGS.some((b) => b.id === l.id)).toBe(true)
    for (const l of LANDMARKS) {
      expect(Number.isFinite(l.rot)).toBe(true)
      expect(l.w).toBeGreaterThanOrEqual(l.d)
      expect(l.h).toBeGreaterThan(2)
    }
  })

  it('gives every named statue its own look, and shows Seshadri Iyer, Ambedkar and Vittal Mallya', () => {
    const statues = THINGS.filter((t) => t.draw === 'statue')
    for (const name of Object.keys(STATUE_LOOKS)) expect(statues.map((t) => t.name)).toContain(name)
    for (const name of ['Seshadri Iyer Statue', 'Dr B R Ambedkar', 'Dr. Vittal Mallya']) {
      const t = statues.find((s) => s.name === name)!
      // moved off a road or out of a building where the map puts it there; where a road's pavement
      // or median is now drawn beside the statue (map.ts), it stands on its own spot
      if (t.moved !== undefined) expect(t.moved).toBeLessThan(15)
      expect(groundAt(t.x, t.z)).not.toBe(G.Road)
      expect(BUILDINGS.some((b) => b.look.facade !== 'shelter' && inRing(t.x, t.z, b.ring))).toBe(false)
    }
    expect(statueLook(undefined).pose).toBe('standing')
  })

  it('draws memorial benches as benches', () => {
    expect(THINGS.filter((t) => t.draw === 'bench').length).toBeGreaterThan(0)
  })

  it('puts the Marut and the Peninsular Gneiss where the map has them', () => {
    expect(MARUT).not.toBeNull()
    expect(MARUT_AT).not.toBeNull()
    expect(Math.hypot(MARUT_AT!.x - MARUT!.x, MARUT_AT!.z - MARUT!.z)).toBeLessThan(12)
    expect(GNEISS?.ring).toBeTruthy()
  })

  it('stands the buildings on level pads without making the ground steep', () => {
    for (const l of LANDMARKS) if (l.kind !== 'cricket' && l.kind !== 'athletics') expect(riseUnder(l.ring), l.label).toBeLessThan(0.25)
    let steepest = 0
    for (let z = -EDGE; z <= EDGE; z += 2)
      for (let x = -EDGE; x <= EDGE; x += 2) {
        const h = heightAt(x, z)
        steepest = Math.max(steepest, Math.abs(heightAt(x + 2, z) - h) / 2, Math.abs(heightAt(x, z + 2) - h) / 2)
      }
    expect(steepest).toBeLessThan(0.15)
  })
})
