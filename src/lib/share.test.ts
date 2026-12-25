import { describe, expect, it } from 'vitest'
import { decodeShare, encodeShare, findShareCode, type Share, shareMessage, type SharedBrew } from './share'

const brew: SharedBrew = {
  id: 'b1', method: 'espresso', grind: 14.5, doseGrams: 18, outGrams: 36, seconds: 27, temperatureC: null,
  temperatureLevel: 2, bloom: null, pours: [], rating: 5, taste: 'balanced', notes: 'Süß & schön 😀\n„zweite" Zeile',
  grinder: { name: 'Baratza Encore ESP', min: 1, max: 40, finerIs: 'lower' }, machine: 'Dedica',
}
const pour: SharedBrew = {
  ...brew, id: 'b2', method: 'pourover', outGrams: 300, seconds: 170, temperatureC: 90, temperatureLevel: null,
  bloom: { waterGrams: 50, seconds: 40 }, pours: [{ atSeconds: 40, totalWaterGrams: 180 }], rating: null, taste: null,
}
const share: Share = {
  bean: { id: 'bean', name: 'Käffchen', roaster: 'Rösterei Nord', origin: '', roastLevel: 'medium' }, brews: [brew, pour],
}
const URL = 'https://example.org/Bruehbuch/'
const pack = (value: unknown) => btoa(JSON.stringify(value)).replaceAll('=', '')

describe('Teilen-Link', () => {
  it('überträgt alle Werte unverändert', () => {
    expect(decodeShare(encodeShare(share))).toEqual(share)
    expect(decodeShare(encodeShare({ ...share, brews: [] }))).toEqual({ ...share, brews: [] })
  })
  it('wird in der ganzen Nachricht wiedergefunden, die auch ohne App lesbar ist', () => {
    const message = shareMessage(share, URL)
    expect(message).toContain('Käffchen, Rösterei Nord')
    expect(message).toContain('Espresso: Mahlgrad 14,5 (Baratza Encore ESP), 18 g Kaffee, 36 g in der Tasse, 27 s')
    expect(decodeShare(findShareCode(`Schau mal:\n${message}\nLG`)!)).toEqual(share)
    expect(findShareCode('https://example.org/')).toBeNull()
  })
  it('besteht nur aus Zeichen, die Messenger nicht vom Link abschneiden', () => {
    for (const notes of ['', 'a', 'ab', 'abc', 'ÿ?>']) {
      expect(encodeShare({ ...share, brews: [{ ...brew, notes }] })).toMatch(/^[\w-]*[A-Za-z0-9]$/)
    }
  })
  it('bleibt auch bei sehr langen Notizen lesbar', () => {
    const result = decodeShare(encodeShare({ ...share, brews: [{ ...brew, notes: 'ß'.repeat(9_000) }] }))
    expect(result!.brews[0].notes).toHaveLength(2_000)
  })
  it('lehnt Beschädigtes und Unsinniges ab', () => {
    const code = encodeShare(share)
    const bean = ['bean', 'Name', '', '', null]
    const row = ['b', 'espresso', 15, 18, 36, null, null, null, null, [], null, null, '', ['M', 1, 40, 'lower'], '']
    const withField = (index: number, value: unknown) => pack([1, bean, [row.map((old, at) => (at === index ? value : old))]])
    expect(decodeShare(pack([1, bean, [row]]))).not.toBeNull()
    const broken = [
      '', '%%%', code.slice(0, -10), 'A'.repeat(60_000), pack(null), pack([2, bean, []]), pack([1, bean]),
      pack([1, ['bean', '  ', '', '', null], []]), pack([1, ['../x', 'N', '', '', null], []]),
      pack([1, bean, Array(11).fill(row)]),
      withField(1, 'syrup'), withField(2, '15'), withField(3, -1), withField(5, 1e9), withField(8, [1]),
      withField(9, [[1]]), withField(10, 6), withField(10, 2.5), withField(11, 'lecker'), withField(12, null),
      withField(13, ['M', 1, 40, 'egal']),
    ]
    for (const text of broken) expect(decodeShare(text), text.slice(0, 80)).toBeNull()
  })
})
