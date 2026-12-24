import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Stoppuhr, die aus der Startzeit rechnet statt Sekunden mitzuzählen.
 * Dadurch stimmt sie auch, wenn das iPhone die App zwischendurch anhält.
 */
export function useStopwatch() {
  const startedAt = useRef(0)
  const [running, setRunning] = useState(false)
  const [elapsed, setElapsed] = useState(0)

  const read = useCallback(() => Math.round((Date.now() - startedAt.current) / 1000), [])

  useEffect(() => {
    if (!running) return
    const update = () => setElapsed(read())
    const interval = setInterval(update, 200)
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', update)
    }
  }, [running, read])

  useWakeLock(running)

  const start = useCallback(() => {
    startedAt.current = Date.now()
    setElapsed(0)
    setRunning(true)
  }, [])

  /** Hält an und liefert die gemessenen Sekunden. */
  const stop = useCallback(() => {
    setRunning(false)
    return read()
  }, [read])

  return { running, elapsed, start, stop }
}

/** Hält den Bildschirm an, solange active true ist. Wo das nicht geht, passiert einfach nichts. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let done = false

    async function request() {
      if (document.visibilityState !== 'visible') return
      try {
        const next = await navigator.wakeLock.request('screen')
        if (done) void next.release()
        else lock = next
      } catch {
        // Zum Beispiel im Stromsparmodus. Der Timer läuft trotzdem richtig.
      }
    }

    void request()
    // Beim Verlassen der App gibt das System die Sperre frei, deshalb bei der Rückkehr neu anfordern.
    document.addEventListener('visibilitychange', request)
    return () => {
      done = true
      document.removeEventListener('visibilitychange', request)
      void lock?.release()
    }
  }, [active])
}
