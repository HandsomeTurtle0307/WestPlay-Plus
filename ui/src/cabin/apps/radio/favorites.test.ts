import { beforeEach, describe, expect, it } from 'vitest'

import type { RadioStation } from '../../../shared/host'

/** A little storage in place of the browser's. */
function storage(): void {
  const kept = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, String(value)),
      removeItem: (key: string) => void kept.delete(key),
      clear: () => kept.clear(),
    },
  })
}

const station = (id: string, overrides: Partial<RadioStation> = {}): RadioStation => ({
  id,
  name: `Station ${id}`,
  url: `https://stream.example/${id}`,
  favicon: null,
  country: 'China',
  countryCode: 'CN',
  tags: ['music'],
  codec: 'MP3',
  bitrate: 128,
  language: '',
  votes: 5,
  ...overrides,
})

describe('Radio favorites', () => {
  beforeEach(storage)

  it('keeps only the stations that make sense, each once, with the fields filled in', async () => {
    const { favoritesIn } = await import('./radio')
    const kept = favoritesIn([
      station('a', { favicon: 'http://logo.example/a.png', tags: undefined as unknown as string[] }),
      { id: 'no-url', name: 'Broken', url: 'ftp://nope' },
      { id: 'no-name', name: '', url: 'https://x.example' },
      null,
      'text',
      station('a'),
      station('b', { bitrate: undefined as unknown as number }),
    ])
    expect(kept.map((each) => each.id)).toEqual(['a', 'b'])
    expect(kept[0].favicon).toBe('http://logo.example/a.png')
    expect(kept[0].tags).toEqual([])
    expect(kept[1].bitrate).toBe(0)
    expect(favoritesIn('nonsense')).toEqual([])
  })

  it('adds a station at the top, keeps it in storage, and takes it out again', async () => {
    const { isFavorite, toggleFavorite, useRadio } = await import('./radio')
    useRadio.setState({ favorites: [] })
    const first = station('one')
    const second = station('two')
    toggleFavorite(first)
    toggleFavorite(second)
    expect(useRadio.getState().favorites.map((each) => each.id)).toEqual(['two', 'one'])
    expect(isFavorite(first)).toBe(true)
    expect(JSON.parse(localStorage.getItem('westplay.radio.favorites') ?? '[]')).toHaveLength(2)
    toggleFavorite(first)
    expect(isFavorite(first)).toBe(false)
    expect(useRadio.getState().favorites.map((each) => each.id)).toEqual(['two'])
    expect(JSON.parse(localStorage.getItem('westplay.radio.favorites') ?? '[]')).toHaveLength(1)
  })
})
