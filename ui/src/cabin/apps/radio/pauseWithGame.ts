import { type MusicPlayer, pauseMusicWithGame } from '../musicWithGame'
import { pause, resume, setVolume, useRadio, wantsPlaying } from './radio'

/**
 * Radio with the game (`musicWithGame.ts`): the same rule as the other players'. It plays in the cab's own
 * page (an audio element): nothing of it plays elsewhere. A station playing as the electrics cut is picked
 * up again once they're back (a fresh connection to the live stream).
 */
export const radioPlayer: MusicPlayer = {
  name: 'radio',
  playingHere: wantsPlaying,
  pauseHere: pause,
  resumeHere: resume,
  volume: () => useRadio.getState().volume / 100,
  sendVolume: (share) => setVolume(share),
  setVolume: (share) => setVolume(share, true),
  // A live stream has no next or previous: the keybind's Back does nothing.
  skip: () => {},
  subscribe: (changed) => {
    const sounding = (playback: ReturnType<typeof useRadio.getState>['playback']) =>
      Boolean(playback?.playing && !playback.loading)
    return useRadio.subscribe((radio, before) => changed(sounding(radio.playback) && !sounding(before.playback)))
  },
}

/** Pauses Radio with the game, and stops it as the truck's electrics go off, from now on. Returns the function
 * that stops it. */
export function pauseRadioWithGame(): () => void {
  return pauseMusicWithGame(radioPlayer)
}
