import { useEffect, useState } from 'react'

import type { KugouMusicTrack } from '../../../shared/host'
import { ask, openTab, openView, refreshFavorites, signIn, type Item, type View, useAsked, useKugouMusic } from './kugouMusic'
import { FavoriteGlyph, RefreshGlyph } from './glyphs'
import { Feature, PageHead, PlayAll, Shelf, SongShelf, TrackRow, Waiting } from './parts'
import { useKugouMusicWords } from './words'

/**
 * KuGou Music's pages: Home (its charts and the account's picks), a search's results, and a chart's page. Each
 * asks the host for what it shows — KuGou's own API is read there — and holds no more of it than that.
 */

/** Home: KuGou's charts. */
export function Home({ shown }: { shown: boolean }) {
  const words = useKugouMusicWords()
  // Shown again: asked again (its charts change as the day does).
  const [times, setTimes] = useState(0)
  useEffect(() => {
    if (shown) setTimes((n) => n + 1)
  }, [shown])
  const { answer, failed, retry } = useAsked({ ask: 'home' }, times)
  if (!answer) return <Waiting failed={failed} retry={retry} />
  return (
    <div className="kg-page">
      <div className="kg-features">
        <Feature
          tone="daily"
          title={words.daily}
          by={words.dailyBy}
          glyph="♪"
          onClick={() => openView({ type: 'daily' })}
        />
        <Feature
          tone="favorites"
          title={words.favorites}
          by={words.favoritesBy}
          glyph={<FavoriteGlyph size={54} active />}
          onClick={() => openTab('favorites')}
        />
      </div>
      {answer.shelves.map((shelf) => (
        <Shelf key={shelf.title} title={shelf.title} items={shelf.items} tracks={shelf.tracks} />
      ))}
      {!answer.shelves.length && <p className="kg-none">{words.noRecommendations}</p>}
    </div>
  )
}

/** The signed-in account's songs for today (KuGou's daily recommendations), thirty, the same all day. */
export function Daily() {
  const words = useKugouMusicWords()
  const signedIn = useKugouMusic((state) => state.signedIn)
  // Asked afresh when the page opens: the day's songs change with the day.
  const { answer, failed, retry } = useAsked(signedIn === true ? { ask: 'daily' } : null, 1)
  if (signedIn !== true) {
    return (
      <div className="kg-none">
        <p>{words.signInForDaily}</p>
        <button className="kg-retry" onClick={() => signIn()}>
          {words.signIn}
        </button>
      </div>
    )
  }
  if (!answer) return <Waiting failed={failed} retry={retry} />
  return (
    <div className="kg-page">
      <h2 className="kg-shelf-title">{words.daily}</h2>
      {answer.length ? (
        <>
          <PlayAll tracks={answer} />
          <div className="kg-songs">
            {answer.map((track, at) => (
              <TrackRow key={`${track.id}:${at}`} track={track} tracks={answer} at={at} />
            ))}
          </div>
        </>
      ) : (
        <p className="kg-none">{words.noDaily}</p>
      )}
    </div>
  )
}

/** Search: what was asked, as songs. */
export function Results({ query }: { query: string }) {
  const words = useKugouMusicWords()
  const { answer, failed, retry } = useAsked({ ask: 'search', query })
  if (!answer) return <Waiting failed={failed} retry={retry} />
  if (!answer.songs.length) return <p className="kg-none">{words.nothingFound(query)}</p>
  return (
    <div className="kg-page">
      <SongShelf title={words.songsRow} tracks={answer.songs} />
    </div>
  )
}

/** The signed-in account's cloud "I like" songs. */
export function Favorites() {
  const words = useKugouMusicWords()
  const signedIn = useKugouMusic((state) => state.signedIn)
  const tracks = useKugouMusic((state) => state.favoriteTracks)
  const loading = useKugouMusic((state) => state.favoritesLoading)
  const said = useKugouMusic((state) => state.favoritesSaid)

  if (signedIn !== true) {
    return (
      <div className="kg-none">
        <p>{words.signInForFavorites}</p>
        <button className="kg-retry" onClick={() => signIn()}>
          {words.signIn}
        </button>
      </div>
    )
  }

  return (
    <div className="kg-page">
      <header className="kg-favorites-head">
        <h2 className="kg-shelf-title">{words.favorites}</h2>
        <button
          className="kg-favorites-refresh"
          aria-label={words.refreshFavorites}
          disabled={loading}
          onClick={() => void refreshFavorites()}
        >
          <RefreshGlyph size={16} />
        </button>
      </header>
      {said && !tracks.length && !loading ? (
        <div className="kg-none">
          <p className="kg-favorite-error" role="status">{said}</p>
          <button className="kg-retry" onClick={() => void refreshFavorites()}>
            {words.retry}
          </button>
        </div>
      ) : loading && !tracks.length ? (
        <Waiting failed={false} retry={() => void refreshFavorites()} />
      ) : tracks.length ? (
        <>
          {said && <p className="kg-favorite-error" role="status">{said}</p>}
          <PlayAll tracks={tracks} />
          <div className="kg-songs">
            {tracks.map((track, at) => (
              <TrackRow key={`${track.id}:${at}`} track={track} tracks={tracks} at={at} />
            ))}
          </div>
        </>
      ) : (
        <p className="kg-none">{words.noFavorites}</p>
      )}
    </div>
  )
}

/** A chart's page: its songs, its own order (a hundred at a page, then the next). */
export function Chart({ item }: { item: Item }) {
  const words = useKugouMusicWords()
  const first = useAsked({ ask: 'chart', id: item.id })
  // Its songs come a hundred at a time: each page asked after, and added as it comes.
  const [more, setMore] = useState<{ tracks: KugouMusicTrack[]; more: boolean } | null>(null)
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    if (page === 0) {
      setMore(null)
      return
    }
    let current = true
    setLoading(true)
    ask({ ask: 'chart', id: item.id, page })
      .then((next) => {
        if (!current) return
        setMore((before) => {
          const known = before?.tracks ?? first.answer?.tracks ?? []
          const added = next.tracks.filter((track) => !known.some((each) => each.id === track.id))
          return { tracks: [...known, ...added], more: next.more }
        })
      })
      .catch(() => {})
      .finally(() => {
        if (current) setLoading(false)
      })
    return () => {
      current = false
    }
    // The first answer stands for the page's own songs; asking again is the page's `page` alone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id, page])
  if (!first.answer) return <Waiting failed={first.failed} retry={first.retry} />
  const tracks = more?.tracks ?? first.answer.tracks
  const hasMore = more?.more ?? first.answer.more
  return (
    <div className="kg-page">
      <PageHead item={{ ...first.answer.item, title: item.title || first.answer.item.title, image: item.image }} note={words.songs(tracks.length)} />
      <PlayAll tracks={tracks} />
      <div className="kg-songs">
        {tracks.map((track, at) => (
          <TrackRow key={`${track.id}:${at}`} track={track} tracks={tracks} at={at} ranked />
        ))}
      </div>
      {hasMore && (
        <button className="kg-more" onClick={() => setPage((n) => n + 1)} disabled={loading}>
          {loading ? words.loading : words.loadMore}
        </button>
      )}
      {!tracks.length && <p className="kg-none">{words.emptyChart}</p>}
    </div>
  )
}

/** A page of the app's own, by what it is. */
export function Page({ view }: { view: View }) {
  switch (view.type) {
    case 'chart':
      return <Chart key={view.item.id} item={view.item} />
    case 'results':
      return <Results key={view.query} query={view.query} />
    case 'daily':
      return <Daily />
  }
}
