import { describe, expect, it } from 'vitest'
import { BOUNDS, DISTRICT_BOUNDS, MAX_BOUNDS, RUN, SPEED_TOL, boundsOf } from './config'
import { checkMove, firstMove } from './validate'

const start = () => firstMove(0, 0, 0)!

describe('movement check', () => {
  it('allows running at full speed, tick after tick', () => {
    let s = start()
    for (let i = 1; i <= 60; i++) { // 6 s of running stays inside the district
      s = checkMove(s, (RUN * i) / 10, 0, i * 100)!
      expect(s).not.toBeNull()
    }
  })

  it('allows a lag burst: three moves arriving at once', () => {
    let s = checkMove(start(), 0.68, 0, 100)!
    s = checkMove(s, 1.36, 0, 400)! // 300 ms gap
    s = checkMove(s, 2.04, 0, 401)!
    expect(checkMove(s, 2.72, 0, 402)).not.toBeNull()
  })

  it('refuses a teleport', () => {
    expect(checkMove(start(), 20, 0, 100)).toBeNull()
  })

  it('caps a flood of small steps to the tolerated speed', () => {
    let s = start()
    let t = 0
    let travelled = 0
    // 30 messages a second for 10 s, each trying 1 m
    for (let i = 0; i < 300; i++) {
      t += 1000 / 30
      const next = checkMove(s, s.x + 1, 0, t)
      if (next) {
        s = next
        travelled += 1
      }
    }
    expect(travelled).toBeLessThanOrEqual(RUN * SPEED_TOL * 10 + 6)
  })

  it('refuses positions outside the district', () => {
    expect(firstMove(BOUNDS + 1, 0, 0, BOUNDS)).toBeNull()
    expect(checkMove(firstMove(BOUNDS - 0.1, 0, 0, BOUNDS)!, BOUNDS + 0.5, 0, 100, BOUNDS)).toBeNull()
    expect(firstMove(MAX_BOUNDS + 1, 0, 0)).toBeNull()
    expect(firstMove(NaN, 0, 0)).toBeNull()
  })

  it('gives each district its own size', () => {
    expect(boundsOf('koramangala')).toBe(BOUNDS)
    expect(boundsOf('cubbon')).toBe(DISTRICT_BOUNDS.cubbon)
    // Cubbon Park is the real map at 1:6, about 200 m across
    expect(firstMove(100, -100, 0, boundsOf('cubbon'))).not.toBeNull()
    expect(firstMove(100, -100, 0, boundsOf('koramangala'))).toBeNull()
    // an unknown room gets the widest district's limit, never more
    expect(boundsOf('nowhere')).toBe(MAX_BOUNDS)
  })
})
