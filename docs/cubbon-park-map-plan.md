# Plan: make Cubbon Park match the real map

Status: plan only, no code yet. Branch `plan/cubbon-park-map`.

## Where it stands today

The game's Cubbon Park (`src/game/districts/cubbon/`) is an invented layout. It's a 92 m square
(`BOUNDS = 46` in `shared/net/config.ts`) with a made-up avenue, the State Central Library in the
middle, a Children's Library, book stalls, a bandstand, a bamboo grove and a reading lawn. Nothing is
placed where it really is, and Vidhana Soudha, the High Court and the metro stations aren't there at all.

The real park is about 1.2 km² (300 acres), roughly 1.2 km north to south and 1.1 km east to west.

## Rule for the data

Your rule applies: real data, no made-up filler. Every position, road and footprint comes from
OpenStreetMap or a cited source. Where data is missing, the game shows a plain marker and the plan notes
the gap; nothing is guessed. Game-only additions (book stalls, reading mats) stay, and the code marks
them as game additions.

## Step 1. Trace the real map (GitHub Actions, one click from you)

OpenStreetMap can't be reached from Claude's workspace, the same as for the 2D library map. So:

- Add a workflow **"Trace Cubbon Park map"** that asks the Overpass API for the box
  12.968–12.984 N, 77.586–77.601 E and saves `data/cubbon-osm.json`:
  - the park boundary, its internal paths and lawns, water and the bamboo grove;
  - the roads around it: Ambedkar Veedhi, Kasturba Road, Queen's Road, Hudson Circle, the M.G. Road edge;
  - building footprints with names: Vidhana Soudha, Vikasa Soudha, Attara Kacheri (High Court),
    State Central Library, Government Museum, Venkatappa Art Gallery, Visvesvaraya Museum,
    Jawahar Bal Bhavan, the Press Club, the Century Club, the aquarium and the Children's Library;
  - points: the bandstand, the Queen Victoria and King Edward VII statues, the Mark Cubbon statue,
    and the metro station entrances.
- A small script turns that file into `src/game/districts/cubbon/map.generated.ts` (game units),
  so the layout is rebuilt from data and never edited by hand.

## Step 2. Choose the scale

Walking 1.2 km at the game's walking speed would take minutes, and the whole city would have to load,
so the map is shrunk. I recommend **1:6**, which makes the district about 200 m across:

| Place (source) | Real position from park centre | Game position at 1:6 |
|---|---|---|
| Vidhana Soudha (Wikipedia, 12.9796 N 77.5906 E) | 370 m W, 400 m N | x −61, z −66 |
| Dr. B.R. Ambedkar station (Wikipedia, 12.9798 N 77.5927 E) | 140 m W, 420 m N | x −23, z −70 |
| Cubbon Park station (Wikipedia, 12.9811 N 77.5969 E) | 310 m E, 560 m N | x 52, z −94 |
| State Central Library (latlong.net, 12.9743 N 77.5906 E) | 370 m W, 180 m S | x −62, z 30 |

(Origin 12.9760 N 77.5940 E; −z is north. These four are from cited coordinates; everything else
comes from the Step 1 trace.)

At 1:6, Vidhana Soudha (about 213 m × 107 m) becomes about 35 m × 18 m. That's big enough to read as
itself from across the road, and the walk from the metro to the library takes about 25 seconds.

The other choice is to compress it into today's 92 m square at about 1:13. That's less work, but
buildings shrink to sheds and the park stops feeling like a park.

1:6 needs one engine change: the world size becomes per district instead of the one `BOUNDS`.
That value is shared by the player clamp, the walking grid, the wandering readers and the realtime
server's move check, so all four take the district's own bounds.

## Step 3. Ground and roads

- Park boundary, lawns and the main laterite walking paths from the trace.
- Ambedkar Veedhi across the north-west, with Vidhana Soudha on the far side, and Kasturba Road
  along the east, both as roads you can walk beside but not along. They stay car-free inside
  the park, as in real life on weekend mornings.
- Trees: the avenue trees and groves in the places the trace shows, kept to a number a phone can draw.

## Step 4. Landmarks (low-poly, in the same reading-room colours)

1. **Vidhana Soudha:** granite grey, the central dome and four corner domes, the wide steps, facing
   east across Ambedkar Veedhi toward the High Court. It's the tallest thing in the district and
   seen from everywhere, so it's how people find their way.
2. **Attara Kacheri (High Court):** red with ochre, two storeys, Ionic porticoes, west face on
   Ambedkar Veedhi, opposite Vidhana Soudha.
3. **Dr. B.R. Ambedkar station:** underground, so above ground it's the entrance canopies with the
   Purple Line colour and the station's real name in English and Kannada, between Vidhana Soudha and
   the High Court.
4. **Cubbon Park station:** its entrance at the north-east corner.
5. **State Central Library:** today's model, moved to its real position, with the rose garden in front.
6. **Bandstand:** the octagonal iron bandstand, with the Mark Cubbon statue beside it (moved there in 2019).
7. **Government Museum and Venkatappa Art Gallery:** red buildings along Kasturba Road, with the Queen
   Victoria statue near the entrance opposite the museum.
8. **Smaller:** Children's Library, Bal Bhavan, the bamboo grove, the King Edward VII statue.
   Each one is a simple model or a sign, at its traced position.

## Step 5. Gameplay changes

- **Metro as the portal:** the two station entrances replace today's portal plaza. Going down the
  stairs takes you to the other districts, the way you'd really leave Cubbon Park.
- **Arrival:** new readers arrive at the Ambedkar station exit facing Vidhana Soudha, which is
  a better first view than the portal plaza.
- Reader spots, missions ("Visit the library") and the library cards move with their buildings.
- Book stalls and the reading lawn move to a lawn near the library and stay marked as game additions.
- The 2D library map and the 3D world use the same coordinates, so the "Bengaluru Libraries" page
  can link straight to a spot in the 3D park.

## Step 6. Check it holds up

- Frame rate on a mid-range phone with all the landmarks (the target is the same as today).
- Every landmark's position compared against the traced map, and an overlay screenshot of the
  game's top-down view on the OSM map in the pull request.
- Tests for the coordinate conversion and the per-district bounds.

## What's yours

- Run the "Trace Cubbon Park map" workflow once it exists (one click in GitHub Actions).
- Choose the scale (1:6 recommended).
