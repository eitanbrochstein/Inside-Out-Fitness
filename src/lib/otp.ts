/** Digits in an emailed sign-in code (otp_length in supabase/config.toml and the dashboard). */
export const CODE_LENGTH = 6

/** Seconds before another code can be sent: the hosted project's minimum gap between emails to one address. */
export const RESEND_SECONDS = 60

/** Digits only, at most six, so a pasted "123 456" or "Code: 123456" still fits. */
export const cleanCode = (raw: string) => raw.replace(/\D/g, '').slice(0, CODE_LENGTH)

const AUTH_ERRORS: Record<string, string> = {
  otp_expired: 'That code is wrong or has expired. Check it, or send a new one.',
  otp_disabled: 'No account uses that email. Check it, or create an account.',
  over_email_send_rate_limit: 'Too many codes sent. Wait a minute, then try again.',
  over_request_rate_limit: 'Too many attempts. Wait a minute, then try again.',
  email_address_invalid: "That email address doesn't look right.",
  // Supabase's built-in mailer only emails members of the Supabase project's team. Custom SMTP ends it.
  email_address_not_authorized: "We can't email a code to that address yet. Please try again later.",
  signup_disabled: "New accounts can't be created right now.",
  invalid_credentials: 'Wrong email or password.',
}

/**
 * Whether this is the App Store review account (VITE_REVIEW_EMAIL), which signs in with a password:
 * Apple's reviewers can't receive an emailed code. Only that address shows the password field.
 */
export function isReviewEmail(address: string, review: string | undefined = import.meta.env.VITE_REVIEW_EMAIL) {
  const want = review?.trim().toLowerCase()
  return !!want && address.trim().toLowerCase() === want
}

/**
 * In local development, where the codes go instead of a real inbox: the local Supabase stack's mail
 * catcher (Mailpit, on the CLI's default port 54324, beside the API on the same host). Null otherwise.
 */
export function localMailUrl(supabaseUrl: string | undefined = import.meta.env.VITE_SUPABASE_URL, dev: boolean = import.meta.env.DEV) {
  if (!dev || !supabaseUrl) return null
  try {
    const url = new URL(supabaseUrl)
    // A hosted project is always https; the local stack is plain http (localhost, or a Mac's LAN IP).
    if (url.protocol !== 'http:') return null
    return `http://${url.hostname}:54324`
  } catch {
    return null
  }
}

/** Plain wording for a supabase-js auth error, chosen by its code. */
export function authErrorMessage(error: { message: string; code?: string; status?: number; name?: string }) {
  // supabase-js reports a request that never reached the server as AuthRetryableFetchError, status 0.
  if (error.name === 'AuthRetryableFetchError' || error.status === 0) {
    return "Can't reach the server. Check your connection and try again."
  }
  return (error.code && AUTH_ERRORS[error.code]) || error.message
}
