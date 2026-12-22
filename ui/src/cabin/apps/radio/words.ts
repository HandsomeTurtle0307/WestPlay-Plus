import { useLanguage } from '../../state/text'

/**
 * Radio's words: every string the app shows, in the cab's languages. English is whole; a language that has
 * its own (`zh_cn`, `zh_tw`) keeps what it has and the rest comes in English.
 */
export interface Words {
  back: string
  /** The home tab: stations by country or region. */
  home: string
  /** The favorites tab: the stations kept on this computer. */
  favorites: string
  addFavorite: string
  removeFavorite: string
  noFavorites: string
  favoritesHint: string
  /** The home page's heading over the countries. */
  regions: string
  regionsNote: string
  search: string
  searchHint: string
  searchLabel: string
  searchStart: string
  /** `Search "97.4"` — the button under the field. */
  searchFor(query: string): string
  /** A country's or region's count: `24 stations`. */
  stations(count: number): string
  loading: string
  retry: string
  didNotLoad: string
  nothingFound(query: string): string
  emptyRegion: string
  nowPlaying: string
  nothingPlaying: string
  pickSomething: string
  collapse: string
  live: string
  buffering: string
  cannotPlay: string
  play: string
  pause: string
  resume: string
  reconnect: string
  volume: string
  mute: string
  unmute: string
  /** The network figures' labels (latency and packet loss as the host probed them). */
  network: string
  latency: string
  loss: string
}

const ENGLISH: Words = {
  back: 'Back',
  home: 'Countries',
  favorites: 'Favorites',
  addFavorite: 'Add to favorites',
  removeFavorite: 'Remove from favorites',
  noFavorites: 'No favorite stations yet.',
  favoritesHint: 'Tap the heart on a station, or while it plays.',
  regions: 'Countries & regions',
  regionsNote: 'Pick where the station broadcasts from.',
  search: 'Search',
  searchHint: 'Station name or frequency (97.4)',
  searchLabel: 'Search radio',
  searchStart: 'Search for a station by name or frequency, or pick a country or region.',
  searchFor: (query) => `Search “${query}”`,
  stations: (count) => (count === 1 ? '1 station' : `${count} stations`),
  loading: 'Loading…',
  retry: 'Try again',
  didNotLoad: 'Radio Browser didn’t answer.',
  nothingFound: (query) => `Nothing found for “${query}”.`,
  emptyRegion: 'No stations here.',
  nowPlaying: 'Now Playing',
  nothingPlaying: 'Nothing playing.',
  pickSomething: 'Pick a station from a country, or search.',
  collapse: 'Collapse',
  live: 'LIVE',
  buffering: 'Connecting…',
  cannotPlay: 'This station can’t be played.',
  play: 'Play',
  pause: 'Pause',
  resume: 'Resume',
  reconnect: 'Reconnect',
  volume: 'Volume',
  mute: 'Mute',
  unmute: 'Unmute',
  network: 'Network',
  latency: 'Latency',
  loss: 'Packet loss',
}

const SIMPLIFIED: Partial<Words> = {
  back: '返回',
  home: '国家 / 地区',
  favorites: '收藏',
  addFavorite: '收藏这个电台',
  removeFavorite: '取消收藏',
  noFavorites: '还没有收藏的电台。',
  favoritesHint: '在电台列表里点爱心，或者播放的时候点一下。',
  regions: '国家 / 地区',
  regionsNote: '选一个电台所在的国家或地区。',
  search: '搜索',
  searchHint: '频道名称或频段（97.4）',
  searchLabel: '搜索电台',
  searchStart: '按频道名称或频段搜索，或者从国家 / 地区里挑一个。',
  searchFor: (query) => `搜索“${query}”`,
  stations: (count) => `${count} 个电台`,
  loading: '加载中…',
  retry: '重试',
  didNotLoad: '电台目录没有回应。',
  nothingFound: (query) => `没找到“${query}”。`,
  emptyRegion: '这里还没有电台。',
  nowPlaying: '正在播放',
  nothingPlaying: '还没在播放电台。',
  pickSomething: '从国家 / 地区里挑一个，或者搜索一下。',
  collapse: '收起',
  live: '直播',
  buffering: '正在连接…',
  cannotPlay: '这个电台暂时无法播放。',
  play: '播放',
  pause: '暂停',
  resume: '继续播放',
  reconnect: '重新连接',
  volume: '音量',
  mute: '静音',
  unmute: '取消静音',
  network: '网络',
  latency: '延迟',
  loss: '丢包',
}

const TRADITIONAL: Partial<Words> = {
  back: '返回',
  home: '國家 / 地區',
  favorites: '收藏',
  addFavorite: '收藏這個電台',
  removeFavorite: '取消收藏',
  noFavorites: '還沒有收藏的電台。',
  favoritesHint: '在電台列表裡點愛心，或者播放的時候點一下。',
  regions: '國家 / 地區',
  regionsNote: '選一個電台所在的國家或地區。',
  search: '搜尋',
  searchHint: '頻道名稱或頻段（97.4）',
  searchLabel: '搜尋電台',
  searchStart: '按頻道名稱或頻段搜尋，或者從國家 / 地區裡挑一個。',
  searchFor: (query) => `搜尋「${query}」`,
  stations: (count) => `${count} 個電台`,
  loading: '載入中…',
  retry: '重試',
  didNotLoad: '電台目錄沒有回應。',
  nothingFound: (query) => `沒找到「${query}」。`,
  emptyRegion: '這裡還沒有電台。',
  nowPlaying: '正在播放',
  nothingPlaying: '還沒在播放電台。',
  pickSomething: '從國家 / 地區裡挑一個，或者搜尋一下。',
  collapse: '收合',
  live: '直播',
  buffering: '正在連線…',
  cannotPlay: '這個電台暫時無法播放。',
  play: '播放',
  pause: '暫停',
  resume: '繼續播放',
  reconnect: '重新連線',
  volume: '音量',
  mute: '靜音',
  unmute: '取消靜音',
  network: '網路',
  latency: '延遲',
  loss: '封包遺失',
}

/** The cabin's language codes, as `cabin/state/strings` has them (`languageOf` gives `zh_cn`, `zh_tw`). */
const BY_LANGUAGE: Record<string, Partial<Words>> = {
  zh_cn: SIMPLIFIED,
  zh_tw: TRADITIONAL,
}

/** The app's words, in the cab's language (English where that language has none of its own). */
export function useRadioWords(): Words {
  const own = BY_LANGUAGE[useLanguage()]
  return own ? { ...ENGLISH, ...own } : ENGLISH
}
