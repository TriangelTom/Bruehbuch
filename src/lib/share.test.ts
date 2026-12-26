import { describe, expect, it } from 'vitest'
import { decodeShare, encodeShare, findShareCode, type Share, shareMessage, type SharedBrew } from './share'

const brew: SharedBrew = {
  id: 'b1', method: 'espresso', grind: 14.5, doseGrams: 18, outGrams: 36, seconds: 27, temperatureC: null,
  temperatureLevel: 2, bloom: null, pours: [], rating: 5, taste: 'balanced', notes: 'Süß & schön 😀\n„zweite" Zeile',
  grinder: { name: 'Eureka Mignon', min: 0, max: 100, finerIs: 'higher' }, machine: 'Andere',
}
const pour: SharedBrew = {
  ...brew, id: 'b2', method: 'pourover', outGrams: 300, seconds: 170, temperatureC: 90, temperatureLevel: null,
  bloom: { waterGrams: 50, seconds: 40 }, pours: [{ atSeconds: 40, totalWaterGrams: 180 }], rating: null, taste: null,
  machine: '', grinder: { name: 'Baratza Encore ESP', min: 1, max: 40, finerIs: 'lower' },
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
    expect(message).toContain('Espresso: Mahlgrad 14,5 (Eureka Mignon), 18 g Kaffee, 36 g in der Tasse, 27 s')
    expect(decodeShare(findShareCode(`Schau mal:\n${message}\nLG`)!)).toEqual(share)
    expect(findShareCode('https://example.org/')).toBeNull()
  })
  it('besteht nur aus Zeichen, die Messenger nicht vom Link abschneiden', () => {
    for (const notes of ['', 'a', 'ab', 'abc', 'ÿ?>']) {
      expect(encodeShare({ ...share, brews: [{ ...brew, notes }] })).toMatch(/^[\w/-]*[A-Za-z0-9]$/)
    }
  })
  // Der Bezug aus einer echten WhatsApp-Nachricht, deren Link abgeschnitten wurde (310 Zeichen am Stück).
  it('ist kurz und ohne lange Stücke, damit WhatsApp ihn ganz erkennt', () => {
    const id = '311a8724-696d-4e32-bd64-4ff0e199599c'
    const link = encodeShare({
      bean: { id, name: 'Test', roaster: 'Test', origin: '', roastLevel: 'dark' },
      brews: [{ ...pour, id, method: 'espresso', bloom: null, pours: [], temperatureC: null, notes: '', taste: 'balanced', rating: 4 }],
    })
    expect(link.length).toBeLessThan(110)
    for (const share_ of [link, encodeShare(share)]) {
      expect(Math.max(...share_.split('/').map((part) => part.length))).toBeLessThanOrEqual(40)
    }
  })
  it('liest Links aus der ersten Fassung weiter', () => {
    const old =
      'WzEsWyI1MzFhZTk4OS1mZDYyLTQyZjEtOTBhNS0xYTBhYTA1M2QzNjIiLCJUZXN0IiwiVGVzdCIsIiIsImRhcmsiXSxbWyIzMTFhODcyNC02OTZkLTRlMzItYmQ2NC00ZmYwZTE5OTU5OWMiLCJlc3ByZXNzbyIsMTUsMTgsMzYsMjUsbnVsbCxudWxsLG51bGwsW10sNCwiYmFsYW5jZWQiLCIiLFsiQmFyYXR6YSBFbmNvcmUgRVNQIiwxLDQwLCJsb3dlciJdLCJEZeKAmUxvbmdoaSBEZWRpY2EgRUMgNjg1Il1dXQ'
    expect(decodeShare(old)).toMatchObject({
      bean: { id: '531ae989', name: 'Test', roastLevel: 'dark' },
      brews: [{ id: '311a8724', method: 'espresso', grind: 15, seconds: 25, rating: 4, taste: 'balanced' }],
    })
  })
  it('bleibt auch bei sehr langen Notizen lesbar', () => {
    const result = decodeShare(encodeShare({ ...share, brews: [{ ...brew, notes: 'ß'.repeat(9_000) }] }))
    expect(result!.brews[0].notes).toHaveLength(200)
  })
  it('lehnt Beschädigtes und Unsinniges ab', () => {
    const code = encodeShare(share)
    const bean = ['bean', 'Name', '', '', 0]
    const row = ['b', 'e', 15, 18, 36, -1, 0, 0]
    const withField = (index: number, value: unknown) => pack([2, ...bean, row.map((old, at) => (at === index ? value : old))])
    const withExtra = (extras: unknown) => pack([2, ...bean, [...row, extras]])
    expect(decodeShare(pack([2, ...bean, row]))).not.toBeNull()
    expect(decodeShare(withExtra({ c: 90 }))).not.toBeNull()
    const broken = [
      '', '%%%', code.slice(0, -10), 'A'.repeat(60_000), pack(null), pack([3, ...bean]), pack([2]), pack([1, bean]),
      pack([2, 'bean', '  ', '', '', 0]), pack([2, '../x', 'N', '', '', 0]), pack([2, 'bean', 'N', '', '', 'x']),
      pack([2, ...bean, ...Array(11).fill(row)]),
      withField(1, 's'), withField(1, 0), withField(1, 'constructor'), withField(2, '15'), withField(3, -1),
      withField(5, 1e9), withField(6, 6), withField(6, 2.5), withField(7, 'lecker'),
      withExtra(null), withExtra([]), withExtra({ b: [1] }), withExtra({ p: [[1]] }), withExtra({ n: 5 }),
      withExtra({ g: ['M', 1, 40, 'egal'] }), withExtra({ c: '90' }),
    ]
    for (const text of broken) expect(decodeShare(text), text.slice(0, 80)).toBeNull()
  })
})
