export interface Access {
  url: string
  key: string
}

const PREFIX = 'bruehbuch:'

/** Macht aus einer eingetippten Adresse eine saubere https-Adresse. null, wenn das nicht geht. */
export function normalizeUrl(text: string): string | null {
  const clean = text.trim()
  if (!clean) return null
  try {
    const url = new URL(/^[a-z]+:\/\//i.test(clean) ? clean : `https://${clean}`)
    // Safari blockiert http-Anfragen aus einer https-Seite. localhost ist nur für Tests erlaubt.
    if (url.protocol !== 'https:' && url.hostname !== 'localhost') return null
    return url.origin
  } catch {
    return null
  }
}

/** Adresse und Schlüssel in einem Text, zum Verschicken an das zweite Handy. */
export function encodeAccess({ url, key }: Access): string {
  return PREFIX + btoa(JSON.stringify([url, key])).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

export function decodeAccess(text: string): Access | null {
  const code = /bruehbuch:([\w-]+)/.exec(text)?.[1]
  if (!code) return null
  try {
    const parts: unknown = JSON.parse(atob(code.replaceAll('-', '+').replaceAll('_', '/')))
    if (!Array.isArray(parts) || typeof parts[0] !== 'string' || typeof parts[1] !== 'string') return null
    const url = normalizeUrl(parts[0])
    return url && parts[1] ? { url, key: parts[1] } : null
  } catch {
    return null
  }
}
