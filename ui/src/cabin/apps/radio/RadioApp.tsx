import { useEffect, useState } from 'react'

import { TextField } from '../../keyboard/TextField'
import { useKeyboard } from '../../keyboard/store'
import { go } from '../../state/store'
import { BackGlyph, PlayGlyph, PauseGlyph } from './glyphs'
import { NowPlaying } from './NowPlaying'
import { Favorites, Home, Page } from './pages'
import { StationMark } from './parts'
import { useRegionName } from './names'
import {
  goBack,
  openTab,
  playOrPause,
  requestRelay,
  searchFor,
  type Tab,
  useRadio,
  type View,
} from './radio'
import { useRadioWords } from './words'
import './radio.css'

const FIELD = 'radio-search'

const TABS: Tab[] = ['home', 'search', 'favorites']

/**
 * Radio, as the cab shows it: Home (countries and regions), Search (a station's name or frequency), and the
 * pages opened over them (a country's stations, a search's results). Nothing to sign in to, nothing running
 * hidden: the stream plays in the cab's own page. Over it all Now Playing; at the foot, the station playing
 * while its pages are read.
 */
export function RadioApp() {
  const words = useRadioWords()
  const regionName = useRegionName()
  const tab = useRadio((state) => state.tab)
  const views = useRadio((state) => state.views)
  const playback = useRadio((state) => state.playback)
  const nowPlaying = useRadio((state) => state.nowPlaying)
  const [query, setQuery] = useState('')
  const typing = useKeyboard((state) => state.field?.id === FIELD)

  const top = views.length ? views[views.length - 1] : null
  // Search's field is its page: typing there is searching.
  useEffect(() => {
    if (typing) useRadio.setState({ tab: 'search' })
  }, [typing])
  // The host's relay (plain-HTTP stations and HLS go through it): its port asked for again as the app opens,
  // in case the page loaded before the host answered.
  useEffect(() => {
    requestRelay()
  }, [])

  const back = () => {
    if (!goBack()) go({ type: 'pressHome' })
  }
  const tabBar = !top

  return (
    <section className="app-panel rd-app">
      <header className="rd-top">
        {top && (
          <button className="rd-back" aria-label={words.back} onClick={back}>
            <BackGlyph size={28} />
          </button>
        )}
        {tabBar ? (
          <nav className="rd-tabs">
            {TABS.map((each) => (
              <button
                key={each}
                className={`rd-tab${tab === each ? ' rd-tab-on' : ''}`}
                onClick={() => openTab(each)}
              >
                {each === 'home' ? words.home : each === 'search' ? words.search : words.favorites}
              </button>
            ))}
          </nav>
        ) : (
          <span className="rd-top-title">{top ? viewTitle(top, regionName) : ''}</span>
        )}
      </header>

      <main className="rd-body">
        {tab === 'search' && (
          <div className="rd-search-field">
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

      {playback && !nowPlaying && (
        <button className="rd-mini" onClick={() => useRadio.setState({ nowPlaying: true })}>
          <StationMark station={playback.station} size="row" />
          <span className="rd-mini-words">
            <span className="rd-mini-title">{playback.station.name}</span>
            <span className="rd-mini-by">
              {playback.said
                ? words.cannotPlay
                : playback.playing && playback.loading
                  ? words.buffering
                  : regionName(playback.station.countryCode, playback.station.country)}
            </span>
          </span>
          <span
            className="rd-mini-play"
            role="button"
            aria-label={playback.playing ? words.pause : words.play}
            onClick={(event) => {
              event.stopPropagation()
              playOrPause()
            }}
          >
            {playback.playing ? <PauseGlyph size={18} /> : <PlayGlyph size={18} />}
          </span>
        </button>
      )}

      {nowPlaying && <NowPlaying />}
    </section>
  )
}

/** Search's page before a search: what it's for. */
function SearchStart({ query }: { query: string }) {
  const words = useRadioWords()
  return (
    <div className="rd-none rd-search-start">
      <p>{words.searchStart}</p>
      {query.trim() && (
        <button className="rd-retry" onClick={() => searchFor(query)}>
          {words.searchFor(query.trim())}
        </button>
      )}
    </div>
  )
}

function viewTitle(view: View, regionName: (code: string, fallback: string) => string): string {
  switch (view.type) {
    case 'region':
      return regionName(view.region.code, view.region.name)
    case 'results':
      return `“${view.query}”`
  }
}
