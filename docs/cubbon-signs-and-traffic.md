# Cubbon Park: signs, Kannada names and traffic

Code: `src/game/districts/cubbon/life/` (net.ts reads the map, Signs.tsx draws the signs,
sim.ts and Traffic.tsx move the traffic). Tests: `src/game/cubbon-life.test.ts`.

## Signs

- **Road-name signs** (green, on a pole) stand a little way along each named road at its junctions,
  at most one per road every 32 m, plus one halfway along a named road that meets no other.
  About 55 signs on 32 roads.
- **Place boards** (cream) are fixed to the front wall of named public buildings, shops and offices,
  on the side facing the nearest road or path; grounds and gardens get a board on legs at their
  edge. Homes and apartment blocks get none. About 110 boards.
- Places that already have a hand-made sign (Vidhana Soudha, the High Court, the State Central
  Library, the Children's Library, the bandstand, the Tejas, the metro stations) get no board.

### Names come only from OpenStreetMap

English is `name:en`, or `name` when it isn't written in Kannada. Kannada is `name:kn`, or `name`
when it is. Nothing is translated or filled in. Per the data rule ("real data, no backfill data ...
for any kind of data that is not available ... keep the note"), what the map leaves out is listed
here and in `MISSING` in net.ts, which recomputes it from the map each time:

- **Roads with no name:** about 86 road pieces in the district have no name on the map, so no sign.
- **No Kannada name on the map** (sign shown in English only): 79 names, among them Papanna Street,
  Union Street, King's Road, Saint Mark's Cathedral, the Bangalore Aquarium, the Museum of Art and
  Photography, the Rose Garden, YMCA, Century Club, Bowring Institute and Sree Kanteerava Indoor
  Stadium. `MISSING.noKannada` has the full list.
- **No English name on the map:** none in the district. Two cross roads just outside it are named
  only in Kannada; a road like that inside the district would be signed in Kannada only.
- **One Kannada name on two differently named places** (shown as the map has them; worth checking
  on OpenStreetMap):
  - ಲಾವೆಲ್ ರಸ್ತೆ (Lavelle Road) is also on one piece of Vittal Mallya Road
  - ದೇವರಾಜ ಅರಸು ರಸ್ತೆ is on both Devaraj Urs Road and Race Course Road
  - ಬಾಸ್ಕೆಟ್ ಬಾಲ್ ಅಂಕಣ is on both "Basket Ball Court" and "Basket Ball Courts"
- **No spot for a board** (no road or path near enough, or no clear ground): M Chinnaswamy Stadium,
  Visvesvaraya Industrial and Technological Museum, Institute of Hotel Management, Police
  Headquarters, Second Eleven Field, Venkatappa Art Gallery, the Bharati petrol station, Southern
  Star Hotel and the HAL Marut. Their buildings may still get boards once the map names them.

### Font

Kannada is set in Noto Sans Kannada and English in the app's body font, both already loaded by
`src/app/layout.tsx` through `next/font/google`. Noto Sans Kannada is under the SIL Open Font
License 1.1, which allows use and embedding in apps and websites. The signs are painted with the
browser's own text engine (canvas), so Kannada letters join correctly.

## Traffic

- **Cars and autorickshaws** drive on the map's car roads (trunk, primary, secondary, tertiary,
  unclassified, residential, living street; not service lanes, car parks or roads marked no access).
  They keep left, keep their distance, slow for turns, and stop for anyone standing in front of
  them. When they drive off the edge of the district they come back in at another edge.
- **Walkers** use the map's footways, paths, pedestrian streets and steps.
- **Buses** run only on roads that a mapped bus route uses. The current map trace has no bus routes,
  so there are no buses yet. The trace script now fetches them (`busRoutes` in the traced file);
  buses appear after the next run of the "Trace Cubbon Park map" workflow if OpenStreetMap has
  routes through the area.
- **One-way streets:** the current trace has no one-way tags, so every road is two-way for now.
  The trace script now keeps `oneway`, `lanes` and `junction`; the next trace run brings them in.
- Traffic is a few instanced meshes (one per kind), and fewer vehicles and walkers run on phones.
- These figures have no nameplates and can't be clicked: they are city background, not readers.
