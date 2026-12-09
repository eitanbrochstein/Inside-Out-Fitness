import { Preferences } from '@capacitor/preferences'
import { isNative } from './native'
import type { DeviceStore } from './outbox'

const browserStore: DeviceStore = {
  load: async (prefix) =>
    Object.keys(localStorage).flatMap((key) => (key.startsWith(prefix) ? [[key, localStorage.getItem(key) ?? ''] as [string, string]] : [])),
  set: (key, value) => {
    try {
      localStorage.setItem(key, value)
      return true
    } catch {
      return false // full, or blocked: it still saves while the page is open
    }
  },
  has: (key) => localStorage.getItem(key) != null,
  remove: (key) => localStorage.removeItem(key),
}

// The apps keep it in native storage, like the sign-in: a phone low on space can clear a web view's own.
const nativeStore: DeviceStore = {
  load: async (prefix) => {
    const { keys } = await Preferences.keys()
    return Promise.all(
      keys.filter((key) => key.startsWith(prefix)).map(async (key) => [key, (await Preferences.get({ key })).value ?? ''] as [string, string]),
    )
  },
  set: (key, value) => {
    void Preferences.set({ key, value })
    return true
  },
  has: () => true, // an app has no other tabs
  remove: (key) => void Preferences.remove({ key }),
}

/** Where work that hasn't reached the server is kept. */
export const deviceStore = isNative ? nativeStore : browserStore
