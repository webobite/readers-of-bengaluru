# Cubbon Park: roads, kerbs and where people walk

Code: `src/game/districts/cubbon/map.ts` (fitting the map to the game's scale), `terrain.ts` (graded
roads), `roadEdges.ts` (kerbs, medians, lane lines), `life/net.ts` (traffic and walking networks),
`src/game/people/walkways.ts` and `wander.ts` (readers walking the paths), `src/game/nav.ts`
(route finding). Tests: `src/game/cubbon-roads.test.ts`.

## Why roads need fitting

Positions are the real map at 1:6, but people and cars are drawn life size, so roads are drawn wider
than 1:6 (`WIDTH` in trace.ts). Three things follow, and map.ts puts them right from the map's own data:

1. **Divided roads.** A road with a median (Ambedkar Veedhi, Kasturba Road, Cubbon Road, Queen's
   Road, MG Road and others) is mapped as two one-way carriageways about 2.5 game metres apart. Drawn
   at full width they covered each other, and the median vanished. Each carriageway now keeps its
   outer edge and gives way to a 0.6 m median. A side street that met a carriageway moves with it,
   so junctions still join (traffic and street signs need that).
2. **Pavements.** Footways beside a road are mapped a few real metres from the kerb, which fell
   inside the widened road, so people walked on the asphalt. A footway point inside a road now moves
   out to just beyond the kerb on its own side (the outer side on a divided road). A footway running
   across the road is a crossing and stays.
3. **Underground outlines.** Dr. B. R. Ambedkar metro station is mapped as a building outline under
   Ambedkar Veedhi, and the trace didn't keep its underground tags, so it stood on the road as a
   3 m block. That is what made cars look like they drove into an underpass in front of Vidhana
   Soudha. An outline that a road runs straight through, or that the map tags underground, is now
   left out of the buildings (`UNDERGROUND` in map.ts).

The trace script (`scripts/trace-cubbon.mjs`) now also keeps `layer`, `level`, `location`,
`tunnel`, `bridge`, `covered`, `width`, `sidewalk*`, `kerb`, `surface`, `lit` and a few more, so the
next run of the "Trace Cubbon Park map" workflow brings real underpass, bridge and pavement data in.

4. **Street trees.** With the median and pavements in place, a mapped tree that stood where the
   widened road now ends has less room. The royal palms of Ambedkar Veedhi stand in its median (a palm
   or pine needs only room for its trunk), and a street tree with no verge left stands in the pavement,
   as Bengaluru's street trees do, rather than leave the map. 132 of the mapped trees now stand, up
   from 82.

## Graded roads

The ground is the Copernicus GLO-30 model, which is a model of roofs and tree tops. A road between
tall buildings or under an avenue of trees reads as a ditch; in front of Vidhana Soudha the road sat
about 0.6 game metres (3.5 real metres) below the ground either side. Each road is now graded
(terrain.ts `grade`): where the ground some way out is higher on both sides, the road comes up to the
lower of the two (never lowered), its level is smoothed along about 20 m, it leans with a hillside by
at most 1 in 20, and the ground beside it blends in over 10 m or more. Service lanes follow the ground
as it is, and a landmark's level pad wins over a road beside it.

## Kerbs, medians and lane lines

From the map: where roads run, how wide they are drawn, which are divided, how many lanes (`lanes`),
and where footpaths and driveways cross. **Not in the map:** whether a stretch really has a raised
kerb or painted lines. Bengaluru's main roads mostly have both, and the black-and-yellow painted kerb
is the city's usual one, so main roads get kerbs; service lanes and driveways get none. A kerb opens
where another road joins and where a footpath or driveway crosses. Lane lines are drawn only where
the map's `lanes` tag says two lanes or more (143 of 684 road pieces have it). About 7 km of kerb.

Mapped barriers now drawn as well: `barrier=jersey_barrier` (concrete road barrier, 3 in the map),
`barrier=kerb` and `barrier=median` (low kerb blocks, 21 in the map). Painted crossings were already
drawn from `highway=crossing` nodes.

Gaps, kept as notes rather than filled in:

- Where two carriageways of the same road are not mapped as an opposite pair (a few stretches of
  Vittal Mallya Road, Palace Road and Cubbon Road), they still overlap and get no median.
- Park roads inside Cubbon Park meet often; their kerbs open at each junction, so they have shorter
  kerb runs.
- The map has no guard rails or barricades along the main roads here, so none are drawn.

## Where people walk

- **Readers out for a walk** follow the mapped footpaths and pavements (`walkways.ts`), joining the
  nearest proper stretch of path and walking to somewhere on the same connected stretch. The map's
  paths come in 197 separate pieces (most small), so a walk never aims for a piece it can't reach.
  Off the paths they fall back to the open-ground route finder. They are pushed out of anything solid
  every step, as the player is.
- **Walkers in the traffic layer** use the walking network, which now leaves out any mapped path
  segment that runs through a building (courtyard walks, the metro outline).
- **Route finding** (`nav.ts`) now counts colliders on raised ground. It measured head and knee
  height from flat ground, so on the slopes north of the park about a quarter of buildings and walls
  were treated as too high or too low to bump into, and readers were routed through them. A cell is
  blocked when its middle is within reach of something, so a 2 m gap between lamp posts stays open.
- **Cars** keep to the road network; a car on a road the map tags as a tunnel is hidden there.

## What wasn't checked by eye

This work was checked with the tests and measurements above, not by looking at the game: the
workspace that made it has no browser. Worth a look in the game: the kerbs at junctions and bends,
the median on Ambedkar Veedhi, the ground beside raised roads, and readers on the park paths.
