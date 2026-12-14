'use client'

import { useEffect } from 'react'
import { useDirectory } from './people/directory'
import { autoSync, clearPendingLink, connectLink, pendingLink, takeLinkFromUrl } from './bookLink'
import { useGame } from './store'

/**
 * Keeps a member's shelf in step with their Personal Book Library (src/game/bookLink.ts):
 * finishes a ?bookshelf= link once they're signed in, refreshes on opening the city and on coming back to it.
 */
export function BookLinkSync() {
  useEffect(() => {
    takeLinkFromUrl()
    let lastId: string | null = null
    let toldToSignIn = false

    const check = async () => {
      const { me, userId, loaded } = useDirectory.getState()
      const pending = pendingLink()
      if (pending && loaded && !me && !toldToSignIn) {
        toldToSignIn = true
        useGame
          .getState()
          .showToast(userId ? 'JOIN THE CITY TO SHOW YOUR BOOK SHELF' : 'SIGN IN TO THE CITY TO CONNECT YOUR BOOK SHELF', 'info')
      }
      if (!me) {
        lastId = null
        return
      }
      if (me.id === lastId) return
      lastId = me.id
      if (pending) {
        clearPendingLink()
        const r = await connectLink(pending)
        useGame
          .getState()
          .showToast(r.ok ? `BOOK LIBRARY CONNECTED · ${r.count} BOOKS ON YOUR SHELF` : `COULDN’T CONNECT — ${r.error.toUpperCase()}`, r.ok ? 'good' : 'bad')
        return
      }
      void autoSync(true)
    }

    void check()
    const unsub = useDirectory.subscribe(() => void check())
    const onVisible = () => document.visibilityState === 'visible' && void autoSync()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      unsub()
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])
  return null
}
