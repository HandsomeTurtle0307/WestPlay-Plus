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
  const was = kept()
  let queue = Array.isArray(was.queue) ? was.queue : []
  let index = Number.isInteger(was.index) ? was.index : -1
  let shuffle = Boolean(was.shuffle)
  let repeat = was.repeat === 'all' || was.repeat === 'one' ? was.repeat : 'off'
  // The level the app asked for (0 to 1), kept across song pages: its own page sets the element's volume as
  // it likes (a new song starts it at KuGou's level), so the app's own is put back whenever it differs.
  let volumeWanted =
    typeof was.volume === 'number' && Number.isFinite(was.volume) ? Math.min(1, Math.max(0, was.volume)) : null
  let trouble = ''

  const keep = () =>
    sessionStorage.setItem(KEPT, JSON.stringify({ queue, index, shuffle, repeat, volume: volumeWanted }))

  const song = () => (index >= 0 && index < queue.length ? queue[index] : null)
  // A song's page (what `open` loads): only there its player runs. The home page shares the session, and
  // a song kept there isn't one for it to start.
  const onSongPage = () =>
    Boolean(song()) && (location.pathname.startsWith('/song') || /(^|[#&?])hash=/.test(location.href))
  // Whether the app asked for the sound now: KuGou's own page sometimes pauses the element right after it
  // was asked to play (resuming after the game paused, a camera cut), leaving it stopped for good; while
  // this is true the player is asked to play again. A pause the app asked for clears it.
  let wantPlaying = false
  // The list finished (its last song ended, nothing more to play) until a song plays again: the host then
  // stops asking it to play.
  let done = false
  let lastResume = 0

  // --- Its page's player --------------------------------------------------------------------------

  const media = () => document.querySelector('audio')
  // The element at the app's level (a page that changed it on its own is put back at once).
  const applyVolume = (element = media()) => {
    if (!element || volumeWanted === null) return
    if (Math.abs(element.volume - volumeWanted) > 0.005) element.volume = volumeWanted
    // The page muted it on its own: the app's level is meant to be heard (the app mutes at zero by volume).
    if (volumeWanted > 0 && element.muted) element.muted = false
  }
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
  // Whether the wait for its player is over (the page loaded, no song element: a new play opens it again).
  let mediaWaitOver = false

  // A song's page, opened in this window: the page's own player, which is the one that can play it.
  const open = (at) => {
    index = at
    trouble = ''
    done = false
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
    const first = Math.max(0, Math.min(Number(at) || 0, list.length - 1))
    open(shuffle ? shuffledFrom(first) : first)
  }

  // Shuffled: the song at `at` first, the rest dealt in a new order after it (`at` the queue's new first).
  const shuffledFrom = (at) => {
    if (!shuffle || queue.length < 2) return at
    const first = queue[at]
    if (!first) return at
    const rest = queue.filter((_, where) => where !== at)
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[rest[i], rest[j]] = [rest[j], rest[i]]
    }
    queue = [first, ...rest]
    return 0
  }

  const next = () => {
    if (!queue.length) return false
    if (repeat === 'one') {
      open(index)
      return true
    }
    const at = index + 1
    if (at < queue.length) {
      open(at)
      return true
    }
    if (repeat === 'all') {
      open(shuffle ? shuffledFrom(0) : 0)
      return true
    }
    // The list's end, it doesn't repeat: nothing more to play. A Next pressed while the last song still
    // plays leaves it playing (it's only done when that song played to its end).
    if (media()?.ended) {
      done = true
      wantPlaying = false
      report()
    }
    return false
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
      ended: element.ended,
      loading: element.readyState < 3 && !element.paused,
      done,
      position: element.currentTime,
      duration,
      volume: element.muted ? 0 : Math.round(element.volume * 100),
      shuffle,
      repeat,
      queue: queue.length,
      index,
      said: trouble || undefined,
    }
    const key = `${playback.playing}:${playback.ended}:${playback.loading}:${done}:${Math.round(playback.position)}:${playback.volume}:${playing.title}:${trouble}`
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
      // Only a song's page has a song's player; the home page runs none of this.
      if (!onSongPage()) return
      wantPlaying = true
      done = false
      const element = media()
      if (element) {
        // Once its own page gave a song that can't play, the address it held is no good: a page loaded
        // anew asks for it afresh (pressing play again recovers it, as a song picked again does).
        if (trouble === 'unplayable') {
          trouble = ''
          return open(index)
        }
        try {
          await element.play()
        } catch (error) {
          if (error?.name !== 'AbortError') {
            trouble = 'unplayable'
            report()
          }
        }
        return
      }
      // Still loading its player: the page's own start will play it (opening it again would reload it).
      if (song() && mediaWaitOver) return open(index)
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
      const share = Math.min(1, Math.max(0, Number(percent) / 100))
      if (!Number.isFinite(share)) return
      // Only the level: flipping `muted` on at zero (the fades' start) made KuGou's page stop the song. Kept
      // even before its player is there: the song's page applies it as its element comes.
      volumeWanted = share
      keep()
      applyVolume()
    },
    shuffle: async ({ on }) => {
      shuffle = Boolean(on)
      if (shuffle && queue.length > 1 && index >= 0) index = shuffledFrom(index)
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
    // page's own player is asked as its own press would). The home page keeps the session but plays nothing.
    if (!onSongPage()) return
    // What the app wants (play or pause) the host tells it again as the page says it's ready: a Pause that
    // came while this page was loading is the one that counts (nothing plays under a paused game).
    const element = await waitForMedia()
    mediaWaitOver = true
    if (!element) {
      trouble = 'unplayable'
      report()
      return
    }
    applyVolume(element)
    for (const name of ['play', 'pause', 'ended', 'timeupdate', 'loadedmetadata']) {
      element.addEventListener(name, () => report())
    }
    // KuGou's own player puts the element's volume to its own level (a new song's page, its player starting):
    // the app's level goes back on at once, then it's reported.
    element.addEventListener('volumechange', () => {
      applyVolume(element)
      report()
    })
    // The song done: on to the next the queue has (a new page, which starts it), or quiet at the list's end.
    element.addEventListener('ended', () => {
      if (wantPlaying) next()
    })
    // The app asked for it, and KuGou's player paused it on its own (it does so a moment after a play()
    // asked from outside): asked again, as long as the app wants it playing.
    element.addEventListener('pause', () => {
      if (!wantPlaying || element.ended) return
      setTimeout(() => {
        if (wantPlaying && element.paused && !element.ended) element.play().catch(() => {})
      }, 150)
    })
    // The page's own player starts the song; a play() asked while it does is interrupted (that's not a song
    // that can't play). Only a song still paused after a moment is asked again, and said so if that won't play.
    await sleep(1200)
    if (element.paused && wantPlaying) {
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
    applyVolume()
    report()
    tellState()
    // A song the app wants playing that is paused and not ended (the page stopped it, or a resume was cut
    // off): asked again, at most once a second, until it sounds.
    const element = media()
    if (wantPlaying && onSongPage() && element && element.paused && !element.ended) {
      const now = Date.now()
      if (now - lastResume >= 800) {
        lastResume = now
        element.play().catch(() => {})
      }
    }
  }, 1000)
})()
