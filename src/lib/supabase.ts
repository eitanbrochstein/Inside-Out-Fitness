import { createClient, type Session } from '@supabase/supabase-js'
import type { Database } from './database.types'
import { isNative, nativeAuthStorage } from './native'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !key) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY. Copy .env.example to .env.local.')
}

export const supabase = createClient<Database>(url, key, isNative ? { auth: { storage: nativeAuthStorage } } : {})

/**
 * The sign-in kept on this device, expired or not. getSession reports none when an expired one can't be
 * renewed, which without a connection is always. Gone once signed out.
 */
export async function storedSession(): Promise<Session | null> {
  const key = supabase.auth['storageKey']
  const raw = isNative ? await nativeAuthStorage.getItem(key) : localStorage.getItem(key)
  try {
    const session = JSON.parse(raw ?? 'null') as Session | null
    return session?.user?.id && session.refresh_token ? session : null
  } catch {
    return null
  }
}

/** Unwraps a supabase-js response, throwing its error. */
export function must<T>({ data, error }: { data: T; error: unknown }): T {
  if (error) throw error
  return data
}

/** A write the database turned down: the row isn't the caller's to change, or no longer is. */
export class LockedError extends Error {
  constructor() {
    super('locked')
  }
}

/**
 * Unwraps a write. With `guarded` (a coach editing a client's workout) a refusal becomes a LockedError:
 * a refused insert fails with 42501, while a refused update or delete just matches no rows, so those
 * select their ids for this to count.
 */
export function mustWrite<T>({ data, error }: { data: T; error: { code?: string } | null }, guarded = false): T {
  if (error) throw guarded && error.code === '42501' ? new LockedError() : error
  if (guarded && Array.isArray(data) && data.length === 0) throw new LockedError()
  return data
}
