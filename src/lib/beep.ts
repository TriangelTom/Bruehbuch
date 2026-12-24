let context: AudioContext | null = null

/** Muss beim Antippen laufen: Das iPhone erlaubt Ton erst nach einer Berührung. */
export function prepareBeep() {
  try {
    context ??= new AudioContext()
    void context.resume()
  } catch {
    context = null
  }
}

/** Kurzer Signalton. Im Stummmodus bleibt er je nach iPhone still, die Anzeige wechselt trotzdem. */
export function beep() {
  if (!context) return
  const tone = context.createOscillator()
  const volume = context.createGain()
  const now = context.currentTime
  tone.frequency.value = 880
  volume.gain.setValueAtTime(0.25, now)
  volume.gain.exponentialRampToValueAtTime(0.001, now + 0.4)
  tone.connect(volume).connect(context.destination)
  tone.start(now)
  tone.stop(now + 0.4)
}
