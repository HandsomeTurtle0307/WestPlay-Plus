import type { RadioQuestion, RadioRegion, RadioStation } from '../../../shared/host'

/**
 * Radio, in a browser (`npm run dev`, no host): the catalogue made up here, so the app's pages can be worked
 * on without Radio Browser. Only the look is its own: the stations are a handful of public streams.
 */

const station = (
  id: string,
  name: string,
  country: string,
  countryCode: string,
  tags: string[],
  url: string,
  favicon: string | null = null,
  bitrate = 128,
): RadioStation => ({
  id,
  name,
  url,
  favicon,
  country,
  countryCode,
  tags,
  codec: 'MP3',
  bitrate,
  language: '',
  votes: 1000,
})

const STATIONS: RadioStation[] = [
  station('cn-1', '怀集音乐之声', 'China', 'CN', ['music', 'pop'], 'https://lhttp.qingting.fm/live/4804/64k.mp3', null, 64),
  station('cn-2', '中国之声', 'China', 'CN', ['news', 'talk'], 'https://lhttp.qingting.fm/live/5021205/64k.mp3', null, 64),
  station('cn-3', '上海经典 947', 'China', 'CN', ['classical', 'music'], 'https://lhttp.qingting.fm/live/15318285/64k.mp3', null, 64),
  station('hk-1', '香港电台第一台', 'Hong Kong', 'HK', ['news', 'talk'], 'https://rmwebcast.rthk.hk/rthkradio1', null, 64),
  station('tw-1', '台北爱乐电台', 'Taiwan', 'TW', ['classical'], 'https://stream.example.tw/fm997', null, 128),
  station('mo-1', '澳门电台', 'Macao', 'MO', ['news', 'music'], 'https://stream.example.mo/radio', null, 96),
  station('us-1', 'SomaFM Groove Salad', 'United States', 'US', ['chillout', 'electronic'], 'https://ice1.somafm.com/groovesalad-128-mp3', 'https://somafm.com/img3/groovesalad-400.jpg', 128),
  station('us-2', 'SomaFM Lush', 'United States', 'US', ['chillout', 'ambient'], 'https://ice1.somafm.com/lush-128-mp3', null, 128),
  station('gb-1', 'BBC World Service', 'United Kingdom', 'GB', ['news'], 'https://stream.example.uk/worldservice', null, 96),
  station('gb-2', 'Classic FM 97.4', 'United Kingdom', 'GB', ['classical'], 'https://stream.example.uk/classic', null, 128),
  station('jp-1', 'J-WAVE 81.3', 'Japan', 'JP', ['pop', 'music'], 'https://stream.example.jp/jwave', null, 128),
  station('de-1', 'Deutschlandfunk', 'Germany', 'DE', ['news', 'culture'], 'https://stream.example.de/dlf', null, 128),
  station('fr-1', 'FIP', 'France', 'FR', ['jazz', 'eclectic'], 'https://stream.example.fr/fip', null, 128),
]

const REGIONS: RadioRegion[] = [
  { code: 'CN', name: 'China', stations: 421 },
  { code: 'US', name: 'The United States Of America', stations: 5600 },
  { code: 'GB', name: 'The United Kingdom', stations: 1800 },
  { code: 'DE', name: 'Germany', stations: 1200 },
  { code: 'FR', name: 'France', stations: 900 },
  { code: 'JP', name: 'Japan', stations: 300 },
  { code: 'HK', name: 'Hong Kong', stations: 24 },
  { code: 'TW', name: 'Taiwan', stations: 88 },
  { code: 'MO', name: 'Macao', stations: 6 },
]

const answer = (question: RadioQuestion): Record<string, unknown> => {
  switch (question.ask) {
    case 'regions':
      return { regions: REGIONS }
    case 'stations':
      return { stations: STATIONS.filter((each) => each.countryCode === question.code.toUpperCase()) }
    case 'search': {
      const wanted = question.query.trim().toLowerCase()
      const bare = wanted.replace(/^fm\s*/, '').replace(/\s*fm$/, '')
      const found = STATIONS.filter(
        (each) =>
          each.name.toLowerCase().includes(wanted) ||
          (bare !== wanted && each.name.toLowerCase().includes(bare)) ||
          each.tags.some((tag) => tag.includes(wanted) || wanted.includes(tag)),
      )
      return { search: found }
    }
  }
}

/** The preview's answer — the asked part of it only, as `asking` gives a host's answer. */
export function previewAnswer<Q extends RadioQuestion>(question: Q): Promise<unknown> {
  return new Promise((resolve) => {
    const whole = answer(question)
    setTimeout(() => resolve(whole[question.ask]), 250)
  })
}
