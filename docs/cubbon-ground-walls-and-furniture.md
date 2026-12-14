# Cubbon Park: slopes, walls, gates and street furniture

Code: `src/game/districts/cubbon/terrain.ts` (the ground), `ground.ts` (flat pads under the
game's own models), `street.ts` and `streetMap.ts` (walls, gates and furniture from the map),
`Street.tsx` (draws them). Tests: `src/game/cubbon-terrain.test.ts`, `src/game/cubbon-street.test.ts`.

## The ground

- **Source:** the Copernicus GLO-30 elevation model (30 m grid), tile N12 E077, read by
  `scripts/elevation-cubbon.py` into `src/data/cubbon-elevation.json`.
  © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by
  the European Union and ESA.
- The model measures the top of trees and roofs, not the ground. The script takes the lowest
  heights around each point (15th percentile over 150 m) and smooths them over about 60 m, which
  leaves the lie of the land: the Vidhana Soudha and Raj Bhavan side is the high side, and the land
  falls towards the stadiums and Hudson Circle, about 38 m over the district (6 game metres at 1:6).
- Pitches, the track, the stadiums, pools, water and fountains, and the big landmarks (Vidhana
  Soudha, the High Court, the State Central Library, the Children's Library, the bandstand) sit on
  level pads blended into the slope. So do the game's own models (`ground.ts`).
- **Not in the data:** small mounds and hollows inside the park are finer than a 30 m model can
  show, so they are left out rather than made up. Past the district's edge the slope fades out
  over 100 m into the flat city.
- Everything merged in `CubbonWorld`'s `StaticMerge` is laid on the slope as it merges, so things
  placed at `BASE` there need nothing. Things drawn outside it use `groundY(x, z)` or `heightAt`.
  Colliders and people's feet follow the ground (`index.ts`).

## Walls, fences and gates

Drawn only where OpenStreetMap has them: `barrier=wall`, `city_wall`, `retaining_wall`, `fence`,
`railing`, `hedge`, `guard_rail`, `handrail`, and gate nodes (`gate`, `swing_gate`,
`sliding_gate`, `lift_gate`, `turnstile`, `entrance` and others).

- **Height** is the map's `height` where given. Otherwise a usual height for the kind: wall 1.8 m,
  retaining wall 0.9 m, fence 1.4 m, hedge 1.2 m, guard rail 0.8 m.
- **Look:** a wall is stone, brick or concrete when the map's `material` says so, and plain plaster
  otherwise. A fence is green-painted railings, or posts and wire mesh for `material=chain_link`
  or similar.
- **Gates** open the wall they stand on (as wide as the road through them plus a little, or 2.4 m
  on a path), with two piers. A gate tagged `access=private` or `no` is drawn shut, unless traffic
  uses the road through it. Lift gates stand open.
- **Fitted to the game:** roads are drawn wider than the real ones, so a fence along a kerb is
  moved off the widened road. Where a mapped path or road crosses a mapped wall with no gate on it,
  the wall gets an opening there, since the path shows people pass through.

## Street furniture

From OpenStreetMap nodes only: street lamps, benches, waste bins, drinking water, bus stops (a
shelter when `shelter=yes`, otherwise a pole with a blank BMTC plate: stop names are the signs'
job), shelters, cycle stands, picnic tables, bollards, traffic signals (a pole on the left kerb of
each road into the junction, as traffic keeps left) and painted crossings (`crossing=zebra`,
`marked`, `uncontrolled` or `traffic_signals`; unmarked crossings have nothing to paint).
Each faces the nearest road or path, and steps off it if the map puts it on the widened road.

## What the map has, and what it leaves out

The walls, gates and most of the furniture come from the trace that the "Trace Cubbon Park map"
workflow writes. The trace in the repository is from before these were fetched, so it only has
2 benches. Once the workflow has run on main, `STREET.counts` (streetMap.ts) lists what the map had.
Whatever OpenStreetMap doesn't map (for example, unmapped benches or lamp posts along park paths)
is not added.
