// The public face of the site: its address, name and what search engines may do with it.
// Server-side only where it matters (VERCEL_ENV isn't sent to the browser).

/** The one address search engines should know. Every other host (dev, previews, *.vercel.app) is noindex. */
export const SITE_URL = 'https://readers-of-bengaluru.vercel.app'

/** The review queue lives on its own subdomain (src/proxy.ts): production, dev (staging data), and local (admin.localhost). */
export const ADMIN_HOSTS = ['admin.localhost']

/** The game this page belongs to (browser only): admin.x → x, dev.admin.x → dev.x (same scheme and port), else this origin. */
export function gameOrigin() {
  const { hostname: h, protocol, port } = window.location
  if (!ADMIN_HOSTS.includes(h)) return window.location.origin
  return `${protocol}//${h.replace(/^(dev\.)?admin\./, '$1')}${port ? `:${port}` : ''}`
}

/**
 * The public sites' hosts, where /admin doesn't exist. Empty until the site has its own domain with an
 * admin subdomain: until then /admin on the .vercel.app address is the only way in to the admin page.
 * Its data is guarded in the database (is_admin()), so leaving the address open exposes nothing.
 */
export const PUBLIC_HOSTS: string[] = []

export const SITE_NAME = 'Readers of Bengaluru'

/** Where anyone using the site can get its source, as the AGPL-3.0 asks (shown in the pause menu). */
export const SOURCE_URL = 'https://github.com/webobite/readers-of-bengaluru'

/** The open foundation this city is built on. */
/** The companion book library app, which shares this app's look and its libraries data. */
export const BOOK_APP_URL = 'https://webobite.github.io/personal-book-library/'

export const FOUNDATION_URL = 'https://github.com/peopleofcity/peopleofcity'

export const SITE_TITLE = 'Readers of Bengaluru — walk the city, meet its readers'

export const SITE_DESCRIPTION =
  'A stylised 3D Bengaluru you can walk through. Every character is a real reader: find them in the city, see what they’re reading, and talk books. Built on People of City.'

/** Google Analytics 4 measurement ID, e.g. 'G-XXXXXXXXXX'. Empty: no analytics. Loads only on production (see ANALYTICS_ON). */
export const GA_ID = ''

/**
 * True only on the Vercel production deployment (see SITE_URL). Dev, previews and local
 * are never indexed and never send analytics. Read at build time; Vercel sets VERCEL_ENV itself.
 */
export const IS_PRODUCTION = process.env.VERCEL_ENV === 'production'

export const ANALYTICS_ON = IS_PRODUCTION && !!GA_ID

/** The book app's Account page, where a member turns on the shelf link the city reads. */
export const BOOK_APP_ACCOUNT_URL = `${BOOK_APP_URL}#/account`
