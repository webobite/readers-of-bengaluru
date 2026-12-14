# Connected to the Personal Book Library

Readers of Bengaluru and the [Personal Book Library](https://webobite.github.io/personal-book-library/) share one look and
one libraries dataset. Each keeps its own accounts in its own Supabase project (both have a `profiles` table, so they can't
share one database as they are). They connect in four ways:

| What | How it works | Where in the code |
|---|---|---|
| **Your shelf follows your library** | In the book app's Account page, "Show my shelf in the city" turns on a private shelf link. Open it here while signed in (or paste it in YOU → BOOK LIBRARY). The city keeps the link's code in `book_links` (only you can read it) and refreshes your profile's shelf from the book app each time you open the city, at most every 10 minutes, and on "Sync now". Disconnecting keeps the last shelf until you take it down. | `src/game/bookLink.ts`, `src/game/BookLinkSync.tsx`, `src/game/hud/Shelf.tsx`, `supabase/migrations/20261214140000_book_link.sql` |
| **What readers say about a library** | A library card's details show the three newest comments from that library's page in the book app, and link there to join in. | `src/lib/bookApp.ts`, `src/game/hud/LibraryCard.tsx` |
| **The same libraries data** | The "sync libraries" workflow copies the book app's `public/data/bengaluru-libraries.json` every Monday (or by hand from the Actions tab), runs the tests, and commits it to main if it changed. | `.github/workflows/sync-libraries.yml`, `scripts/sync-libraries.mjs` |
| **Links both ways** | The pause menu and YOU panel link to the book app; the book app's library pages link back here, and its two libraries you can walk into say how to find them (G, then READ). | `src/lib/site.ts`; in the book app `src/lib/readers.ts` |

Only titles, first authors and reading / finished / want to read ever come across. Notes, ratings, progress, dates and covers
stay in the book app. A backup file can still be imported by hand when no link is connected.

## Setting it up (owner, once)

1. **This project's Supabase → SQL Editor:** run `supabase/migrations/20261214140000_book_link.sql` (new projects get it from
   `supabase/schema.sql`).
2. **The book library's Supabase → SQL Editor:** run its `supabase/migrations/20261214000300_readers_shelf.sql`.
3. Nothing else: the city reads the book app's public address and publishable key from `src/lib/bookApp.ts`. If the book app
   moves to another Supabase project, change those two lines.
