import { useEffect, useState } from 'react'

import { openRegion, useAsked, useRadio, type View } from './radio'
import { useRegionName } from './names'
import { StationRow, Waiting } from './parts'
import { useRadioWords } from './words'

/**
 * Radio's pages: Home (countries and regions, the most stations first), a country's or region's stations, and
 * a search's stations. Each asks the host for what it shows — Radio Browser's catalogue is read there.
 */

/** Home: countries and regions to pick from. */
export function Home({ shown }: { shown: boolean }) {
  const words = useRadioWords()
  const regionName = useRegionName()
  // Shown again: asked again (the catalogue changes as stations come and go).
  const [times, setTimes] = useState(0)
  useEffect(() => {
    if (shown) setTimes((n) => n + 1)
  }, [shown])
  const { answer, failed, retry } = useAsked({ ask: 'regions' }, times)
  if (!answer) return <Waiting failed={failed} retry={retry} />
  if (!answer.length) return <p className="rd-none">{words.didNotLoad}</p>
  return (
    <div className="rd-page">
      <header className="rd-home-head">
        <h1 className="rd-home-title">{words.regions}</h1>
        <p className="rd-home-note">{words.regionsNote}</p>
      </header>
      <div className="rd-regions">
        {answer.map((region) => (
          <button key={region.code} className="rd-region" onClick={() => openRegion(region)}>
            <span className="rd-region-code">{region.code}</span>
            <span className="rd-region-words">
              <span className="rd-region-name">{regionName(region.code, region.name)}</span>
              <span className="rd-region-count">{words.stations(region.stations)}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

/** A country's or region's stations. */
export function RegionStations({ region }: { region: View & { type: 'region' } }) {
  const words = useRadioWords()
  const regionName = useRegionName()
  const { answer, failed, retry } = useAsked({ ask: 'stations', code: region.region.code })
  if (!answer) return <Waiting failed={failed} retry={retry} />
  return (
    <div className="rd-page">
      <h2 className="rd-list-title">
        {regionName(region.region.code, region.region.name)}
        <span className="rd-list-count">{words.stations(answer.length)}</span>
      </h2>
      {answer.length ? (
        <div className="rd-stations">
          {answer.map((station, at) => (
            <StationRow key={`${station.id}:${at}`} station={station} />
          ))}
        </div>
      ) : (
        <p className="rd-none">{words.emptyRegion}</p>
      )}
    </div>
  )
}

/** Search: what was asked (a name, a frequency, a genre), as stations. */
export function Results({ query }: { query: string }) {
  const words = useRadioWords()
  const { answer, failed, retry } = useAsked({ ask: 'search', query })
  if (!answer) return <Waiting failed={failed} retry={retry} />
  if (!answer.length) return <p className="rd-none">{words.nothingFound(query)}</p>
  return (
    <div className="rd-page">
      <h2 className="rd-list-title">
        “{query}”<span className="rd-list-count">{words.stations(answer.length)}</span>
      </h2>
      <div className="rd-stations">
        {answer.map((station, at) => (
          <StationRow key={`${station.id}:${at}`} station={station} />
        ))}
      </div>
    </div>
  )
}

/** Favorites: the stations kept on this computer, the newest first (nothing asked of the catalogue: they're
 * held here). */
export function Favorites() {
  const words = useRadioWords()
  const favorites = useRadio((state) => state.favorites)
  if (!favorites.length) {
    return (
      <div className="rd-none">
        <p>{words.noFavorites}</p>
        <p className="rd-hint">{words.favoritesHint}</p>
      </div>
    )
  }
  return (
    <div className="rd-page">
      <h2 className="rd-list-title">
        {words.favorites}
        <span className="rd-list-count">{words.stations(favorites.length)}</span>
      </h2>
      <div className="rd-stations">
        {favorites.map((station) => (
          <StationRow key={station.id} station={station} />
        ))}
      </div>
    </div>
  )
}

/** A page of the app's own, by what it is. */
export function Page({ view }: { view: View }) {
  switch (view.type) {
    case 'region':
      return <RegionStations key={view.region.code} region={view} />
    case 'results':
      return <Results key={view.query} query={view.query} />
  }
}
