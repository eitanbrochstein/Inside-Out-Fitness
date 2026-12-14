import { MutationCache, QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { NotUploadedError } from './outbox'
import { LockedError } from './supabase'
import { unreachable } from './unreachable'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1 },
    // A refused write fails the same way every time.
    mutations: { retry: (count, error) => !(error instanceof LockedError || error instanceof NotUploadedError) && count < 2 },
  },
  mutationCache: new MutationCache({
    onError: (error, _variables, _context, mutation) => {
      if (error instanceof LockedError) return // expected (a client started the workout); the page says so
      if (mutation.meta?.quiet) return // the caller shows its own message
      if (error instanceof NotUploadedError) {
        toast.error(error.message, { id: 'not-uploaded', description: 'Connect to the internet, let it upload, and try again.' })
        return
      }
      console.error(error)
      toast.error("Couldn't save that change", {
        // Only blame the connection when that's what it was.
        description: unreachable(error) ? 'Check your connection and try again.' : 'The server turned it down. Try again in a little while.',
      })
    },
  }),
})
