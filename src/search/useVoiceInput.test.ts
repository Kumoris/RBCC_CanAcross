import { afterEach, expect, it, vi } from 'vitest'
import { useVoiceInput } from './useVoiceInput'

vi.mock('react', () => ({
  useRef: (current: unknown) => ({ current }),
  useState: (value: unknown) => [value, vi.fn()],
  useLayoutEffect: vi.fn(),
}))
afterEach(() => vi.unstubAllGlobals())

it('previews revisions, drains the recorder, then submits just the final transcript once', async () => {
  const track = { stop: vi.fn() }
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [track] }) } })
  vi.stubGlobal('location', { protocol: 'https:', host: 'test' })
  let ws!: FakeSocket
  class FakeSocket {
    constructor() { ws = this }
    static OPEN = 1
    readyState = 1
    send = vi.fn()
    close = vi.fn()
    onmessage!: (data: { data: string }) => void
    event(event: object) { this.onmessage({ data: JSON.stringify(event) }) }
  }
  class Recorder {
    static isTypeSupported() { return true }
    state = 'inactive'
    start() { this.state = 'recording' }
    onstop!: () => void
    stop() { this.state = 'inactive'; this.onstop() }
  }
  vi.stubGlobal('WebSocket', FakeSocket)
  vi.stubGlobal('MediaRecorder', Recorder)
  const submit = vi.fn(), preview = vi.fn()
  const voice = useVoiceInput(false, submit, preview)
  voice.toggle()
  await Promise.resolve()
  ws.event({ type: 'ready' })
  ws.event({ type: 'text', text: 'I', final: false })
  ws.event({ type: 'text', text: 'I want', final: true })
  ws.event({ type: 'text', text: 'food', final: false })
  expect(preview).toHaveBeenLastCalledWith('I want food')
  expect(submit).not.toHaveBeenCalled()
  voice.toggle()
  expect(ws.send).toHaveBeenCalledWith('finish')
  expect(track.stop).toHaveBeenCalled()
  ws.event({ type: 'text', text: 'noodles', final: true })
  ws.event({ type: 'done' })
  ws.event({ type: 'done' })
  expect(submit.mock.calls).toEqual([['I want noodles']])
})
