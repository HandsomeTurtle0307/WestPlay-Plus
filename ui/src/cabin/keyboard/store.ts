import { create } from 'zustand'
import type { TypedEvent, TypingState } from '../../shared/host'
import { CANDIDATES_PER_PAGE, type Candidate, candidatesFor, loadChinese } from './pinyin'
import type { Language } from './layouts'
import { chosen, initialKeyboard, type KeyboardState, press, withoutLastWord } from './editing'
import type { Key, ReturnKind } from './layouts'

/** The text field being typed into: how to read and change its text, and what its return key does. */
export interface Typing {
  id: string
  returnKind: ReturnKind
  read(): string
  write(text: string): void
  submit(): void
}

interface KeyboardStore {
  /** The field the keyboard types into, `null` when the keyboard is away. */
  field: Typing | null
  /** That field's selection: a number that changes with every selection (0: none), so the player's own
   * keyboard types only into a field selected while the truck stood still (the game plugin decides). */
  selection: number
  keys: KeyboardState
  /** The pinyin being composed's candidates, as the dictionary has them (none while it loads or with no pinyin). */
  candidates: Candidate[]
  /** The language the player switched the keyboard to (the globe key), for the rest of the session. */
  chosen: Language | null
  /** Whether the player's own keyboard types into the field (the host says). */
  physical: TypingState
  /** The last character typed on the player's own keyboard, for its key to light up (a new `id` each). */
  flash: { char: string; id: number } | null
  /** Starts typing into `field` (selecting it): the keyboard comes up, in `language` (the game's) unless
   * the player switched it. */
  attach(field: Typing, language: Language): void
  /** Stops typing into the field `id`, if the keyboard types into it: the keyboard goes away. */
  detach(id: string): void
  /** A key of the keyboard, pressed at `at` (ms). */
  press(key: Key, at?: number): void
  /** Takes the candidate at `index` of the composition's list. */
  choose(index: number): void
  /** Turns the candidates' page (`-1` back, `1` on); nothing past the ends. */
  pageCandidates(by: number): void
  /** What the player typed on their own keyboard. */
  typed(event: TypedEvent): void
}

let selections = 0

/** How many candidates the bar shows for the composition, from the dictionary: none while it's still loading (the
 * load starts); they show as it arrives, if the pinyin is still being composed. */
const settle = (keys: KeyboardState, get: () => KeyboardStore, set: (state: Partial<KeyboardStore>) => void) => {
  const found = candidatesFor(keys.composing)
  if (found !== null) return found
  void loadChinese().then(() => {
    const now = get().keys
    if (now.composing === keys.composing) set({ candidates: candidatesFor(now.composing) ?? [] })
  })
  return []
}

export const useKeyboard = create<KeyboardStore>()((set, get) => ({
  field: null,
  selection: 0,
  keys: initialKeyboard('en'),
  candidates: [],
  chosen: null,
  physical: 'off',
  flash: null,
  attach: (field, language) => {
    const { field: current, chosen } = get()
    // A newly selected field starts on the letters, in the player's language (or English, if they switched to
    // it); one selected again keeps the keyboard as it was. Either way it's a new selection, which the
    // player's own keyboard may type into.
    const selection = ++selections
    const start = chosen === 'en' || chosen === language ? chosen : language
    if (current?.id === field.id) set({ field, selection })
    else set({ field, selection, keys: initialKeyboard(start, language), candidates: [] })
  },
  detach: (id) => {
    if (get().field?.id === id) set({ field: null, selection: 0, keys: { ...get().keys, composing: '', candidatePage: 0 }, candidates: [] })
  },
  press: (key, at = performance.now()) => {
    const { field, keys, candidates } = get()
    if (!field) return
    const pageStart = keys.candidatePage * CANDIDATES_PER_PAGE
    // With pinyin waiting, the space key takes the first candidate of the page shown (when there is one).
    if (keys.composing && key.kind === 'space' && candidates.length) {
      get().choose(pageStart)
      return
    }
    const before = field.read()
    const outcome = press(keys, before, key, at)
    const away = outcome.hide || outcome.submit
    set({
      keys: outcome.state,
      candidates: settle(outcome.state, get, set),
      chosen: key.kind === 'globe' ? outcome.state.language : get().chosen,
      field: away ? null : field,
      selection: away ? 0 : get().selection,
    })
    if (outcome.text !== before) field.write(outcome.text)
    if (outcome.submit) field.submit()
  },
  choose: (index) => {
    const { field, keys, candidates } = get()
    const candidate = candidates[index]
    if (!field || !keys.composing || !candidate) return
    const before = field.read()
    const outcome = chosen(keys, before, candidate.word, candidate.matchedLength)
    set({ keys: outcome.state, candidates: settle(outcome.state, get, set) })
    if (outcome.text !== before) field.write(outcome.text)
  },
  pageCandidates: (by) => {
    const { keys, candidates } = get()
    if (!keys.composing || !candidates.length) return
    const pages = Math.max(1, Math.ceil(candidates.length / CANDIDATES_PER_PAGE))
    const page = Math.min(pages - 1, Math.max(0, keys.candidatePage + by))
    if (page !== keys.candidatePage) set({ keys: { ...keys, candidatePage: page } })
  },
  typed: (event) => {
    const { field, keys, flash } = get()
    if (!field) return
    if ('text' in event) {
      if (keys.language === 'zh') {
        for (const char of event.text) typeChinese(char)
        return
      }
      field.write(field.read() + event.text)
      set({ flash: { char: event.text.slice(-1), id: (flash?.id ?? 0) + 1 } })
      return
    }
    switch (event.key) {
      case 'backspace':
        get().press({ kind: 'delete' })
        break
      case 'wordBackspace':
        // With pinyin waiting, the whole of it goes; the last word typed, otherwise.
        if (get().keys.composing) {
          set({ keys: { ...get().keys, composing: '', candidatePage: 0 }, candidates: [] })
        } else {
          field.write(withoutLastWord(field.read()))
        }
        break
      case 'enter':
        get().press({ kind: 'return' })
        break
      case 'escape':
        // With pinyin waiting, the first press clears it; the next puts the keyboard away.
        if (get().keys.composing) {
          set({ keys: { ...get().keys, composing: '', candidatePage: 0 }, candidates: [] })
        } else {
          get().press({ kind: 'hide' })
        }
        break
    }
  },
}))

/** One character typed on the player's own keyboard while the Chinese keyboard is showing: a letter builds the
 * pinyin up; digits take a candidate of the page shown, space the first of them; anything else types the pinyin
 * out as it was, then the character. */
function typeChinese(char: string): void {
  const { field, keys, candidates } = useKeyboard.getState()
  if (!field) return
  const flash = { char, id: (useKeyboard.getState().flash?.id ?? 0) + 1 }
  if (/^[a-z]$/i.test(char)) {
    const next: KeyboardState = { ...keys, composing: keys.composing + char.toLowerCase(), candidatePage: 0 }
    useKeyboard.setState({
      keys: next,
      candidates: settle(next, useKeyboard.getState, (state) => useKeyboard.setState(state)),
      flash,
    })
    return
  }
  if (keys.composing) {
    const pageStart = keys.candidatePage * CANDIDATES_PER_PAGE
    if (char === ' ' && candidates.length) {
      useKeyboard.getState().choose(pageStart)
    } else if (/^[1-9]$/.test(char) && candidates[pageStart + Number(char) - 1]) {
      useKeyboard.getState().choose(pageStart + Number(char) - 1)
    } else {
      // The pinyin goes in as it was typed, then the character (a digit past the candidates' page too).
      field.write(field.read() + keys.composing + char)
      useKeyboard.setState({ keys: { ...keys, composing: '', candidatePage: 0 }, candidates: [], flash })
    }
    return
  }
  field.write(field.read() + char)
  useKeyboard.setState({ flash })
}
