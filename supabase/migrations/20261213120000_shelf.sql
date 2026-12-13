-- Readers of Bengaluru — SHELF
-- The books a reader chooses to show when someone walks up to them, imported from a
-- Personal Book Library backup in the browser. Only title, author and state are kept
-- (src/game/shelf.ts); notes, ratings and history never leave the reader's device.
--
-- Safe to re-run.

alter table public.profiles add column if not exists shelf jsonb;

-- an array of at most 30 small objects: {"title": "...", "author": "...", "state": "reading" | "finished" | "want"}
alter table public.profiles drop constraint if exists profiles_shelf_check;
alter table public.profiles add constraint profiles_shelf_check
  check (
    shelf is null
    or (jsonb_typeof(shelf) = 'array' and jsonb_array_length(shelf) between 1 and 30 and pg_column_size(shelf) <= 12000)
  );

-- Members change their own shelf at any time, without re-approval, like their status.
-- The existing "update own profile" policy keeps it to your own row; this only opens the column.
grant update (shelf) on public.profiles to authenticated;

-- Moderation: an admin can clear anyone's shelf.
create or replace function public.admin_clear_shelf(p_user uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'admins only';
  end if;
  update public.profiles set shelf = null where id = p_user;
end $$;

revoke execute on function public.admin_clear_shelf(uuid) from public, anon;
grant execute on function public.admin_clear_shelf(uuid) to authenticated;

-- Admin cheatsheet (SQL editor)
-- Everyone's shelf size:  select name, jsonb_array_length(shelf) from public.profiles where shelf is not null;
-- Clear someone's shelf:  update public.profiles set shelf = null where name = 'THEIR NAME';
