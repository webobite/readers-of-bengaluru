// BOOK LIBRARY LINK — keeps a member's shelf in step with their Personal Book Library.
//
// The book app gives each member a private shelf link (its Account page → Readers of Bengaluru).
// The city keeps the link's code in book_links (supabase/migrations/20261214140000_book_link.sql)
// and, whenever the member opens the city, reads the shelf through it and saves it to profiles.shelf,
// which is what other readers see. A failed read never empties a shelf.

import { create } from 'zustand'
import { supabase } from '@/lib/supabase'
import { fetchPublicShelf } from '@/lib/bookApp'
import { refreshDirectory, useDirectory } from './people/directory'
import { cleanShelf, parseShelfCode, sameShelf } from './shelf'

type LinkState = {
  /** undefined: not looked yet; null: no link. */
  code: string | null | undefined
  syncedAt: string | null
  busy: boolean
  error: string | null
}

export const useBookLink = create<LinkState>(() => ({ code: undefined, syncedAt: null, busy: false, error: null }))

/** A link that arrived as ?bookshelf=… before its owner had signed in. */
const PENDING_KEY = 'rob-pending-bookshelf'
/** Refresh at most this often on its own (opening the city, coming back to the tab). */
const AUTO_EVERY_MS = 10 * 60 * 1000
let lastAuto = 0

const notSetUp = (code?: string) => code === 'PGRST205' || code === '42P01' || code === 'PGRST204' || code === '42703'

/** Loads the signed-in member's link code. */
export async function loadLink(): Promise<string | null> {
  const { userId } = useDirectory.getState()
  if (!supabase || !userId) {
    useBookLink.setState({ code: null, syncedAt: null })
    return null
  }
  const { data, error } = await supabase.from('book_links').select('shelf_code,synced_at').eq('user_id', userId).maybeSingle()
  if (error) {
    useBookLink.setState({ code: null, error: notSetUp(error.code) ? null : error.message })
    return null
  }
  const row = data as { shelf_code: string; synced_at: string | null } | null
  useBookLink.setState({ code: row?.shelf_code ?? null, syncedAt: row?.synced_at ?? null })
  return row?.shelf_code ?? null
}

type Result = { ok: true; count: number; changed: boolean } | { ok: false; error: string }

/** Reads the shelf through the link and saves it to the member's profile if it changed. */
export async function syncShelf(code: string): Promise<Result> {
  const { me, userId } = useDirectory.getState()
  if (!supabase || !me || !userId) return { ok: false, error: 'Sign in to the city to show your shelf.' }
  let pub
  try {
    pub = await fetchPublicShelf(code)
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Couldn’t reach the book library.' }
  }
  if (!pub) return { ok: false, error: 'That shelf link is turned off or wrong. Turn it on again in the book library’s Account page.' }
  const shelf = cleanShelf(pub.books)
  const changed = !sameShelf(shelf, cleanShelf(me.shelf))
  if (changed) {
    const { error } = await supabase.from('profiles').update({ shelf: shelf ?? null }).eq('id', me.id)
    if (error) return { ok: false, error: notSetUp(error.code) ? 'Shelves aren’t set up on the server yet.' : error.message }
    await refreshDirectory()
  }
  const syncedAt = new Date().toISOString()
  await supabase.from('book_links').update({ synced_at: syncedAt }).eq('user_id', userId)
  useBookLink.setState({ syncedAt })
  return { ok: true, count: shelf?.length ?? 0, changed }
}

/** Saves a link (a pasted link or code) and fills the shelf from it. */
export async function connectLink(input: string): Promise<Result> {
  const code = parseShelfCode(input)
  if (!code) return { ok: false, error: 'Paste the shelf link from the book library’s Account page.' }
  const { me, userId } = useDirectory.getState()
  if (!supabase || !me || !userId) return { ok: false, error: 'Sign in to the city to show your shelf.' }
  useBookLink.setState({ busy: true, error: null })
  try {
    // check it works before keeping it
    const pub = await fetchPublicShelf(code)
    if (!pub) return { ok: false, error: 'That shelf link is turned off or wrong. Turn it on again in the book library’s Account page.' }
    const { error } = await supabase.from('book_links').upsert({ user_id: userId, shelf_code: code })
    if (error) return { ok: false, error: notSetUp(error.code) ? 'Book library links aren’t set up on the server yet.' : error.message }
    useBookLink.setState({ code })
    return await syncShelf(code)
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Couldn’t connect your book library.' }
  } finally {
    useBookLink.setState({ busy: false })
  }
}

/** Forgets the link. The shelf stays as it was last synced until the member takes it down. */
export async function disconnectLink(): Promise<Result> {
  const { userId } = useDirectory.getState()
  if (!supabase || !userId) return { ok: false, error: 'Sign in first.' }
  const { error } = await supabase.from('book_links').delete().eq('user_id', userId)
  if (error) return { ok: false, error: error.message }
  useBookLink.setState({ code: null, syncedAt: null })
  return { ok: true, count: 0, changed: false }
}

/** Opening the city (or coming back to it): refresh the shelf if the member has a link. Quiet on failure. */
export async function autoSync(force = false) {
  const { me } = useDirectory.getState()
  if (!me) return
  if (!force && Date.now() - lastAuto < AUTO_EVERY_MS) return
  lastAuto = Date.now()
  const code = await loadLink()
  if (!code) return
  const r = await syncShelf(code)
  useBookLink.setState({ error: r.ok ? null : r.error })
}

/** Takes ?bookshelf=CODE off the address and keeps it until its owner is signed in. */
export function takeLinkFromUrl() {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  const raw = url.searchParams.get('bookshelf')
  if (raw === null) return
  url.searchParams.delete('bookshelf')
  window.history.replaceState(null, '', url)
  const code = parseShelfCode(raw)
  if (!code) return
  try {
    localStorage.setItem(PENDING_KEY, code)
  } catch {
    /* private mode: the link can still be pasted in the YOU panel */
  }
}

/** A link waiting for its owner to sign in, if any. */
export function pendingLink(): string | null {
  try {
    return localStorage.getItem(PENDING_KEY)
  } catch {
    return null
  }
}

export function clearPendingLink() {
  try {
    localStorage.removeItem(PENDING_KEY)
  } catch {
    /* nothing kept */
  }
}
