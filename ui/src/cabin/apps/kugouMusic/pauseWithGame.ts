import { type MusicPlayer, pauseMusicWithGame } from '../musicWithGame'
import { pause, playingNow, resume, setVolume, skip, useKugouMusic } from './kugouMusic'

/**
 * KuGou Music with the game (`musicWithGame.ts`): the same rule as the other players'. It plays only here
 * (its own page, in the hidden WebView): nothing of it plays elsewhere.
 */
export const kugouMusicPlayer: MusicPlayer = {
  name: 'kugou music',
  playingHere: playingNow,
  pauseHere: pause,
  resumeHere: resume,
  volume: () => {
    const volume = useKugouMusic.getState().playback?.volume
    return volume == null ? null : volume / 100
  },
  sendVolume: (share) => setVolume(share),
  setVolume: (share) => setVolume(share, true),
  skip,
  subscribe: (changed) => {
    const sounding = (playback: ReturnType<typeof useKugouMusic.getState>['playback']) =>
      Boolean(playback?.playing && !playback.loading)
    return useKugouMusic.subscribe((music, before) => changed(sounding(music.playback) && !sounding(before.playback)))
  },
}

/** Pauses KuGou Music with the game, and stops it as the truck's electrics go off, from now on. Returns the
 * function that stops it. */
export function pauseKugouMusicWithGame(): () => void {
  return pauseMusicWithGame(kugouMusicPlayer)
}
