import { afterEach, expect, it, vi } from 'vitest'
import { useVoiceInput } from './useVoiceInput'

vi.mock('react', () => ({
  useRef: (current: unknown) => ({ current }),
  useState: (value: unknown) => [value, vi.fn()],
  useLayoutEffect: vi.fn(),
}))

function setup() {
  const sessions: FakeSpeech[] = []
  class FakeSpeech {
    constructor() { sessions.push(this) }
    start = vi.fn()
    stop = vi.fn()
    abort = vi.fn()
    onresult!: (event: { results: { transcript: string }[][] }) => void
    onend!: () => void
    say(...parts: string[]) {
      this.onresult({ results: parts.map(transcript => [{ transcript }]) })
    }
  }
  vi.stubGlobal('window', { SpeechRecognition: FakeSpeech })
  const submit = vi.fn()
  const preview = vi.fn()
  const voice = useVoiceInput(false, submit, preview)
  voice.toggle()
  return { sessions, submit, preview, voice }
}
afterEach(() => vi.unstubAllGlobals())

it('keeps text across a pause and submits final revisions only after the second tap', () => {
  const { sessions, submit, preview, voice } = setup()
  sessions[0].say('I want')
  sessions[0].say('I want', 'Cantonese food')
  sessions[0].onend()
  expect(submit).not.toHaveBeenCalled()
  sessions[1].say('without')
  expect(preview).toHaveBeenLastCalledWith('I want Cantonese food without')
  voice.toggle()
  expect(sessions[1].stop).toHaveBeenCalledOnce()
  sessions[1].say('without pork')
  sessions[1].onend()
  sessions[1].onend()
  expect(submit.mock.calls).toEqual([['I want Cantonese food without pork']])
})

it('ignores callbacks after typing cancels voice input', () => {
  const { sessions, submit, preview, voice } = setup()
  voice.cancel()
  sessions[0].say('late result')
  sessions[0].onend()
  expect(sessions).toHaveLength(1)
  expect(preview).not.toHaveBeenCalled()
  expect(submit).not.toHaveBeenCalled()
})

it('does not submit an empty recording', () => {
  const { sessions, submit, voice } = setup()
  voice.toggle()
  sessions[0].onend()
  expect(submit).not.toHaveBeenCalled()
})
