// Postgres and PostgREST codes that say "not now" rather than "no": connection trouble, out of resources,
// shutting down, a lock or deadlock, or an expired sign-in.
const NOT_NOW = /^(08|40|53|55|57|PGRST00|PGRST30)/

/**
 * Whether a request failed on its way (no connection, a gateway error page, a server restarting), so the
 * same request may work later. False when the database looked at it and said no, which a better
 * connection won't change.
 */
export function unreachable(error: unknown): boolean {
  const { code, message = '' } = (error ?? {}) as { code?: unknown; message?: string }
  // Anything the database turned down carries a code. supabase-js reports a failed fetch with an empty one.
  if (typeof code === 'string' && code) return NOT_NOW.test(code)
  // A thrown Error without one is a failed fetch, worded differently by each browser, or a bug of ours.
  if (error instanceof Error) return error.name === 'AuthRetryableFetchError' || /fetch|network|load failed|connection/i.test(message)
  return true
}
