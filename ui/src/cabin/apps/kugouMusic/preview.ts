import type { KugouMusicAnswer, KugouMusicItem, KugouMusicQuestion, KugouMusicTrack } from '../../../shared/host'

/**
 * KuGou Music, in a browser (`npm run dev`, no host): answers made up here, so the app's pages can be worked
 * on without KuGou's API. Only the look is its own: the songs are nobody's.
 */

const song = (id: string, title: string, artist: string, album: string, duration: number, vip = false): KugouMusicTrack => ({
  id,
  title,
  artist,
  album,
  cover: null,
  duration,
  vip,
})

const SONGS: KugouMusicTrack[] = [
  song('001', '晴天', '周杰伦', '叶惠美', 269),
  song('002', '七里香', '周杰伦', '七里香', 299),
  song('003', '起风了', '买辣椒也用券', '起风了', 325),
  song('004', '夜空中最亮的星', '逃跑计划', '世界', 252),
  song('005', '海阔天空', 'Beyond', '乐与怒', 326),
  song('006', '平凡之路', '朴树', '猎户星座', 302),
  song('007', '突然好想你', '五月天', '后青春期的诗', 353),
  song('008', '小幸运', '田馥甄', '我的少女时代', 265),
  song('009', '成都', '赵雷', '无法长大', 328),
  song('010', '演员', '薛之谦', '绅士', 261, true),
]

const CHARTS: KugouMusicItem[] = [
  { id: '8888', title: 'TOP500', subtitle: '', image: null, kind: 'chart' },
  { id: '6666', title: '飙升榜', subtitle: '', image: null, kind: 'chart' },
  { id: '74534', title: '新歌榜', subtitle: '', image: null, kind: 'chart' },
  { id: '31308', title: '内地榜', subtitle: '', image: null, kind: 'chart' },
]

const answer = (question: KugouMusicQuestion): KugouMusicAnswer => {
  switch (question.ask) {
    case 'home':
      return { id: 0, home: { shelves: [{ title: '排行榜', items: CHARTS, tracks: [] }] } }
    case 'search': {
      const wanted = question.query.trim()
      const found = SONGS.filter((each) => each.title.includes(wanted) || each.artist.includes(wanted))
      return { id: 0, search: { songs: found.length ? found : SONGS.slice(0, 6), more: false } }
    }
    case 'chart': {
      const chart = CHARTS.find((each) => each.id === question.id) ?? CHARTS[0]
      return { id: 0, chart: { item: chart, tracks: SONGS, more: false } }
    }
    case 'lyrics':
      return {
        id: 0,
        lyrics: [
          { at: 0, text: '（预览里的歌词）' },
          { at: 12, text: '故事的小黄花' },
          { at: 18, text: '从出生那年就飘着' },
        ],
      }
    case 'favorites':
      return { id: 0, favorites: SONGS.slice(0, 2) }
    case 'favorite':
      return { id: 0, favorite: SONGS.slice(0, 2) }
    case 'daily':
      return { id: 0, daily: SONGS.slice(3, 7) }
  }
}

/** The preview's answer — the asked part of it only, as `asking` gives a host's answer: the whole object has
 * every part in it (the demo's Home read its `shelves` off it and crashed without them). */
export function previewAnswer<Q extends KugouMusicQuestion>(question: Q): Promise<unknown> {
  return new Promise((resolve) => {
    const whole = answer(question) as unknown as Record<string, unknown>
    setTimeout(() => resolve(whole[question.ask]), 300)
  })
}

/** The preview's songs, for a page's list. */
export function previewSongs(): KugouMusicTrack[] {
  return SONGS
}
