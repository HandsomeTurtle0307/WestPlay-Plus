/**
 * Chinese typed as pinyin, turned into characters with a dictionary. The cabin's keyboard cannot use the PC's
 * IME: the game has the keyboard, not the page, and the plugin only passes on what the layout types (Latin
 * letters with a Chinese input method chosen). So the cabin is the IME: the pinyin is typed (on its keyboard or
 * the player's), its candidates show above the keyboard, and one is chosen (tapped, a number, space).
 *
 * The dictionary and matcher are `pinyin-ime`'s (MIT; its data derived from web-pinyin-ime), loaded the first
 * time pinyin is typed: the cabin's bundle stays small and loads the dictionary only on demand.
 */

export interface Candidate {
  word: string
  /** How many of the composition's letters this candidate takes (the rest stays to be typed on). */
  matchedLength: number
}

interface Engine {
  getCandidates(input: string): { candidates: Candidate[] }
}

/** The most candidates kept for one composition; the bar shows pages of [`CANDIDATES_PER_PAGE`] of them. */
export const CANDIDATES_MOST = 60
export const CANDIDATES_PER_PAGE = 6

let engine: Engine | null = null
let loading: Promise<void> | null = null

/** Loads the dictionary and the matcher once; a promise that settles when they're in. */
export function loadChinese(): Promise<void> {
  loading ??= Promise.all([import('pinyin-ime'), import('pinyin-ime/dictionary/google_pinyin_dict')]).then(
    ([ime, dictionary]) => {
      engine = ime.createPinyinEngine(dictionary.dict)
    },
  )
  return loading
}

/** The candidates for `pinyin` ('' for none), or `null` while the dictionary is still loading (it starts now). */
export function candidatesFor(pinyin: string): Candidate[] | null {
  if (!pinyin) return []
  if (engine) return engine.getCandidates(pinyin).candidates.slice(0, CANDIDATES_MOST)
  void loadChinese()
  return null
}
