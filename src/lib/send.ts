/** Die App läuft vom Home-Bildschirm und nicht im Browser. */
export function isInstalled(): boolean {
  return matchMedia('(display-mode: standalone)').matches || ('standalone' in navigator && navigator.standalone === true)
}

/** Öffnet den Teilen-Dialog oder kopiert, wo es ihn nicht gibt. Gibt eine Meldung zum Anzeigen zurück. */
export async function sendText(text: string): Promise<string> {
  try {
    if (navigator.share) {
      await navigator.share({ text })
      return ''
    }
    await navigator.clipboard.writeText(text)
    return 'Kopiert. Du kannst es jetzt in eine Nachricht einfügen.'
  } catch (reason) {
    // Abbrechen ist kein Fehler. Sonst den Text zeigen, damit man ihn von Hand kopieren kann.
    return reason instanceof DOMException && reason.name === 'AbortError' ? '' : text
  }
}
