-- Readers of Bengaluru — BOOK LIBRARY LINK
-- A member's link to their shelf in the Personal Book Library app
-- (https://github.com/webobite/personal-book-library, get_public_shelf in its own database).
-- With it, the city refreshes profiles.shelf from their library whenever they open the city
-- (src/game/bookLink.ts), so nobody has to export and import backup files.
--
-- The link's code is private to its owner: it isn't on profiles, which visitors can read.
-- Deleting the account deletes the link. Safe to re-run.

create table if not exists public.book_links (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  shelf_code text not null check (shelf_code ~ '^[0-9a-f]{32}$'),
  synced_at  timestamptz,
  created_at timestamptz not null default now()
);

alter table public.book_links enable row level security;
alter table public.book_links force row level security;

drop policy if exists "own book link" on public.book_links;
create policy "own book link" on public.book_links
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.book_links from anon, authenticated;
grant select, insert, update, delete on public.book_links to authenticated;
grant all on public.book_links to service_role;

-- Admin cheatsheet (SQL editor)
-- How many members link their library:  select count(*) from public.book_links;
-- Unlink someone (their shelf stays until they or an admin clear it):
--   delete from public.book_links where user_id = (select id from public.profiles where name = 'THEIR NAME');
