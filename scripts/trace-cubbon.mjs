// Traces Cubbon Park and its surroundings from OpenStreetMap into src/data/cubbon-osm.json,
// so the game can place every building, road, path and landmark where it really is
// (src/game/districts/cubbon/trace.ts turns this file into game shapes).
//
//   node scripts/trace-cubbon.mjs
//
// Runs in the "Trace Cubbon Park map" GitHub Actions workflow, because OpenStreetMap's
// servers can't be reached from every machine. Data © OpenStreetMap contributors, ODbL:
// keep the attribution that the file carries.
import { writeFile } from 'node:fs/promises'

const OUT = new URL('../src/data/cubbon-osm.json', import.meta.url)
/** south, west, north, east: the park, Vidhana Soudha, the High Court and Minsk Square. */
const BBOX = [12.968, 77.586, 12.984, 77.601]
const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter']

const b = BBOX.join(',')
const QUERY = `[out:json][timeout:120];
(
  way["building"](${b}); relation["building"](${b});
  way["highway"](${b});
  way["leisure"](${b}); relation["leisure"](${b});
  way["landuse"](${b}); way["natural"](${b}); way["amenity"](${b}); way["tourism"](${b}); way["historic"](${b});
  node["historic"](${b}); node["tourism"](${b}); node["railway"="subway_entrance"](${b});
  node["amenity"~"^(fountain|library|place_of_worship|toilets)$"](${b});
  node["natural"="tree"](${b});
  way["barrier"](${b}); node["barrier"~"^(gate|lift_gate|entrance|turnstile)$"](${b}); node["entrance"](${b});
  way["building:part"](${b}); relation["building:part"](${b});
  way["railway"](${b}); way["man_made"](${b}); node["man_made"](${b}); way["waterway"](${b});
  node["highway"~"^(street_lamp|bus_stop|traffic_signals|crossing)$"](${b});
  node["amenity"~"^(bench|waste_basket|drinking_water|shelter|bicycle_parking|parking_entrance)$"](${b});
  node["leisure"](${b}); node["natural"~"^(rock|stone|peak)$"](${b});
);
out geom;`

/** Tags the game reads; everything else is dropped to keep the file small. */
const KEEP = ['name', 'species', 'denotation', 'name:en', 'name:kn', 'building', 'building:levels', 'height', 'highway', 'leisure', 'landuse', 'natural', 'amenity', 'tourism', 'historic', 'railway', 'water', 'ref', 'area', 'barrier', 'entrance', 'building:part', 'building:colour', 'building:material', 'building:min_level', 'min_height', 'roof:shape', 'roof:colour', 'roof:levels', 'roof:height', 'roof:direction', 'roof:orientation', 'religion', 'denomination', 'man_made', 'waterway', 'access', 'lamp_type', 'shelter', 'route_ref', 'crossing', 'gauge', 'service', 'ele', 'material', 'oneway', 'lanes', 'junction']

async function overpass(query = QUERY) {
  const errors = []
  for (const url of SERVERS) {
    try {
      const res = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: query }), headers: { 'User-Agent': 'readers-of-bengaluru map trace' } })
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
      return await res.json()
    } catch (e) {
      errors.push(`${url}: ${e.message}`)
    }
  }
  throw new Error(`Every OpenStreetMap server failed:\n${errors.join('\n')}`)
}

const r6 = (v) => Math.round(v * 1e6) / 1e6
const pts = (g) => (g ?? []).filter(Boolean).map((p) => [r6(p.lat), r6(p.lon)])

/** An outline can be split over several ways: join pieces that share an end into closed rings. */
function stitch(parts) {
  const same = (a, b) => a[0] === b[0] && a[1] === b[1]
  const open = parts.filter((p) => p.length > 1).map((p) => [...p])
  const rings = []
  while (open.length) {
    let ring = open.shift()
    let grew = true
    while (!same(ring[0], ring[ring.length - 1]) && grew) {
      grew = false
      for (let i = 0; i < open.length; i++) {
        const p = open[i]
        const end = ring[ring.length - 1]
        if (same(end, p[0])) ring = ring.concat(p.slice(1))
        else if (same(end, p[p.length - 1])) ring = ring.concat([...p].reverse().slice(1))
        else continue
        open.splice(i, 1)
        grew = true
        break
      }
    }
    if (same(ring[0], ring[ring.length - 1])) rings.push(ring)
  }
  return rings
}

function trim(el) {
  const tags = Object.fromEntries(Object.entries(el.tags ?? {}).filter(([k]) => KEEP.includes(k)))
  if (el.type === 'node') return { type: 'node', id: el.id, tags, at: [r6(el.lat), r6(el.lon)] }
  // relations need "out geom" (not "out tags geom"), or Overpass leaves their members out
  if (el.type === 'way') return { type: 'way', id: el.id, tags, geometry: pts(el.geometry) }
  // a relation (a park or a building with a courtyard): keep its outer rings
  const outer = (el.members ?? []).filter((m) => m.type === 'way' && (m.role === 'outer' || m.role === '') && m.geometry).map((m) => pts(m.geometry))
  return { type: 'relation', id: el.id, tags, rings: stitch(outer) }
}

/** Bus routes that run through the map: each one's number, name and which traced roads it uses. */
async function busRoutes(roadIds) {
  try {
    const data = await overpass(`[out:json][timeout:60];relation["route"="bus"](${b});out body;`)
    return data.elements
      .map((r) => ({
        id: r.id,
        ref: r.tags?.ref ?? null,
        name: r.tags?.name ?? null,
        ways: (r.members ?? []).filter((m) => m.type === 'way' && roadIds.has(m.ref)).map((m) => m.ref),
      }))
      .filter((r) => r.ways.length)
      .sort((x, y) => x.id - y.id)
  } catch (e) {
    console.warn(`No bus routes this time: ${e.message}`)
    return []
  }
}

const data = await overpass()
const elements = data.elements.map(trim).sort((a, b) => a.id - b.id)
const routes = await busRoutes(new Set(elements.filter((e) => e.type === 'way' && e.tags.highway).map((e) => e.id)))
const out = {
  generatedAt: new Date().toISOString(),
  source: 'OpenStreetMap via the Overpass API',
  attribution: '© OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright)',
  bbox: BBOX,
  elements,
  busRoutes: routes,
}
await writeFile(OUT, JSON.stringify(out) + '\n')
const count = (f) => elements.filter(f).length
console.log(`Wrote ${elements.length} map features to src/data/cubbon-osm.json: ${count((e) => e.tags.building)} buildings, ${count((e) => e.tags.highway)} roads and paths, ${count((e) => e.type === 'node' && e.tags.natural !== 'tree')} points, ${count((e) => e.tags.natural === 'tree')} trees, ${count((e) => e.type === 'relation' && e.rings.length)} of ${count((e) => e.type === 'relation')} relations with outlines, ${routes.length} bus routes.`)
