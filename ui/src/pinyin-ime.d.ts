/**
 * The bits of `pinyin-ime` the cabin's keyboard uses (`keyboard/pinyin.ts`). Its own types import `lit`'s, and
 * the cabin uses none of its component: only the engine and its dictionary.
 */
declare module 'pinyin-ime' {
  export function createPinyinEngine(dict: unknown): {
    getCandidates(input: string): { candidates: { word: string; matchedLength: number }[] }
  }
}

declare module 'pinyin-ime/dictionary/google_pinyin_dict' {
  export const dict: unknown
}
