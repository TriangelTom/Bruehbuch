import type { Grinder, Settings } from './types'

export const DEFAULT_GRINDER_ID = 'default-grinder'
export const SETTINGS_ID = 'app'

// updatedAt 0: Beim Zusammenführen gewinnt immer ein echter, bearbeiteter Eintrag.
const base = { createdAt: 0, updatedAt: 0, deletedAt: null }

export function defaultGrinder(): Grinder {
  return {
    ...base,
    id: DEFAULT_GRINDER_ID,
    name: 'Baratza Encore ESP',
    min: 1,
    max: 40,
    finerIs: 'lower',
    byMethod: {
      espresso: { start: 15, step: 1 },
      pourover: { start: 25, step: 1 },
    },
  }
}

export function defaultSettings(): Settings {
  return {
    ...base,
    id: SETTINGS_ID,
    defaultGrinderId: DEFAULT_GRINDER_ID,
    targets: {
      espresso: { doseGrams: 18, outGrams: 36, minSeconds: 25, maxSeconds: 30 },
      pourover: { doseGrams: 18, outGrams: 300, minSeconds: 150, maxSeconds: 210 },
    },
    machine: { name: 'De’Longhi Dedica EC 685', temperatureLevels: 3 },
    kettleTemperatures: [70, 80, 90, 100],
  }
}
