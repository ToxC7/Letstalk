import { useRef, useState } from 'react'
import { useAuth } from '../hooks/useAuth.jsx'
import { generateFilePath, uploadFile, getSignedUrl } from '../lib/helpers.js'

export default function VoiceRecorder({ conversationId, onSend, disabled }) {
  const { user } = useAuth()
  const [recording, setRecording] = useState(false)
  const [duration, setDuration] = useState(0)
  const mediaRef = useRef(null)
  const chunksRef = useRef([])
  const timerRef = useRef(null)

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mr = new MediaRecorder(stream)
      chunksRef.current = []
      mr.ondataavailable = (e) => chunksRef.current.push(e.data)
      mr.onstop = async () => {
        stream.getTracks().forEach(t => t.stop())
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' })
        const file = new File([blob], `voice-${Date.now()}.webm`, { type: 'audio/webm' })
        const path = generateFilePath(user.id, conversationId, file)
        await uploadFile('chat-media', path, file)
        const url = await getSignedUrl('chat-media', path, 60 * 60 * 24 * 7)
        onSend({ type: 'voice', fileUrl: url, fileName: file.name, fileSize: file.size, mimeType: 'audio/webm', durationSeconds: duration })
        setDuration(0)
      }
      mr.start()
      mediaRef.current = mr
      setRecording(true)
      timerRef.current = setInterval(() => setDuration(d => d + 1), 1000)
    } catch (err) {
      console.error('Mic error:', err)
    }
  }

  function stopRecording() {
    clearInterval(timerRef.current)
    mediaRef.current?.stop()
    setRecording(false)
  }

  function cancel() {
    clearInterval(timerRef.current)
    if (mediaRef.current?.state === 'recording') {
      mediaRef.current.ondataavailable = null
      mediaRef.current.onstop = null
      mediaRef.current.stop()
    }
    chunksRef.current = []
    setRecording(false)
    setDuration(0)
  }

  if (recording) {
    return (
      <div className="voice-recording">
        <span className="voice-dot" />
        <span className="voice-timer">{Math.floor(duration / 60)}:{(duration % 60).toString().padStart(2, '0')}</span>
        <button type="button" className="icon-btn" style={{ color: 'var(--red)' }} onClick={cancel} title="Cancel">✕</button>
        <button type="button" className="icon-btn" style={{ color: 'var(--green)' }} onClick={stopRecording} title="Send">✓</button>
      </div>
    )
  }

  return (
    <button type="button" className="icon-btn" onClick={startRecording} disabled={disabled} title="Voice note">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/>
        <path d="M19 10v2a7 7 0 01-14 0v-2"/>
        <line x1="12" y1="19" x2="12" y2="23"/>
      </svg>
    </button>
  )
}
