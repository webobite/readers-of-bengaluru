// The companion Personal Book Library app (https://github.com/webobite/personal-book-library):
// its site, and the two public things the city reads from its database. Both are open to anyone
// by design there: a shelf by its link's code, and the comments on its library pages.
//
// The key below is that project's publishable (anon) key, the same one its public site ships;
// row-level security in that project guards everything else. It is not a secret.

export const BOOK_APP_SUPABASE_URL = 'https://yqybbieguhowytkxodft.supabase.co'
export const BOOK_APP_PUBLISHABLE_KEY = 'sb_publishable_YbQMmpdlVPoixc8usfpFbg_aymOTTcr'

const headers = { apikey: BOOK_APP_PUBLISHABLE_KEY, 'Content-Type': 'application/json' }

export type PublicShelf = { ownerName: string; updatedAt: string | null; books: unknown[] }

/**
 * A shelf by its link's code: null when the link is off or wrong.
 * Throws when the book app can't be reached, so a failed refresh never empties a shelf.
 */
export async function fetchPublicShelf(code: string): Promise<PublicShelf | null> {
  const res = await fetch(`${BOOK_APP_SUPABASE_URL}/rest/v1/rpc/get_public_shelf`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ p_code: code }),
    cache: 'no-store',
  })
  if (res.status === 404) throw new Error('The book library isn’t set up for shelf links yet.')
  if (!res.ok) throw new Error(`The book library didn’t answer (${res.status}).`)
  const data = (await res.json()) as PublicShelf | null
  if (!data || typeof data !== 'object' || !Array.isArray(data.books)) return null
  return data
}

export type LibraryComment = { name: string; body: string; at: string }

/** The newest comments on a library's page in the book app (public there). Empty when there are none or it can't be reached. */
export async function fetchLibraryComments(libraryId: string, limit = 3): Promise<LibraryComment[]> {
  const q = new URLSearchParams({
    select: 'display_name,body,created_at',
    library_id: `eq.${libraryId}`,
    order: 'created_at.desc',
    limit: String(limit),
  })
  try {
    const res = await fetch(`${BOOK_APP_SUPABASE_URL}/rest/v1/library_comments?${q}`, { headers })
    if (!res.ok) return []
    const rows = (await res.json()) as { display_name?: unknown; body?: unknown; created_at?: unknown }[]
    if (!Array.isArray(rows)) return []
    return rows
      .filter((r) => typeof r.body === 'string' && typeof r.display_name === 'string')
      .map((r) => ({ name: r.display_name as string, body: (r.body as string).slice(0, 400), at: String(r.created_at ?? '') }))
  } catch {
    return []
  }
}
