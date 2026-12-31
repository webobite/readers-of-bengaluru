# Readers of Bengaluru

A walkable 3D Bengaluru where every character is a real reader. Walk up to someone, see what they're reading, and talk books. Everyone starts in **Cubbon Park**, traced from the real map, with Vidhana Soudha, the State Central Library, the metro stations, the museums and the park's woods and lawns.

**Live (early testing):** https://readers-of-bengaluru.vercel.app

![The title screen: Cubbon Park from above at dusk, with Vidhana Soudha, the High Court and the park's trees, and ENTER CUBBON PARK](docs/screenshot-cubbon-title.jpg)

> **Status, 14 December 2026:** early testing with invited readers. "Readers of Bengaluru" is a working name. On the evening of 14 December the live game was reported to crash after you enter Cubbon Park, so traffic, scenery and the Go to a place list don't show; a fix is under way. See [Known issues](docs/TESTER-GUIDE.md#known-issues-right-now).

## For testers

- **[Tester guide](docs/TESTER-GUIDE.md):** how to get in, the two kinds of code, every control, a checklist of things to try, and how to report a problem.
- **[Every feature](docs/FEATURES.md):** what the game can do, and which parts have been seen working on the live site.

The one thing people mix up: an **invite code** looks like `BLR-7HQ2KD` and comes from a person, once. A **sign-in code** is six digits and comes by email each time you sign in. They go in different boxes. The [tester guide](docs/TESTER-GUIDE.md#two-kinds-of-code) explains both.

## What's in it

A short version of [docs/FEATURES.md](docs/FEATURES.md):

- **Cubbon Park from the map.** Roads, paths, lawns, woods, water, buildings, walls, gates and street furniture traced from OpenStreetMap at 1:6 scale, on real slopes from an elevation model. Landmarks are modelled as what they are: Vidhana Soudha, the High Court, the State Central Library, the Government Museum, St Mark's Cathedral, UB City, the stadiums, 18 named statues, the HAL Marut, the LCA Tejas and the Peninsular Gneiss rock.
- **Street life.** Cars, autorickshaws and buses on the mapped roads and bus routes, walkers on the footpaths, the Bal Bhavan toy train, and road signs in Kannada and English.
- **Two more districts** through the portal: Koramangala 5th Block and HSR Layout.
- **Getting around.** Go to a place (G) jumps you to a meeting point; the corner mini map (Z) shows where you and other readers are.
- **Readers.** Name plates show what each person is reading. Walk up (E) to see their profile and shelf; find anyone by name or by a book on their shelf (F).
- **Joining.** Join with an invite code, or apply and wait for review. Sign in with a six-digit code from email (no passwords). Make a character, write your reader profile, set a status, import your shelf from the [Personal Book Library](https://webobite.github.io/personal-book-library/), and share your own invite codes.
- **Connect and chat** with other readers, live.
- **Library cards (B)** near the State Central Library and the Children's Library.
- **Missions:** FIRST CHAPTER, five reading missions for new readers.
- **Day and night** on Bengaluru's real clock, generative music and ambience, and phone controls.
- **Admin** at `/admin`: review applications, make invite codes, handle reports.

## Run it on your own computer

You need [Node.js](https://nodejs.org) **22** with npm, and [Git](https://git-scm.com).

```bash
git clone https://github.com/webobite/readers-of-bengaluru.git
cd readers-of-bengaluru
npm install
npm run dev
```

Open http://localhost:3000 and press **ENTER CUBBON PARK**. With no configuration, the city runs as a guest walk-through with the sample readers. Joining, profiles, invites and chat need a Supabase project (below).

**Handy address flags:** `?time=09:00` sets the clock (try `?time=19:30` for night) · `?debug` shows renderer stats · `?invite=BLR-XXXXXX` opens the join screen with that invite code filled in.

### Environment

```bash
cp .env.example .env.local
```

| Variable | What it's for | Required |
|---|---|---|
| `SUPABASE_URL` | Your Supabase project URL | For accounts |
| `SUPABASE_PUBLISHABLE_KEY` | Public key, safe in the browser (row-level security guards the data) | For accounts |
| `SUPABASE_SECRET_KEY` | Server-only key for API routes. **Never commit it or expose it to the browser** | For accounts |
| `CRON_SECRET` | Protects the unread-message reminder route `/api/cron/chat-digest` | Optional |
| `NEXT_PUBLIC_REALTIME_URL` | Address of the live-city server (`http://localhost:8787` locally) | Optional |

`.env.local` is git-ignored. Never commit real keys.

### Database, email and hosting

- **Database:** create a Supabase project, then paste the whole of [`supabase/schema.sql`](supabase/schema.sql) into its SQL Editor and run it once. It creates every table, privacy rule and function, shelves included. (With the Supabase CLI, `supabase db push` runs the same steps from `supabase/migrations/`.)
- **First admin, Vercel and the live-city server:** step by step in [docs/GO-LIVE.md](docs/GO-LIVE.md).
- **Sign-in emails:** Supabase's built-in sender only reaches your own team. [docs/EMAIL-SENDER.md](docs/EMAIL-SENDER.md) sets up a free Brevo sender and the email templates in `supabase/templates/` that show the six-digit code.

### The live city (optional)

Seeing other readers walk in real time needs a small Cloudflare Workers server in `realtime/`:

```bash
npm --prefix realtime install
npm run rt:dev          # serves it at http://localhost:8787
```

Set `NEXT_PUBLIC_REALTIME_URL=http://localhost:8787` in `.env.local` and restart `npm run dev`. Deploying it is step 3 of [docs/GO-LIVE.md](docs/GO-LIVE.md).

### Tests and production build

```bash
npm test                 # unit tests (vitest)
npx tsc --noEmit -p .    # type-check
npm run build            # production build
npm start                # serve the production build at http://localhost:3000
```

GitHub Actions runs the same checks on every push and pull request to `main` (`.github/workflows/checks.yml`).

### Refreshing the Cubbon Park map

The park comes from `src/data/cubbon-osm.json`, made from OpenStreetMap by the **Trace Cubbon Park map** workflow (`.github/workflows/trace-cubbon.yml`, run by hand from the Actions tab). It commits a fresh trace to the branch it runs on. What the map didn't have, and every look that was approximated, is listed in:

- [docs/cubbon-buildings.md](docs/cubbon-buildings.md)
- [docs/cubbon-landmarks.md](docs/cubbon-landmarks.md)
- [docs/cubbon-ground-walls-and-furniture.md](docs/cubbon-ground-walls-and-furniture.md)
- [docs/cubbon-signs-and-traffic.md](docs/cubbon-signs-and-traffic.md)

## Documentation

| | |
|---|---|
| [docs/TESTER-GUIDE.md](docs/TESTER-GUIDE.md) | How to get in and what to test |
| [docs/FEATURES.md](docs/FEATURES.md) | Every feature, and how sure we are that it works |
| [docs/GO-LIVE.md](docs/GO-LIVE.md) | The owner's Supabase, Vercel and Cloudflare steps |
| [docs/EMAIL-SENDER.md](docs/EMAIL-SENDER.md) | Sign-in emails through Brevo |
| [ARCHITECTURE.md](ARCHITECTURE.md) | How the code is put together (from People of City) |
| [CUSTOMIZATION.md](CUSTOMIZATION.md) | Where each city setting lives (from People of City) |
| [design.md](design.md) · [sounddesign.md](sounddesign.md) | The art and sound direction (from People of City) |

## Look and data

Readers of Bengaluru shares the [Personal Book Library](https://github.com/webobite/personal-book-library)'s "reading room" theme: warm paper, ink and one laterite red, Newsreader and Instrument Sans, light or dark with the system. The two are meant to read as one product.

The database columns keep the foundation's names (`role`, `company`, `building`, `previously`, `skills`, `open_to_work`); only the labels changed. The sample readers in `src/game/people/profiles.ts` are fictional, and step aside once 8 real readers have joined.

## Credits and licence

**Built on [People of City](https://github.com/peopleofcity/peopleofcity)**, the open foundation behind People of Bengaluru, by Shai Krish and Aaqif Shafi. This is an independent project and is not affiliated with or endorsed by People of City or People of Bengaluru. Forked from the foundation at commit `1ec143b` (23 November 2026), via the public copy at https://github.com/sureshkrishnan-ai/people-of-shrewsbury.

Map data © OpenStreetMap contributors, under the [Open Database License](https://www.openstreetmap.org/copyright). Ground heights come from the Copernicus GLO-30 elevation model (details in [docs/cubbon-ground-walls-and-furniture.md](docs/cubbon-ground-walls-and-furniture.md)).

Licence: [GNU AGPL-3.0](LICENSE), the same as the foundation. If you run a modified version for others, including as a website, publish its source under the same licence. The pause menu links to the source.

Companion app: [Personal Book Library](https://github.com/webobite/personal-book-library) (MIT), a separate project whose backups the game can import as a shelf.

## Working with Claude

This repo follows five Claude Code habits: Opus plans and Sonnet builds, explanations come as HTML animations, verifiers come first, and every pull request gets a second-agent review. The rules are in [claude.md](claude.md) and explained in [docs/claude-habits.md](docs/claude-habits.md). Run `./verify.sh` before calling any change done.
