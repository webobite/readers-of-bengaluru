# Cubbon Park buildings: what is real and what is a default

The traced buildings around Cubbon Park (everything except the hand-built models: Vidhana Soudha,
the State Central Library, the Children's Library, the bandstand and the metro canopies) are drawn
by `src/game/districts/cubbon/buildings.ts` (what each building is) and `buildingGeometry.ts`
(how it is drawn). Every value says where it came from in `look.src`: `map` (OpenStreetMap has it),
`name` (read from the mapped name, for example "Masjid" means a mosque) or `default` (the map has
nothing, so the game uses the stated default below). `src/game/cubbon-buildings.test.ts` prints the
counts.

## Scale

Footprints and positions are at 1:6, like the rest of the district. Heights are drawn true to a
reader (1.75 m) up to 15 real metres, about four storeys; above that each real metre draws as
0.4 m, so a 60 m tower reads as a tower on its small footprint. A storey is 3.2 real metres where
the map gives storeys but no height.

## From the map (latest trace, 14 Dec 2026)

The trace has 745 building outlines and 112 building parts (`building:part`, the separately mapped
pieces of one building, drawn in place of its whole outline). The game draws 698 of them; the rest
are the hand-built models, the named landmarks (Landmarks.tsx) or outside the district.

| Value | Outlines and parts with it | Default when missing |
| --- | --- | --- |
| Height (`height`, `min_height` for a raised part) | 116 (68 with `min_height`) | storeys × 3.2 m |
| Storeys (`building:levels`) | 164 | by kind of building: house 2, apartments 5, commercial 4, office 5, school 3, government 3, temple 1, mosque 2 + 1 for the prayer hall, church 2 + 1 for the nave, anything else 3 |
| Roof shape (`roof:shape`, `roof:height`, `roof:orientation`) | 76 | flat (most buildings here are flat-roofed RCC); a church's nave gets a gabled roof |
| Wall colour (`building:colour`, `building:material`) | 34 and 24 | a palette colour picked by the building's id, from a set that suits its kind |
| Roof colour (`roof:colour`) | 73 | aged concrete for flat roofs, tile for pitched ones |
| Religion (`religion`) | 3 | the kind of building (`mosque`, `church`), else the mapped name, else a place of worship mapped as a point inside it |

Map colours are snapped to the nearest colour in the game's palette (design.md: no colour outside it).
Of the 698 drawn, the game uses a map height for 173, a map roof shape for 22 and a map colour for 36;
the rest use the defaults above (`npx vitest run src/game/cubbon-buildings.test.ts` prints the counts).

The map trace now also keeps `roof:shape`, `roof:height`, `roof:levels`, `roof:direction`,
`roof:colour`, `roof:material`, `building:colour`, `building:material`, `min_height`, `religion`
and `denomination`, and `building:part` outlines. Running the "Trace Cubbon Park map" workflow
again brings in whatever of these OpenStreetMap adds later, and the game uses it with no code change.

## Stated defaults in the drawing

- Windows, sunshades over windows (chajjas), balconies on apartments, shopfronts on commercial
  buildings, rooftop stair rooms and black water tanks are typical of Bengaluru buildings; the map
  does not record them for any one building.
- A shop's sign band colour is picked by its id.
- A temple's tower, a mosque's dome and minarets (four where the name says Charminar, else two),
  a dargah's small dome and a church's bell tower and spire are sized to the building, not drawn
  from any one real building. A church's tower stands at its south end.
- A gallery mapped as a point inside a building gets a glass front and a name board with its
  mapped name.
- Small worship areas the map draws with no building inside (Sri Dakshinamurthy Temple) are
  drawn as the building.
