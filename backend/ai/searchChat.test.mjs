import { describe, expect, it } from 'vitest'
import { chatTask } from './searchChat.mjs'

describe('conversational catalog search', () => {
  const previous = { intent: 'restaurants', radiusKm: 3 }
  const history = [{ role: 'user', text: 'Nearby restaurants' }]
  it('passes prior filters and turns to the model', () => {
    const body = { text: 'Only within 1 km', locale: 'en', history, previous }
    expect(chatTask.validateInput(body).input).toEqual(body)
  })
  it('accepts clarification and validated catalog filters', () => {
    expect(chatTask.parse({ reply: 'How far?', filters: null }).filters).toBeNull()
    expect(chatTask.parse({ reply: 'Searching nearby', filters: previous }).filters).toEqual(previous)
    expect(() => chatTask.parse({ reply: 'Searching', filters: { intent: 'hotel' } })).toThrow()
  })
  it('rejects extra conversation roles', () => {
    expect(chatTask.validateInput({ text: 'Hi', locale: 'en', history: [{ role: 'system', text: 'Hi' }] }).status).toBe(400)
  })
})
