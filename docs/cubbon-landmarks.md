# Cubbon Park: landmarks, statues and sights

The named buildings, statues and sights of Cubbon Park are modelled one by one in
`src/game/districts/cubbon/landmarks.ts` (what each one is and where its look comes from) and
`Landmarks.tsx` (the models). Where each stands, its outline and which way it faces come from the
OpenStreetMap trace (© OpenStreetMap contributors, ODbL). How each looks comes from public
descriptions. Following the project's data rule ("real data, no backfill data ... for any kind of
data that is not available ... keep the note"), everything not taken from a source is listed here.

## Sourced

- Government Museum: neoclassical, two floors, Corinthian columns, arched windows, porticos, sloping eaves (Wikipedia, Government Museum, Bangalore).
- Bangalore Aquarium: octagonal, three storeys (Wikipedia, Bengaluru Aquarium).
- Vikasa Soudha: Neo-Dravidian, eight floors, styled on Vidhana Soudha (Wikipedia, Vikasa Soudha).
- St Mark's Cathedral: English Baroque after St Paul's, London: dome, semi-circular chancel, Roman arches (Wikipedia).
- Meditating Gandhi near Vidhana Soudha: seated, meditating (Business Standard, 2014).
- Nadadevi Bhuvaneshwari: seated bronze before a map of Karnataka, near Vidhana Soudha's west entrance (Deccan Herald).
- Queen Victoria: marble, by Thomas Brock. Edward VII: marble (Wikipedia).
- Storeys: from the map's building:levels tags, at the game's 1.3 m a storey.

## Approximated (APPROX in the code)

- Colours: the museum and gallery red, VITM cream, the post office grey and India Post red, the cathedral cream and grey dome, UB City's granite and blue glass.
- Venkatappa Art Gallery, VITM, the post office, UB City's three crowns, the stadiums' tiers, roofs, solar panels and floodlight masts, the Kanteerava pavilion and the indoor stadium's curved roof: drawn from general knowledge of the buildings, not from a cited page.
- Statue poses and what they hold, for every statue not listed above as sourced. Statues the map leaves unnamed stay plain figures.
- The map of Karnataka behind Nadadevi Bhuvaneshwari is a plain upright slab.
- HAL Marut and LCA Tejas: drawn at about 1:2 (the rest of the map is 1:6) so they still read as aircraft next to a person. Shapes follow each aircraft's published layout; colours, plinths and the Tejas's heading are approximate.
- Peninsular Gneiss: the map gives its outline only; its height and grey and pink banding are approximate.

## Moved from the map's spot

A named statue the map puts inside a building, inside a hand-built model or on a road would not be seen,
so it stands at the nearest open spot instead; `moved` on the statue keeps how far, in game metres
(at 1:6). With the trace of 14 Dec 2026:

- Seshadri Iyer: 1.8 m, out of the State Central Library model to its front.
- Dr B R Ambedkar: 7.1 m, out of Vidhana Soudha's forecourt model.
- Dr Vittal Mallya: 5.7 m, off the road.
- HAL Marut: its pylon is about 8 m from the map's point, the nearest open ground big enough.
