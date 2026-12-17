import { capital, deletedWith, type Key, type Language, type Layer, otherLanguage, typedWith } from './layouts'

/** Shift: off, for the next letter only, or locked on (caps lock, by tapping it twice). */
export type Shift = 'off' | 'once' | 'locked'

export interface KeyboardState {
  layer: Layer
  shift: Shift
  /** The keyboard showing: the language's own, or English's (the globe key goes between them). */
  language: Language
  /** The language's own keyboard. */
  own: Language
  /** When shift was last tapped (ms), to tell a double tap. */
  shiftTappedAt: number | null
  /** The pinyin being composed (Chinese, `language === 'zh'`): not yet in the field's text, '' when none. */
  composing: string
  /** Which page of the composition's candidates shows (the bar above the keyboard). */
  candidatePage: number
}

/** How soon after the first a second tap on shift locks it, ms (iOS's feel). */
export const DOUBLE_TAP_MS = 350

export function initialKeyboard(language: Language, own: Language = language): KeyboardState {
  return { layer: 'letters', shift: 'off', language, own, shiftTappedAt: null, composing: '', candidatePage: 0 }
}

/** What a key press does: the keyboard and text after it, and whether it submits or puts the keyboard away. */
export interface Outcome {
  state: KeyboardState
  text: string
  submit?: boolean
  hide?: boolean
}

/** Presses `key` (at `at`, ms) with `text` typed so far. */
export function press(state: KeyboardState, text: string, key: Key, at: number): Outcome {
  // One shift press is spent on the next character (a character it changes, or not).
  const spent = state.shift === 'once' ? { ...state, shift: 'off' as const } : state
  switch (key.kind) {
    case 'char': {
      // Chinese: the letters layer's letters build the pinyin up, not yet in the field's text.
      if (state.language === 'zh' && state.layer === 'letters' && /^[a-z]$/i.test(key.char)) {
        return { state: { ...spent, composing: spent.composing + key.char.toLowerCase(), candidatePage: 0 }, text }
      }
      // Any other character ends the pinyin: its letters go in as they were typed, before the character.
      const before = spent.composing ? text + spent.composing : text
      const letter = state.layer === 'letters' && state.shift !== 'off'
      return {
        state: { ...spent, composing: '', candidatePage: 0 },
        text: typedWith(state.language, before, letter ? capital(key.char, state.language) : key.char),
      }
    }
    case 'space':
      // As on the iPhone, a space after numbers or symbols brings the letters back. With pinyin waiting, its
      // letters go in as typed (the store takes the first candidate when there is one, before this).
      return {
        state: { ...state, layer: 'letters', composing: '', candidatePage: 0 },
        text: state.composing ? `${text}${state.composing} ` : `${text} `,
      }
    case 'delete':
      if (state.composing) {
        return { state: { ...state, composing: state.composing.slice(0, -1), candidatePage: 0 }, text }
      }
      return { state, text: deletedWith(state.language, text) ?? withoutLast(text) }
    case 'shift': {
      const doubleTap =
        state.shift === 'once' && state.shiftTappedAt !== null && at - state.shiftTappedAt <= DOUBLE_TAP_MS
      const shift: Shift = doubleTap ? 'locked' : state.shift === 'off' ? 'once' : 'off'
      return { state: { ...state, shift, shiftTappedAt: at }, text }
    }
    case 'layer':
      return { state: { ...state, layer: key.to, shift: 'off' }, text }
    case 'globe':
      // Switched: the pinyin goes in as it was typed, and the keyboard goes to the other language.
      return {
        state: {
          ...state,
          language: otherLanguage(state.language, state.own),
          layer: 'letters',
          shift: 'off',
          composing: '',
          candidatePage: 0,
        },
        text: state.composing ? text + state.composing : text,
      }
    case 'return':
      // With pinyin waiting, the first press types it out; the next submits.
      if (state.composing) {
        return { state: { ...state, composing: '', candidatePage: 0 }, text: text + state.composing }
      }
      return { state, text, submit: true }
    case 'hide':
      return {
        state: { ...state, composing: '', candidatePage: 0 },
        text: state.composing ? text + state.composing : text,
        hide: true,
      }
  }
}

/** The keyboard and text after choosing `word` for the first `matched` letters of the pinyin being composed. */
export function chosen(state: KeyboardState, text: string, word: string, matched: number): Outcome {
  return { state: { ...state, composing: state.composing.slice(matched), candidatePage: 0 }, text: text + word }
}

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

/** The text without its last character as the reader sees it (a flag or an accented letter is one). */
export function withoutLast(text: string): string {
  let last = 0
  for (const { index } of graphemes.segment(text)) last = index
  return text.slice(0, last)
}

/** The text without its last word and the spaces after it (Ctrl+Backspace on the player's own keyboard). */
export function withoutLastWord(text: string): string {
  return text.replace(/\S*\s*$/u, '')
}
