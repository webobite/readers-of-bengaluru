import { describe, expect, it } from 'vitest'
import './districts/cubbon'
import { activateDistrict, getDistrict } from './districts/active'
import { CITED, ORIGIN, toGame } from './districts/cubbon/geo'
import { HIGH_COURT, VIDHANA, onRoad } from './districts/cubbon/layout'
import { findPath } from './nav'
import { boundsOf } from '@shared/net/config'
import { DISTRICTS, homeDistrict } from './districts/registry'
import { PEOPLE } from './people/profiles'
import { LIBRARIES, getLibrary, mapUrl } from './libraries/data'

// Cubbon Park is the launch district. Nothing here can be seen in a test, so these check the
// things that would break it quietly: people spawning inside walls, libraries that don't exist.

const cubbon = getDistrict('cubbon')
const blocked = (x: number, z: number) =>
  cubbon.colliders.some((b) => b.min[1] < 1.6 && b.max[1] > 0.3 && x > b.min[0] && x < b.max[0] && z > b.min[2] && z < b.max[2])

describe('Cubbon Park', () => {
  it('is the default district and where visitors go', () => {
    expect(DISTRICTS[0].id).toBe('cubbon')
    expect(homeDistrict('Cubbon Park')).toBe('cubbon')
    expect(homeDistrict('Jayanagar')).toBe('cubbon')
    expect(homeDistrict('Koramangala')).toBe('koramangala')
  })

  it('never puts anyone inside a building, tree or bench', () => {
    const points: [string, number, number][] = [
      ['spawn', cubbon.spawn.x, cubbon.spawn.z],
      ['arrival', cubbon.arrival.x, cubbon.arrival.z],
      ...cubbon.breaks.map((b, i): [string, number, number] => [`break ${i}`, b.x, b.z]),
      ...Object.entries(cubbon.spots).flatMap(([id, s]) => s.slots.map(([x, z], i): [string, number, number] => [`${id} ${i}`, x, z])),
      ...PEOPLE.filter((p) => p.location === 'Cubbon Park').flatMap((p): [string, number, number][] =>
        p.spot ? [[p.id, p.spot.x, p.spot.z]] : (p.path ?? []).map(([x, z], i) => [`${p.id} path ${i}`, x, z]),
      ),
    ]
    expect(points.filter(([, x, z]) => blocked(x, z)).map(([n]) => n)).toEqual([])
  })

  it('links its library buildings to real libraries on the map', () => {
    const linked = cubbon.landmarks.filter((l) => l.library)
    expect(linked.map((l) => l.library)).toEqual(['state-central-library', 'indira-priyadarshini-childrens-library'])
    for (const l of linked) expect(getLibrary(l.library)?.area).toBe('Cubbon Park')
    expect(mapUrl('state-central-library')).toBe('https://webobite.github.io/personal-book-library/#/libraries/state-central-library')
  })

  it('puts the real map at 1:6 with north up', () => {
    expect(toGame(ORIGIN.lat, ORIGIN.lng)).toEqual({ x: 0, z: 0 })
    const vs = toGame(CITED.vidhanaSoudha.lat, CITED.vidhanaSoudha.lng)
    const scl = toGame(CITED.stateCentralLibrary.lat, CITED.stateCentralLibrary.lng)
    // Vidhana Soudha is about 600 m north of the State Central Library: 100 game metres
    expect(scl.z - vs.z).toBeGreaterThan(90)
    expect(scl.z - vs.z).toBeLessThan(105)
    expect(Math.abs(scl.x - vs.x)).toBeLessThan(2)
    // the High Court faces Vidhana Soudha across the road with the metro under it
    const metro = toGame(CITED.ambedkarStation.lat, CITED.ambedkarStation.lng)
    expect(onRoad(metro.x, metro.z)).toBe(true)
    expect(VIDHANA.x + VIDHANA.w / 2).toBeLessThan(metro.x)
    expect(HIGH_COURT.x - HIGH_COURT.w / 2).toBeGreaterThan(metro.x)
  })

  it('fits inside its own world size, and every spot can be walked to from where you arrive', () => {
    const half = boundsOf('cubbon')
    const places = [...cubbon.landmarks.map((l) => [l.label, l.x, l.z] as const), ...Object.entries(cubbon.spots).flatMap(([id, s]) => s.slots.map(([x, z]) => [id, x, z] as const))]
    for (const [, x, z] of places) expect(Math.max(Math.abs(x), Math.abs(z))).toBeLessThan(half - 2)
    activateDistrict('cubbon')
    for (const [id, s] of Object.entries(cubbon.spots)) expect(findPath(cubbon.arrival.x, cubbon.arrival.z, s.slots[0][0], s.slots[0][1]), id).not.toBeNull()
  })

  it('keeps every missing fact as a note, never a made-up value', () => {
    for (const lib of LIBRARIES) for (const m of lib.missing) expect(m.note.length).toBeGreaterThan(10)
  })
})
