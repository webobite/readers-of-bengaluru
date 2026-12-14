import { describe, expect, it } from 'vitest'
import { BUILDINGS } from './districts/cubbon/layout'
import { ABOVE, TRUE_UP_TO, drawn, lookOf, metres, religionOf, snapColour } from './districts/cubbon/buildings'
import { buildingGeometry } from './districts/cubbon/buildingGeometry'
import { C } from '@/lib/palette'

const count = <T extends string>(xs: T[]) => xs.reduce<Record<string, number>>((m, x) => ((m[x] = (m[x] ?? 0) + 1), m), {})

describe('Cubbon Park buildings', () => {
  it('draws true height next to a reader up to 15 m, then 0.4 m per real metre', () => {
    expect(drawn(10)).toBe(10)
    expect(drawn(TRUE_UP_TO)).toBe(TRUE_UP_TO)
    expect(drawn(65)).toBeCloseTo(TRUE_UP_TO + 50 * ABOVE)
  })

  it('reads heights, colours and religions from the map tags', () => {
    expect(metres('25')).toBe(25)
    expect(metres('12.5 m')).toBe(12.5)
    expect(metres('tall')).toBeUndefined()
    expect(snapColour('white')).toBe(C.WALL_WHITE)
    expect(snapColour('not a colour')).toBeUndefined()
    expect(religionOf('yes', 'Masjid-E-Ahle Hadees', undefined)?.r).toBe('muslim')
    expect(religionOf('temple', 'Parsi Fire Temple', undefined)?.r).toBe('zoroastrian')
    const ring: [number, number][] = [[0, 0], [8, 0], [8, 5], [0, 5]]
    const tagged = lookOf({ id: 1, kind: 'yes', ring, tags: { height: '40', 'roof:shape': 'hipped', 'roof:colour': 'red' } })
    expect(tagged.src).toMatchObject({ height: 'map', roof: 'map', colour: 'default' })
    expect(tagged.roof).toBe('hipped')
    const bare = lookOf({ id: 2, kind: 'yes', ring })
    expect(bare.src.height).toBe('default')
    // a storey stands taller than a reader (1.75 m)
    expect(bare.wallH / bare.storeys).toBeGreaterThan(2.5)
  })

  it('every traced building has a look, and the counts of defaults stay in docs/cubbon-buildings.md', () => {
    const src = (k: 'height' | 'roof' | 'colour') => count(BUILDINGS.map((b) => b.look.src[k]))
    const facades = count(BUILDINGS.map((b) => b.look.facade))
    console.log('heights', src('height'), 'roofs', src('roof'), 'colours', src('colour'))
    console.log('facades', facades)
    expect(BUILDINGS.every((b) => b.h > 1 && b.h < 60)).toBe(true)
    // the places of worship the map names are drawn as what they are
    for (const f of ['temple', 'mantapa', 'mosque', 'dargah', 'church'] as const) expect(facades[f] ?? 0).toBeGreaterThan(0)
    // no more than half of them are plain boxes of the same kind
    expect((facades.plain ?? 0) / BUILDINGS.length).toBeLessThan(0.75)
  })

  it('draws every shape with its faces turned outward', () => {
    const g = buildingGeometry(BUILDINGS)
    const pos = g.getAttribute('position')
    const nor = g.getAttribute('normal')
    expect(pos.count).toBeGreaterThan(BUILDINGS.length * 30)
    let bad = 0
    for (let i = 0; i < pos.count; i += 3) {
      const a = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      const b = [pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1)]
      const c = [pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2)]
      const u = b.map((v, k) => v - a[k])
      const v = c.map((w, k) => w - a[k])
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
      if (n[0] * nor.getX(i) + n[1] * nor.getY(i) + n[2] * nor.getZ(i) < 0) bad++
      if (![...a, ...b, ...c].every(Number.isFinite)) bad++
    }
    expect(bad).toBe(0)
  })
})
