import { useCallback } from 'react'

import { useText } from '../../state/text'

/**
 * How the radio names a country or region in the cab's language: the locale's own name for its code
 * (`Intl.DisplayNames`), and Hong Kong, Macao and Taiwan as the parts of China they are.
 */
export function regionName(code: string, fallback: string, locale: string): string {
  const upper = code.trim().toUpperCase()
  if (upper.length === 2) {
    const chinese = locale.toLowerCase().startsWith('zh')
    const traditional = chinese && /(tw|hant)/i.test(locale)
    if (upper === 'HK') return chinese ? (traditional ? '中國香港' : '中国香港') : 'Hong Kong, China'
    if (upper === 'MO') return chinese ? (traditional ? '中國澳門' : '中国澳门') : 'Macao, China'
    if (upper === 'TW') return chinese ? (traditional ? '中國台灣' : '中国台湾') : 'Taiwan, China'
    try {
      const names = new Intl.DisplayNames([locale], { type: 'region' })
      const name = names.of(upper)
      if (name && name !== upper) return name
    } catch {
      // A locale or engine without DisplayNames: Radio Browser's own name stands.
    }
  }
  return fallback || code
}

/** `regionName`, in the cab's language now. */
export function useRegionName(): (code: string, fallback: string) => string {
  const { locale } = useText()
  return useCallback((code: string, fallback: string) => regionName(code, fallback, locale), [locale])
}
