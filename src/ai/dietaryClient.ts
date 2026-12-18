import { parseDraft } from './contract.js'
import type { Draft, InputType } from './types'

export type AnalysisFailure = 'sensitive_input' | 'rate_limited' | 'unavailable' | 'invalid_input'

/** No provider URL, API key, profile or browsing data goes into this request. */
export async function analyzeDietaryText(
  input: string, inputType: InputType, zh: boolean, signal: AbortSignal,
): Promise<Draft | AnalysisFailure> {
  const text = input.trim()
  if (!text || Array.from(text).length > 1000) return 'invalid_input'
  try {
    const response = await fetch('/api/v1/dietary/interpret', {
      method: 'POST', signal, cache: 'no-store', redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, inputType, locale: zh ? 'zh-CN' : 'en' }),
    })
    const result = await response.json()
    if (signal.aborted) return 'unavailable'
    if (!response.ok) {
      if (result?.error === 'sensitive_input') return 'sensitive_input'
      if (result?.error === 'rate_limited') return 'rate_limited'
      return 'unavailable'
    }
    return parseDraft(result, text, inputType)
  } catch {
    return 'unavailable'
  }
}
