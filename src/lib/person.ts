import { useSyncExternalStore } from 'react'

const KEY = 'person'
const listeners = new Set<() => void>()

/** Name der Person an diesem Handy. Gehört zum Gerät und wird deshalb nicht abgeglichen. */
export function getPerson(): string | null {
  return localStorage.getItem(KEY)
}

export function setPerson(name: string) {
  if (name) localStorage.setItem(KEY, name)
  else localStorage.removeItem(KEY)
  listeners.forEach((notify) => notify())
}

export function usePerson(): string | null {
  return useSyncExternalStore((notify) => {
    listeners.add(notify)
    return () => listeners.delete(notify)
  }, getPerson)
}
