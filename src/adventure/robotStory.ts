const agent = 'agent_5801m98n5c2mepssj7z9tpkyn450'
const endpoint = `wss://api.elevenlabs.io/v1/convai/conversation?agent_id=${agent}`

type Status = 'loading' | 'playing' | 'done' | 'error'
type AgentEvent =
  | { type: 'conversation_initiation_metadata'; conversation_initiation_metadata_event: { agent_output_audio_format: string } }
  | { type: 'audio'; audio_event: { audio_base_64: string } }
  | { type: 'ping'; ping_event: { event_id: number } }

/** Play the published opening message. The connection sends no player audio or text. */
export function playRobotStory(update: (status: Status) => void): () => void {
  let context: AudioContext
  let socket: WebSocket
  try {
    context = new AudioContext()
  } catch {
    update('error')
    return () => {}
  }
  try {
    socket = new WebSocket(endpoint)
  } catch {
    void context.close()
    update('error')
    return () => {}
  }

  let rate = 16000
  let endAt = 0
  let timer: number | undefined
  let closed = false
  const cancel = () => {
    if (closed) return
    closed = true
    window.clearTimeout(timer)
    socket.close()
    void context.close()
  }
  const finish = (status: 'done' | 'error') => {
    if (closed) return
    cancel()
    update(status)
  }

  timer = window.setTimeout(() => finish('error'), 12000)
  void context.resume().catch(() => finish('error'))
  socket.onopen = () => socket.send(JSON.stringify({ type: 'conversation_initiation_client_data' }))
  socket.onerror = () => finish('error')
  socket.onclose = () => { if (!endAt) finish('error') }
  socket.onmessage = ({ data }) => {
    if (closed || typeof data !== 'string') return
    const event = JSON.parse(data) as AgentEvent
    if (event.type === 'ping') {
      socket.send(JSON.stringify({ type: 'pong', event_id: event.ping_event.event_id }))
    } else if (event.type === 'conversation_initiation_metadata') {
      const format = /^pcm_(\d+)$/.exec(event.conversation_initiation_metadata_event.agent_output_audio_format)
      if (!format) return finish('error')
      rate = Number(format[1])
    } else if (event.type === 'audio') {
      const bytes = atob(event.audio_event.audio_base_64)
      const buffer = context.createBuffer(1, Math.floor(bytes.length / 2), rate)
      const samples = buffer.getChannelData(0)
      for (let i = 0; i < samples.length; i++) {
        const unsigned = bytes.charCodeAt(i * 2) | (bytes.charCodeAt(i * 2 + 1) << 8)
        samples[i] = (unsigned << 16 >> 16) / 32768
      }

      const source = context.createBufferSource()
      source.buffer = buffer
      source.connect(context.destination)
      const start = Math.max(context.currentTime + 0.06, endAt)
      source.start(start)
      if (!endAt) update('playing')
      endAt = start + buffer.duration
      window.clearTimeout(timer)
      timer = window.setTimeout(() => finish('done'), (endAt - context.currentTime) * 1000 + 1500)
    }
  }
  return cancel
}
