import { createContext, use, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { openOutbox, watchConnection } from '@/data/workoutQueue'
import { queryClient } from '@/lib/queryClient'
import { storedSession, supabase } from '@/lib/supabase'

interface AuthState {
  session: Session | null
  loading: boolean
}

const AuthContext = createContext<AuthState>({ session: null, loading: true })

/** How long opening the app waits for an expired sign-in to renew before going ahead with the one it has. */
const RENEW_WAIT_MS = 3000

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, loading: true })

  useEffect(() => {
    let settled = false
    const show = (session: Session | null) => {
      settled = true
      // First, so the pages below find their unsaved edits.
      openOutbox(session?.user.id ?? null)
      setState({ session, loading: false })
    }
    // Without a connection an expired sign-in can't renew, and Supabase then reports none at all. It's
    // still good once there's a connection, so the app opens with it and shows what's on the device.
    const keepStored = async () => {
      const stored = await storedSession()
      if (!settled && stored) show(stored)
    }
    const timer = window.setTimeout(keepStored, RENEW_WAIT_MS)
    void supabase.auth.getSession().then(async ({ data, error }) => {
      if (data.session) show(data.session)
      else if (error) await keepStored()
      if (!settled) show(null)
    })
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // The first one repeats getSession above.
      if (event === 'INITIAL_SESSION') return
      if (event === 'SIGNED_OUT') queryClient.clear()
      show(session)
    })
    const unwatch = watchConnection()
    return () => {
      settled = true
      window.clearTimeout(timer)
      data.subscription.unsubscribe()
      unwatch()
    }
  }, [])

  return <AuthContext value={state}>{children}</AuthContext>
}

export const useAuth = () => use(AuthContext)

/** The signed-in user's id. Only call below <RequireAuth>. */
export function useUserId() {
  const { session } = useAuth()
  if (!session) throw new Error('useUserId called outside an authenticated route')
  return session.user.id
}
