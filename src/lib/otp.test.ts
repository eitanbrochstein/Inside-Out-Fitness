import { expect, test } from 'vitest'
import { authErrorMessage, cleanCode, isReviewEmail, localMailUrl } from './otp'

test('isReviewEmail matches only the configured review address', () => {
  expect(isReviewEmail('review@example.com', 'review@example.com')).toBe(true)
  expect(isReviewEmail('  Review@Example.com ', 'review@example.com ')).toBe(true)
  expect(isReviewEmail('someone@example.com', 'review@example.com')).toBe(false)
  expect(isReviewEmail('review@example.com.au', 'review@example.com')).toBe(false)
  // Not configured: nobody gets a password field, including an empty email.
  expect(isReviewEmail('review@example.com', undefined)).toBe(false)
  expect(isReviewEmail('', '')).toBe(false)
  expect(isReviewEmail('', '  ')).toBe(false)
})

test('authErrorMessage words a wrong password plainly', () => {
  expect(authErrorMessage({ message: 'Invalid login credentials', code: 'invalid_credentials', status: 400 })).toBe('Wrong email or password.')
})

test('cleanCode keeps up to six digits', () => {
  expect(cleanCode('123456')).toBe('123456')
  expect(cleanCode('123 456')).toBe('123456')
  expect(cleanCode('Code: 123-456')).toBe('123456')
  expect(cleanCode('1234567')).toBe('123456')
  expect(cleanCode('12a')).toBe('12')
  expect(cleanCode('')).toBe('')
})

test('authErrorMessage words known codes plainly', () => {
  expect(authErrorMessage({ message: 'Token has expired or is invalid', code: 'otp_expired', status: 403 })).toMatch(/wrong or has expired/)
  expect(authErrorMessage({ message: 'Signups not allowed for otp', code: 'otp_disabled', status: 422 })).toMatch(/No account uses that email/)
  expect(authErrorMessage({ message: 'email rate limit exceeded', code: 'over_email_send_rate_limit', status: 429 })).toMatch(/Too many codes/)
  expect(
    authErrorMessage({
      message: 'Email address "someone@yahoo.com" cannot be used as it is not authorized',
      code: 'email_address_not_authorized',
      status: 400,
    }),
  ).toMatch(/can't email a code to that address/)
})

test('localMailUrl points at Mailpit only for a local stack in development', () => {
  expect(localMailUrl('http://127.0.0.1:54321', true)).toBe('http://127.0.0.1:54324')
  expect(localMailUrl('http://localhost:54321', true)).toBe('http://localhost:54324')
  // A phone on the same Wi-Fi reaches the Mac by its LAN address.
  expect(localMailUrl('http://192.168.1.20:54321', true)).toBe('http://192.168.1.20:54324')
  expect(localMailUrl('https://abc.supabase.co', true)).toBeNull()
  expect(localMailUrl('http://127.0.0.1:54321', false)).toBeNull()
  expect(localMailUrl('', true)).toBeNull()
  expect(localMailUrl('not a url', true)).toBeNull()
})

test('authErrorMessage explains a request that never arrived', () => {
  expect(authErrorMessage({ message: 'Load failed', name: 'AuthRetryableFetchError', status: 0 })).toMatch(/Can't reach the server/)
})

test('authErrorMessage falls back to the server message', () => {
  expect(authErrorMessage({ message: 'Something new', code: 'unknown_code', status: 400 })).toBe('Something new')
  expect(authErrorMessage({ message: 'No code at all' })).toBe('No code at all')
})
