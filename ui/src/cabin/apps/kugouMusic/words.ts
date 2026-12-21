import { useLanguage } from '../../state/text'

/**
 * KuGou Music's words: every string the app shows, in the cab's languages. English is whole; a language
 * that has its own (`zh_cn`, `zh_tw`) keeps what it has and the rest comes in English.
 */
export interface Words {
  back: string
  home: string
  search: string
  searchHint: string
  searchLabel: string
  searchStart: string
  /** `Search "晴天"` — the button under the field. */
  searchFor(query: string): string
  nowPlaying: string
  nothingPlaying: string
  pickSomething: string
  position: string
  resume: string
  volume: string
  /** The speaker: mutes it, or brings the last volume back. */
  mute: string
  unmute: string
  pause: string
  play: string
  next: string
  previous: string
  shuffle: string
  shuffled: string
  repeatOff: string
  repeatAll: string
  repeatOne: string
  collapse: string
  /** How many songs a list holds: `12 songs`. */
  songs(count: number): string
  playAll: string
  loadMore: string
  loading: string
  retry: string
  didNotLoad: string
  /** A search's own row. */
  songsRow: string
  /** What a page or a card is. */
  chart: string
  /** The home's row of charts, whose own names come from KuGou. */
  charts: string
  noRecommendations: string
  nothingFound(query: string): string
  emptyChart: string
  signIn: string
  favorites: string
  /** Under the Favorites tile on Home. */
  favoritesBy: string
  addFavorite: string
  removeFavorite: string
  signInForFavorites: string
  noFavorites: string
  refreshFavorites: string
  /** The account's songs for today (KuGou's daily recommendations). */
  daily: string
  dailyBy: string
  signInForDaily: string
  noDaily: string
  /** Why a song it was asked to play won't: the song needs a subscription. */
  needsVip: string
  cannotPlay: string
}

const ENGLISH: Words = {
  back: 'Back',
  home: 'Charts',
  search: 'Search',
  searchHint: 'Songs, singers',
  searchLabel: 'Search KuGou Music',
  searchStart: 'Search for a song or a singer.',
  searchFor: (query) => `Search “${query}”`,
  nowPlaying: 'Now Playing',
  nothingPlaying: 'Nothing playing.',
  pickSomething: 'Pick a song from a chart, or search.',
  position: 'Playback position',
  resume: 'Resume',
  volume: 'Volume',
  mute: 'Mute',
  unmute: 'Unmute',
  pause: 'Pause',
  play: 'Play',
  next: 'Next',
  previous: 'Previous',
  shuffle: 'Shuffle',
  shuffled: 'shuffled',
  repeatOff: 'Repeat off',
  repeatAll: 'Repeat all',
  repeatOne: 'Repeat one',
  collapse: 'Collapse',
  songs: (count) => (count === 1 ? '1 song' : `${count} songs`),
  playAll: 'Play',
  loadMore: 'Load more',
  loading: 'Loading…',
  retry: 'Try again',
  didNotLoad: 'KuGou Music didn’t answer.',
  songsRow: 'Songs',
  chart: 'Chart',
  charts: 'Charts',
  noRecommendations: 'KuGou Music sent no charts.',
  nothingFound: (query) => `Nothing found for “${query}”.`,
  emptyChart: 'No songs in this chart.',
  signIn: 'Sign In',
  favorites: 'Favorites',
  favoritesBy: 'Songs you liked',
  addFavorite: 'Add to favorites',
  removeFavorite: 'Remove from favorites',
  signInForFavorites: 'Sign in to KuGou to see and sync your favorites.',
  noFavorites: 'No favorite songs yet.',
  refreshFavorites: 'Refresh favorites',
  daily: 'Daily Mix',
  dailyBy: 'Picked for you today',
  signInForDaily: 'Sign in to KuGou to see today’s songs for you.',
  noDaily: 'KuGou Music sent no songs for today.',
  needsVip: 'This song needs a KuGou Music membership.',
  cannotPlay: 'This song can’t be played.',
}

const SIMPLIFIED: Partial<Words> = {
  back: '返回',
  home: '排行榜',
  search: '搜索',
  searchHint: '歌曲、歌手',
  searchLabel: '搜索酷狗音乐',
  searchStart: '搜一首歌，或者找位歌手。',
  searchFor: (query) => `搜索「${query}」`,
  nowPlaying: '正在播放',
  nothingPlaying: '还没在放歌。',
  pickSomething: '去榜单挑一首，或者搜一下。',
  position: '播放进度',
  resume: '继续播放',
  volume: '音量',
  mute: '静音',
  unmute: '取消静音',
  pause: '暂停',
  play: '播放',
  next: '下一首',
  previous: '上一首',
  shuffle: '随机播放',
  shuffled: '随机',
  repeatOff: '不循环',
  repeatAll: '列表循环',
  repeatOne: '单曲循环',
  collapse: '收起',
  songs: (count) => `${count} 首`,
  playAll: '播放全部',
  loadMore: '加载更多',
  loading: '加载中…',
  retry: '重试',
  didNotLoad: '酷狗音乐没有回应。',
  songsRow: '歌曲',
  chart: '排行榜',
  charts: '排行榜',
  noRecommendations: '酷狗音乐没有送来榜单。',
  nothingFound: (query) => `没找到「${query}」。`,
  emptyChart: '这个榜单里没有歌。',
  signIn: '登录',
  favorites: '收藏',
  favoritesBy: '你收藏的歌曲',
  addFavorite: '收藏',
  removeFavorite: '取消收藏',
  signInForFavorites: '登录酷狗账号后，可查看并同步收藏。',
  noFavorites: '还没有收藏歌曲。',
  refreshFavorites: '刷新收藏',
  daily: '每日推荐',
  dailyBy: '根据你的口味，每天更新',
  signInForDaily: '登录酷狗账号后，查看今天为你推荐的歌曲。',
  noDaily: '酷狗音乐今天没有送来推荐歌曲。',
  needsVip: '这首歌需要酷狗会员。',
  cannotPlay: '这首歌放不了。',
}

const TRADITIONAL: Partial<Words> = {
  back: '返回',
  home: '排行榜',
  search: '搜尋',
  searchHint: '歌曲、歌手',
  searchLabel: '搜尋酷狗音樂',
  searchStart: '搜一首歌，或找位歌手。',
  searchFor: (query) => `搜尋「${query}」`,
  nowPlaying: '正在播放',
  nothingPlaying: '還沒在播放歌曲。',
  pickSomething: '到排行榜挑一首，或搜尋一下。',
  position: '播放進度',
  resume: '繼續播放',
  volume: '音量',
  mute: '靜音',
  unmute: '取消靜音',
  pause: '暫停',
  play: '播放',
  next: '下一首',
  previous: '上一首',
  shuffle: '隨機播放',
  shuffled: '隨機',
  repeatOff: '不循環',
  repeatAll: '清單循環',
  repeatOne: '單曲循環',
  collapse: '收合',
  songs: (count) => `${count} 首`,
  playAll: '播放全部',
  loadMore: '載入更多',
  loading: '載入中…',
  retry: '重試',
  didNotLoad: '酷狗音樂沒有回應。',
  songsRow: '歌曲',
  chart: '排行榜',
  charts: '排行榜',
  noRecommendations: '酷狗音樂沒有送來排行榜。',
  nothingFound: (query) => `沒找到「${query}」。`,
  emptyChart: '這個排行榜沒有歌曲。',
  signIn: '登入',
  favorites: '收藏',
  favoritesBy: '你收藏的歌曲',
  addFavorite: '收藏',
  removeFavorite: '取消收藏',
  signInForFavorites: '登入酷狗帳號後，可查看並同步收藏。',
  noFavorites: '還沒有收藏歌曲。',
  refreshFavorites: '重新整理收藏',
  daily: '每日推薦',
  dailyBy: '根據你的口味，每天更新',
  signInForDaily: '登入酷狗帳號後，查看今天為你推薦的歌曲。',
  noDaily: '酷狗音樂今天沒有送來推薦歌曲。',
  needsVip: '這首歌需要酷狗會員。',
  cannotPlay: '這首歌無法播放。',
}

/** The cabin's language codes, as `cabin/state/strings` has them (`languageOf` gives `zh_cn`, `zh_tw`). */
const BY_LANGUAGE: Record<string, Partial<Words>> = {
  zh_cn: SIMPLIFIED,
  zh_tw: TRADITIONAL,
}

/** The app's words, in the cab's language (English where that language has none of its own). */
export function useKugouMusicWords(): Words {
  const own = BY_LANGUAGE[useLanguage()]
  return own ? { ...ENGLISH, ...own } : ENGLISH
}
