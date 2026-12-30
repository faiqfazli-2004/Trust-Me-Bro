// Some in-app browsers block storage, and data left by an older app can be unreadable.
// Losing device-only conveniences should never prevent an authenticated page from opening.
export function readLocal(key, fallback = null) {
  try {
    const value = localStorage.getItem(key)
    return value === null ? fallback : JSON.parse(value)
  } catch {
    return fallback
  }
}

export function writeLocal(key, value) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function rememberedResearcher() {
  try {
    return localStorage.getItem('researcher')
  } catch {
    return null
  }
}

export function rememberResearcher(id) {
  try {
    localStorage.setItem('researcher', id)
    return true
  } catch {
    return false
  }
}
