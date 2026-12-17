import { useEffect, useState } from 'react'

import { TextField } from '../../keyboard/TextField'
import { useKeyboard } from '../../keyboard/store'
import { go } from '../../state/store'
import { BackGlyph, NextGlyph, PauseGlyph, PlayGlyph } from './glyphs'
import { NowPlaying } from './NowPlaying'
import { Favorites, Home, Page } from './pages'
import { clock } from './parts'
import {
  goBack,
  keepKugouMusic,
  next,
  openTab,
  playOrPause,
  putKugouMusicAwayWhenIdle,
  refreshFavorites,
  searchFor,
  signIn,
  startKugouMusic,
  type Tab,
  useKugouMusic,
  type View,
} from './kugouMusic'
import { useKugouMusicWords } from './words'
import './kugouMusic.css'

const FIELD = 'kugou-music-search'

const TABS: Tab[] = ['home', 'search', 'favorites']

/**
 * KuGou Music, as the cab shows it: Home (its charts), Search, and the pages opened over them (a chart) — the
 * whole app on the cab alone, as the other players', its web player in a hidden WebView playing what's
 * picked. Over it all Now Playing; at the foot, the song playing while its pages are read.
 */
export function KugouMusicApp() {
  const words = useKugouMusicWords()
  const tab = useKugouMusic((state) => state.tab)
  const views = useKugouMusic((state) => state.views)
  const signedIn = useKugouMusic((state) => state.signedIn)
  const playback = useKugouMusic((state) => state.playback)
  const favoritesSaid = useKugouMusic((state) => state.favoritesSaid)
  const nowPlaying = useKugouMusic((state) => state.nowPlaying)
  const [query, setQuery] = useState('')
  const typing = useKeyboard((state) => state.field?.id === FIELD)

  // Its page, running hidden from the moment the app opens; put away once the app has been closed a while
  // with nothing playing (KuGou's own page is heavy).
  useEffect(() => {
    keepKugouMusic()
    startKugouMusic()
    return putKugouMusicAwayWhenIdle
  }, [])

  const top = views.length ? views[views.length - 1] : null
  // Search's field is its page: typing there is searching.
  useEffect(() => {
    if (typing) useKugouMusic.setState({ tab: 'search' })
  }, [typing])
  useEffect(() => {
    if (signedIn === true) void refreshFavorites()
  }, [signedIn])

  const back = () => {
    if (!goBack()) go({ type: 'pressHome' })
  }
  const tabBar = !top

  return (
    <section className="app-panel kg-app">
      <header className="kg-top">
        {top && (
          <button className="kg-back" aria-label={words.back} onClick={back}>
            <BackGlyph size={18} />
          </button>
        )}
        {tabBar ? (
          <nav className="kg-tabs">
            {TABS.map((each) => (
              <button
                key={each}
                className={`kg-tab${tab === each ? ' kg-tab-on' : ''}`}
                onClick={() => openTab(each)}
              >
                {tabName(each, words)}
              </button>
            ))}
          </nav>
        ) : (
          <span className="kg-top-title">{top ? viewTitle(top, words) : tabName(tab, words)}</span>
        )}
        {signedIn === false && (
          <button className="kg-sign-in" onClick={() => signIn()}>
            {words.signIn}
          </button>
        )}
      </header>

      <main className="kg-body">
        {tab === 'search' && (
          <div className="kg-search-field">
            <TextField
              id={FIELD}
              value={query}
              onChange={setQuery}
              onSubmit={() => searchFor(query)}
              hint={words.searchHint}
              label={words.searchLabel}
              returnKind="search"
              autoSelect
            />
          </div>
        )}
        {top ? (
          <Page view={top} />
        ) : tab === 'home' ? (
          <Home shown />
        ) : tab === 'favorites' ? (
          <Favorites />
        ) : (
          <SearchStart query={query} />
        )}
      </main>

      {playback?.said && (
        <div className="kg-said" role="status">
          {playback.said === 'subscription' ? words.needsVip : words.cannotPlay}
        </div>
      )}
      {favoritesSaid && tab !== 'favorites' && (
        <div className="kg-favorite-error" role="status">
          {favoritesSaid}
        </div>
      )}

      {playback?.track && !nowPlaying && (
        <button className="kg-mini" onClick={() => useKugouMusic.setState({ nowPlaying: true })}>
          <span className="kg-mini-cover" style={{ background: playback.track.cover ? undefined : '#26262e' }}>
            {playback.track.cover && <img src={playback.track.cover} alt="" />}
          </span>
          <span className="kg-mini-words">
            <span className="kg-mini-title">{playback.track.title}</span>
            <span className="kg-mini-by">{playback.track.artist}</span>
          </span>
          <span className="kg-mini-time">{clock(playback.duration)}</span>
          <span
            className="kg-mini-play"
            role="button"
            aria-label={playback.playing ? words.pause : words.play}
            onClick={(event) => {
              event.stopPropagation()
              playOrPause()
            }}
          >
            {playback.playing ? <PauseGlyph size={14} /> : <PlayGlyph size={14} />}
          </span>
          <span
            className="kg-mini-next"
            role="button"
            aria-label={words.next}
            onClick={(event) => {
              event.stopPropagation()
              next()
            }}
          >
            <NextGlyph size={14} />
          </span>
        </button>
      )}

      {nowPlaying && <NowPlaying />}
    </section>
  )
}

/** Search's page before a search: what it's for. */
function SearchStart({ query }: { query: string }) {
  const words = useKugouMusicWords()
  return (
    <div className="kg-none kg-search-start">
      <p>{words.searchStart}</p>
      {query.trim() && (
        <button className="kg-retry" onClick={() => searchFor(query)}>
          {words.searchFor(query.trim())}
        </button>
      )}
    </div>
  )
}

function tabName(tab: Tab, words: ReturnType<typeof useKugouMusicWords>): string {
  switch (tab) {
    case 'home':
      return words.home
    case 'search':
      return words.search
    case 'favorites':
      return words.favorites
  }
}

function viewTitle(view: View, words: ReturnType<typeof useKugouMusicWords>): string {
  switch (view.type) {
    case 'chart':
      return view.item.title
    case 'results':
      return `“${view.query}”`
    case 'daily':
      return words.daily
  }
}
