# Readers of Bengaluru: every feature

What the game can do, read from the code on `main` on 14 December 2026. For how to try each one, see the [tester guide](TESTER-GUIDE.md).

**How sure we are that each one works on the live site** (https://readers-of-bengaluru.vercel.app):

- **Seen working:** someone has used it on the live site.
- **Being restored:** it was built, then was reported missing on the live site on 14 December after several changes landed together. A fix is under way. Test it again once that fix is live.
- **Not yet checked:** it's in the code and its automated checks pass, but nobody has confirmed it on screen yet.

> **Right now:** on the evening of 14 December the live game was reported to crash after you enter Cubbon Park. Until the fix is live, everything inside the park is unconfirmed, whatever its row says.

## 1. The city

| Feature | What it does | Status |
|---|---|---|
| Title screen | A slow camera orbit over Cubbon Park, with ENTER CUBBON PARK. You arrive invisible: other readers can't see you until you become visible. | Seen working |
| Cubbon Park, traced from the map | Roads, paths, lawns, woods and water, every building outline in the current map trace (764), and walls, fences and gates, placed from OpenStreetMap at 1:6 scale. | Not yet checked |
| Real slopes | The ground follows a real elevation model, about 38 m of fall from north to south. | Not yet checked |
| Buildings | Heights from the map where it has them, varied fronts and roofs, and temples, a mosque, churches and galleries drawn as what they are. | Not yet checked |
| Hand-built landmarks | Vidhana Soudha, the High Court, the State Central Library, the Children's Library, the bandstand, the reading lawn, the book stalls, the bamboo grove and the metro entrances of Dr. B.R. Ambedkar and Cubbon Park stations. | Not yet checked |
| Modelled landmarks | Government Museum, Venkatappa Art Gallery, VITM, the aquarium, Vikasa Soudha, the GPO, St Mark's Cathedral, UB City's towers, Chinnaswamy and both Kanteerava stadiums. | Not yet checked |
| Statues and sights | 18 named statues, each with its own figure, the HAL Marut, the LCA Tejas and the Peninsular Gneiss rock. | Not yet checked |
| Trees and gardens | A dense canopy, mapped trees and tree rows, real bamboo, the rose garden, the nursery, and the Lotus Pond with boats. | Being restored |
| Bal Bhavan toy train | Runs on its mapped track. | Being restored |
| Street furniture | Benches, street lamps, bins, bus stops and gates from the map. | Being restored |
| Signs | Green road-name signs at junctions and cream boards on named buildings, in Kannada and English where the map has both. | Being restored |
| Traffic | Cars, autorickshaws and buses on the mapped roads, buses on real mapped bus routes, one-way streets kept one way, and walkers on the footpaths. | Being restored |
| Two more districts | Koramangala 5th Block and HSR Layout, reached through the portal. | Not yet checked |
| Day and night | Sky, sun, street lights and lit windows follow Bengaluru's real time. | Not yet checked |
| Sound | Generative music, city ambience and interface sounds, with sliders for each in the pause menu. | Not yet checked |
| Phones and tablets | Thumb controls, fewer vehicles and lighter effects, and full screen (or Add to Home Screen on iPhone). | Not yet checked |

Every value the map didn't have, and every look that was a best guess, is listed in [cubbon-buildings.md](cubbon-buildings.md), [cubbon-landmarks.md](cubbon-landmarks.md), [cubbon-signs-and-traffic.md](cubbon-signs-and-traffic.md) and [cubbon-ground-walls-and-furniture.md](cubbon-ground-walls-and-furniture.md). The reading lawn, book stalls, bamboo grove spot and portal are game additions, not map data.

## 2. Getting around

| Feature | Key | What it does | Status |
|---|---|---|---|
| Walk and run | W A S D or arrows, Shift | Move, and run while Shift is held. | Not yet checked |
| Look | Mouse | Turn the camera. | Not yet checked |
| Go to a place | G | A list of meeting points, filtered by READ, MEET, SIGHTS and METRO. Picking one puts you there, facing it. | Being restored |
| Mini map | Z, or click it | The district from above, north up. You are the red arrow, members are green dots, sample readers are grey dots. The bigger map also names the meeting points. | Being restored |
| Portal | Walk into it | Travels to another district, with a title card while it loads. | Not yet checked |
| Library card | B, near a library | Near the State Central Library or the Children's Library: its description, where it is, opening hours, who runs it, sources, and a link to it in the Personal Book Library app. Anything not known says NOT KNOWN YET. | Not yet checked |

## 3. Readers

| Feature | Key | What it does | Status |
|---|---|---|---|
| Readers as characters | | Every reader walks the city with a name plate: name, kind of reader, and the book they're reading now. | Not yet checked |
| Sample readers | | 12 fictional readers walk the city until 8 real readers have joined, then step aside. | Not yet checked |
| Talk | E | Walk up to a reader and open their profile: what they're reading, their last finished book, favourite genres, where they read, links, and ON THEIR SHELF. | Not yet checked |
| Find someone | F | Search readers by name, kind of reader, or a book on their shelf. A guide line leads you to them. | Not yet checked |
| Stop following | X | Stops the guide line. | Not yet checked |

## 4. Joining and your profile

These need an account. The live site is connected to its own Supabase project, and sign-in emails go through Brevo.

| Feature | Key | What it does | Status |
|---|---|---|---|
| Join with an invite | V | I HAVE AN INVITE CODE: enter a `BLR-` code, your email, then your character and profile, and GO LIVE. A sign-in email follows, and you're live as soon as you use it. No review. | Not yet checked end to end |
| Join by applying | V | APPLY TO JOIN: the same profile plus one question, sent to the admin for review. Applications are free. If approved, you go live with 2 invite codes of your own. | Not yet checked |
| Sign-in email | | A six-digit code and a sign-in link, sent through Brevo. No passwords. | Seen working (a code reached a second test account on 14 December) |
| Sign in again | L | For someone who already has an account: email, then the six-digit code. | Not yet checked |
| Character creator | | Pick your character's look. | Not yet checked |
| Your profile | V | Edit your profile after joining. | Not yet checked |
| Status | N | A short line and an emoji over your head, cleared after an hour, four hours, today, this week or a time you pick. | Not yet checked |
| Shelf | V, then SHELF | Import up to 30 books from a Personal Book Library backup file: title, first author, and reading, finished or want to read. Notes, ratings and progress stay on your device. | Not yet checked |
| Invites | I | Each member holds a few invite codes to share. A code you copy or share expires if nobody uses it within 30 days. | Not yet checked |
| Missions | J | FIRST CHAPTER: put your book up, stock your shelf, visit the library, say hi to a reader, cross over, and (bonus) bring a reader. J folds the tracker away. | Not yet checked |
| Connections and chat | C | Send a reader a request with a reason. Once they accept, chat, with messages arriving live. | Not yet checked |
| Live city | | See other readers online and walking in real time. Needs the separate live-city server, which may not be set up yet. | Not yet checked |
| Play here | H | If the game is open in a second tab or device, the first one pauses. H makes it the live one again. | Not yet checked |
| Pause menu | Esc | Resume, profile, status, invites, missions, sign in or out, full screen, sound, controls, and links to My Book Library, the source code and the map's credits. | Not yet checked |
| Mute | M | Turns all sound off or on. | Not yet checked |

## 5. Admin

Open https://readers-of-bengaluru.vercel.app/admin and sign in with an admin account's six-digit email code.

| Feature | What it does | Status |
|---|---|---|
| Applications | TO REVIEW, NOT PAID YET and DECIDED tabs. Accepting puts the profile live and gives the reader their invite codes. | Not yet checked |
| Invites | Make up to 200 `BLR-` codes at a time with an optional FOR label, copy a code or its link, export a CSV, see who joined with each, and revoke a code. These admin codes don't expire until used or revoked. | Not yet checked |
| Reports | Review reports about readers. | Not yet checked |

The REFUND FAILED tab only matters for paid applications, which are switched off.

## 6. Not in the game yet

- Bus route numbers aren't shown on the buses.
- Events, reading circles and voice aren't part of the open code this game is built on.
- The in-game CONTROLS list in the pause menu leaves out G (go to a place), Z (map), B (library card), X (stop following) and H (play here).
- The invite box doesn't recognise a six-digit sign-in code typed into it by mistake.
- "Readers of Bengaluru" is a working name.
