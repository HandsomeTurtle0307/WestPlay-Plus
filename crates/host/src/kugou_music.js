// KuGou Music (kugou.com): its own page plays. This script is only the player's driver and its voice — what
// the page is playing, and where in it — because KuGou's play address is signed (its newer endpoint takes an
// `encode_album_audio_id`), so no element of this app's can ask for a song. A song asked for is its own page,
// in this window, whose player starts it.
//
// Its data (a search, the charts, a song's words) is not read here: KuGou's API gives no CORS header and takes
// no JSONP callback, so the host reads it (`kugou_music.rs`) and hands the answers over.
//
// Its sound goes through the truck's speakers as the other players' do (`cab_sound.js`, loaded before this).
(() => {
  if (window.__westplayKugouMusic) return
  window.__westplayKugouMusic = true

  const post = (message) => window.chrome?.webview?.postMessage(message)
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

  // --- The queue the app gave us ------------------------------------------------------------------
  //
  // A song's page is a page load, which starts this script again: what the app asked for is kept in the
  // session, so the page that loads can pick the song up where the last one left it.
  const KEPT = 'westplay-kugou'
  const kept = () => {
    try {
      return JSON.parse(sessionStorage.getItem(KEPT) ?? '{}') ?? {}
    } catch {
      return {}
    }
  }
  const keep = () => sessionStorage.setItem(KEPT, JSON.stringify({ queue, index, shuffle, repeat }))

  const was = kept()
  let queue = Array.isArray(was.queue) ? was.queue : []
  let index = Number.isInteger(was.index) ? was.index : -1
  let shuffle = Boolean(was.shuffle)
  let repeat = was.repeat === 'all' || was.repeat === 'one' ? was.repeat : 'off'
  let trouble = ''

  const song = () => (index >= 0 && index < queue.length ? queue[index] : null)
  // Whether the app asked for the sound now: KuGou's own page sometimes pauses the element right after it
  // was asked to play (resuming after the game paused, a camera cut), leaving it stopped for good; while
  // this is true the player is asked to play again. A pause the app asked for clears it.
  let wantPlaying = Boolean(song())
  let lastResume = 0

  // --- Its page's player --------------------------------------------------------------------------

  const media = () => document.querySelector('audio')
  const sounding = () => {
    const element = media()
    return Boolean(element && !element.paused && !element.ended)
  }

  // The element the page makes once it has the song: it may take a moment after the load.
  const waitForMedia = async (tries = 30) => {
    for (let at = 0; at < tries; at++) {
      const element = media()
      if (element) return element
      await sleep(300)
    }
    return null
  }

  // A song's page, opened in this window: the page's own player, which is the one that can play it.
  const open = (at) => {
    index = at
    trouble = ''
    wantPlaying = true
    keep()
    const playing = song()
    if (!playing) return
    // The page asks for the song by its hash and album (without the album it says it can't play it). Its own
    // player doesn't follow a hash change (a page loaded with another song's hash stays on the old song), so
    // every song is a page load: a query that changes with it makes one even from another song's page.
    const url = `https://www.kugou.com/song/?play=${Date.now()}#hash=${encodeURIComponent(playing.id)}&album_id=${encodeURIComponent(playing.albumId ?? '')}`
    location.href = url
  }

  const start = async ({ songs, at }) => {
    const list = (Array.isArray(songs) ? songs : [])
      .filter((each) => each?.id)
      .map((each) => ({
        id: String(each.id),
        title: each.title ?? '',
        artist: each.artist ?? '',
        album: each.album ?? '',
        cover: each.cover ?? null,
        duration: Number(each.duration) || 0,
        vip: Boolean(each.vip),
        albumId: each.albumId ?? null,
        mixSongId: each.mixSongId ?? null,
      }))
    if (!list.length) return
    queue = list
    open(Math.max(0, Math.min(Number(at) || 0, list.length - 1)))
  }

  const next = () => {
    if (!queue.length) return
    if (repeat === 'one') return open(index)
    const at = index + 1
    if (at < queue.length) return open(at)
    if (repeat === 'all') return open(0)
  }

  const previous = () => {
    if (!queue.length) return
    const element = media()
    if (element && element.currentTime > 3) {
      element.currentTime = 0
      return
    }
    const at = index - 1
    if (at >= 0) return open(at)
    if (repeat === 'all') return open(queue.length - 1)
  }

  // --- Saying what it plays -----------------------------------------------------------------------

  let told = ''
  const report = () => {
    const element = media()
    const playing = song()
    if (!element || !playing) {
      if (told === 'none') return
      told = 'none'
      post({ type: 'playback', playback: null })
      return
    }
    // A song that is sounding isn't one that can't play (a play() asked as the page started it is interrupted).
    if (!element.paused) trouble = ''
    const duration = Number.isFinite(element.duration) && element.duration > 0 ? element.duration : playing.duration
    const playback = {
      track: {
        id: playing.id,
        title: playing.title,
        artist: playing.artist,
        album: playing.album ?? '',
        cover: playing.cover ?? null,
        duration,
        albumId: playing.albumId ?? null,
        mixSongId: playing.mixSongId ?? null,
      },
      playing: !element.paused && !element.ended,
      loading: element.readyState < 3 && !element.paused,
      position: element.currentTime,
      duration,
      volume: element.muted ? 0 : Math.round(element.volume * 100),
      shuffle,
      repeat,
      queue: queue.length,
      index,
      said: trouble || undefined,
    }
    const key = `${playback.playing}:${Math.round(playback.position)}:${playback.volume}:${playing.title}:${trouble}`
    if (key === told) return
    told = key
    post({ type: 'playback', playback })
  }

  let said = ''
  const tellState = () => {
    // Signed in or not: KuGou's own account cookie (`KuGoo`: `KugooID=123&NickName=...`, the site's own
    // `islogined()` reads it), not a `kugouid` cookie (there is none).
    const found = document.cookie.match(/(?:^|;\s*)KuGoo=([^;]*)/)
    let id = ''
    if (found) {
      let value = found[1]
      if (!value.includes('&') && /%3D|%26/i.test(value)) {
        try {
          value = decodeURIComponent(value)
        } catch {}
      }
      const pair = value.split('&').find((part) => part.startsWith('KugooID='))
      id = pair ? pair.slice('KugooID='.length) : ''
    }
    const signedIn = /^\d+$/.test(id) && id !== '0'
    const now = `${signedIn}:${sounding()}`
    if (now === said) return
    said = now
    post({ type: 'state', signedIn, playing: sounding() })
  }

  // --- The app's commands -------------------------------------------------------------------------

  const CONTROLS = {
    play: async (data) => {
      if (data.songs) return start(data)
      wantPlaying = true
      const element = media()
      if (element) return element.play().catch(() => {})
      if (song()) return open(index)
    },
    pause: async () => {
      wantPlaying = false
      media()?.pause()
    },
    next: async () => next(),
    previous: async () => previous(),
    seek: async ({ seconds }) => {
      const element = media()
      if (element && Number.isFinite(seconds)) element.currentTime = Math.max(0, Math.min(seconds, element.duration || seconds))
    },
    volume: async ({ percent }) => {
      const element = media()
      if (!element) return
      const share = Math.max(0, Math.min(1, Number(percent) / 100))
      // Only the level: flipping `muted` on at zero (the fades' start) made KuGou's page stop the song.
      element.volume = share
    },
    shuffle: async ({ on }) => {
      shuffle = Boolean(on)
      if (shuffle && queue.length > 1 && index >= 0) {
        const playing = queue[index]
        const rest = queue.filter((_, at) => at !== index)
        for (let i = rest.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1))
          ;[rest[i], rest[j]] = [rest[j], rest[i]]
        }
        queue = [playing, ...rest]
        index = 0
      }
      keep()
      report()
    },
    repeat: async ({ mode }) => {
      repeat = mode === 'all' || mode === 'one' ? mode : 'off'
      keep()
      report()
    },
    start: async () => {},
  }

  // --- The truck's speakers -----------------------------------------------------------------------

  const cab = window.westplayCabSound?.(() => media(), post)
  // What the cab's speakers are making of the page's sound (the host's log; as QQ Music's).
  let saidCab = ''
  const tellCab = () => {
    const found = media()
    const levels = cab?.level()
    const now = levels
      ? `through the speakers (${found?.tagName.toLowerCase() ?? 'media'})`
      : found
        ? ''
        : 'no media element found'
    if (now && now !== saidCab) post({ speakers: (saidCab = now) })
  }
  if (cab) {
    setInterval(() => {
      cab.tick()
      tellCab()
    }, 250)
  }
  const CAB = {
    speakers: (data) => cab?.speakers(data.speakers),
    head: (data) => cab?.head(data),
    outside: (data) => cab?.outside(data.on, data.distance),
    equalizer: (data) => cab?.equalizer(data),
    spectrum: (data) => cab?.spectrum(data.on),
  }

  window.chrome?.webview?.addEventListener('message', ({ data }) => {
    if (CAB[data?.action]) CAB[data.action](data)
    else CONTROLS[data?.action]?.(data)?.catch?.(() => {})
  })

  // --- A page loaded ------------------------------------------------------------------------------

  const begin = async () => {
    post({ ready: true })
    // A song's page, opened for the song the app asked for: its player starts it (no gesture of ours: the
    // page's own player is asked as its own press would).
    if (!song()) return
    const element = await waitForMedia()
    if (!element) {
      trouble = 'unplayable'
      report()
      return
    }
    for (const name of ['play', 'pause', 'ended', 'timeupdate', 'loadedmetadata', 'volumechange']) {
      element.addEventListener(name, () => report())
    }
    // The app asked for it, and KuGou's player paused it on its own (it does so a moment after a play()
    // asked from outside): asked again, as long as the app wants it playing.
    element.addEventListener('pause', () => {
      if (!wantPlaying || element.ended) return
      setTimeout(() => {
        if (wantPlaying && element.paused && !element.ended) element.play().catch(() => {})
      }, 150)
    })
    wantPlaying = true
    // The page's own player starts the song; a play() asked while it does is interrupted (that's not a song
    // that can't play). Only a song still paused after a moment is asked again, and said so if that won't play.
    await sleep(1200)
    if (element.paused) {
      try {
        await element.play()
      } catch (error) {
        if (error?.name !== 'AbortError') trouble = 'unplayable'
      }
    }
    if (!element.paused) trouble = ''
    report()
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') begin()
  else addEventListener('DOMContentLoaded', begin, { once: true })

  setInterval(() => {
    report()
    tellState()
    // A song the app wants playing that is paused and not ended (the page stopped it, or a resume was cut
    // off): asked again, at most once a second, until it sounds.
    const element = media()
    if (wantPlaying && element && element.paused && !element.ended) {
      const now = Date.now()
      if (now - lastResume >= 800) {
        lastResume = now
        element.play().catch(() => {})
      }
    }
  }, 1000)
})()
