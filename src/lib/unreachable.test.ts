import { describe, expect, it } from 'vitest'
import { unreachable } from './unreachable'

describe('unreachable', () => {
  it('is true for what a better connection would fix', () => {
    expect(unreachable({ message: 'TypeError: Load failed', details: '', hint: '', code: '' })).toBe(true)
    expect(unreachable(new TypeError('Failed to fetch'))).toBe(true)
    expect(unreachable({ message: '<html>502 Bad Gateway</html>' })).toBe(true)
    expect(unreachable({ code: '57P01', message: 'terminating connection' })).toBe(true)
    expect(unreachable({ code: 'PGRST301', message: 'JWT expired' })).toBe(true)
  })

  it('is false for what the database turned down', () => {
    expect(unreachable({ code: '23503', message: 'violates foreign key constraint' })).toBe(false)
    expect(unreachable({ code: 'PGRST204', message: "Could not find the 'one_off' column" })).toBe(false)
    expect(unreachable({ code: '42501', message: 'row-level security' })).toBe(false)
  })

  it('is false for a bug of ours', () => {
    expect(unreachable(new TypeError("Cannot read properties of undefined (reading 'id')"))).toBe(false)
  })
})
