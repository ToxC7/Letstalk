import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../hooks/useAuth.jsx'
import { useWebRTC } from '../hooks/useCalls.js'
import Avatar from './ui/Avatar.jsx'
import { formatCallDuration } from '../lib/helpers.js'
import { IconPhone, IconPhoneOff, IconVideo, IconVideoOff, IconMic, IconMicOff } from './ui/Icons.jsx'
import { ICE_SERVERS } from '../lib/constants.js'

let ringtoneCtx = null
function startRingtone() {
  try {
    if (ringtoneCtx) return
    ringtoneCtx = new (window.AudioContext || window.webkitAudioContext)()
    const gain = ringtoneCtx.createGain(); gain.gain.value = 0.1; gain.connect(ringtoneCtx.destination)
    function ring() {
      if (!ringtoneCtx) return
      const osc = ringtoneCtx.createOscillator(); osc.type = 'sine'
      osc.frequency.setValueAtTime(880, ringtoneCtx.currentTime)
      osc.frequency.setValueAtTime(660, ringtoneCtx.currentTime + 0.18)
      osc.connect(gain); osc.start(ringtoneCtx.currentTime); osc.stop(ringtoneCtx.currentTime + 0.36)
      setTimeout(ring, 1100)
    }
    ring()
  } catch {}
}
function stopRingtone() {
  try { if (ringtoneCtx) { ringtoneCtx.close(); ringtoneCtx = null } } catch {}
}

// ─── 1-to-1 Call ─────────────────────────────────────────────────────────────
function DirectCallModal({ callInfo, onEnd }) {
  const { user } = useAuth()
  const [elapsed, setElapsed] = useState(0)
  const [accepting, setAccepting] = useState(false)
  const localVideoRef = useRef(); const remoteVideoRef = useRef()
  const timerRef = useRef(); const elapsedRef = useRef(0)
  useEffect(() => { elapsedRef.current = elapsed }, [elapsed])

  async function sendSig(callId, toId, type, payload) {
    await supabase.from('call_signals').insert({ call_id: callId, from_user_id: user.id, to_user_id: toId, signal_type: type, payload })
  }

  const { startCall, handleSignal, endCall: rtcEnd, toggleMute, toggleCamera, callState, localStream, remoteStream, isMuted, isCameraOff } = useWebRTC({
    callId: callInfo.callId, localUserId: user.id, remoteUserId: callInfo.remoteUser.id,
    sendSignal: sendSig, callType: callInfo.callType, conversationId: callInfo.conversationId,
  })

  useEffect(() => {
    if (callInfo.isIncoming && callState === 'idle' && !accepting) startRingtone()
    else stopRingtone()
    return () => stopRingtone()
  }, [callInfo.isIncoming, callState, accepting])

  useEffect(() => {
    const ch = supabase.channel(`callsig:${callInfo.callId}:${user.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'call_signals', filter: `call_id=eq.${callInfo.callId}` }, p => {
        if (p.new.to_user_id === user.id) handleSignal(p.new)
      }).subscribe()
    return () => ch.unsubscribe()
  }, [callInfo.callId, user.id])

  useEffect(() => { if (!callInfo.isIncoming) startCall() }, [])
  useEffect(() => { if (localVideoRef.current && localStream) localVideoRef.current.srcObject = localStream }, [localStream])
  useEffect(() => { if (remoteVideoRef.current && remoteStream) remoteVideoRef.current.srcObject = remoteStream }, [remoteStream])

  useEffect(() => {
    if (callState === 'connected') timerRef.current = setInterval(() => setElapsed(e => e + 1), 1000)
    if (callState === 'ended') {
      clearInterval(timerRef.current)
      supabase.from('call_logs').update({ status: 'ended', ended_at: new Date().toISOString(), duration_seconds: elapsedRef.current }).eq('id', callInfo.callId)
      setTimeout(onEnd, 1200)
    }
    return () => clearInterval(timerRef.current)
  }, [callState])

  async function handleAccept() {
    setAccepting(true)
    try {
      const { data: sig } = await supabase.from('call_signals').select('*').eq('call_id', callInfo.callId).eq('signal_type', 'offer').single()
      if (sig) await handleSignal(sig)
      await supabase.from('call_logs').update({ status: 'accepted', answered_at: new Date().toISOString() }).eq('id', callInfo.callId)
      await supabase.from('call_participants').update({ joined_at: new Date().toISOString() }).eq('call_id', callInfo.callId).eq('user_id', user.id)
    } catch (e) { console.error(e); setAccepting(false) }
  }
  async function handleReject() {
    await sendSig(callInfo.callId, callInfo.remoteUser.id, 'reject', {})
    await supabase.from('call_logs').update({ status: 'rejected', ended_at: new Date().toISOString() }).eq('id', callInfo.callId)
    rtcEnd(); onEnd()
  }
  async function handleHangup() { await sendSig(callInfo.callId, callInfo.remoteUser.id, 'hangup', {}); rtcEnd() }

  const showAcceptReject = callInfo.isIncoming && callState === 'idle' && !accepting
  const showControls = accepting || (callState !== 'idle' && callState !== 'ended')
  const statusTxt = accepting && callState === 'idle' ? 'Connecting…'
    : callState === 'ringing' ? (callInfo.isIncoming ? 'Incoming call…' : 'Ringing…')
    : callState === 'connected' ? formatCallDuration(elapsed)
    : callState === 'ended' ? 'Call ended'
    : callInfo.isIncoming ? 'Incoming call…' : 'Calling…'

  return (
    <div className="call-overlay">
      <div className={`call-card ${callInfo.callType === 'video' ? 'video-card' : 'voice-card'}`}>
        {callInfo.callType === 'video' ? (
          <div className="call-video-stage">
            <video ref={remoteVideoRef} autoPlay playsInline className="call-remote-vid" />
            <video ref={localVideoRef} autoPlay playsInline muted className="call-local-pip" />
          </div>
        ) : (
          <div className="call-voice-center">
            <div className="call-avatar-ring">
              <Avatar src={callInfo.remoteUser.avatar_url} name={callInfo.remoteUser.display_name || callInfo.remoteUser.username} size={88} verified={callInfo.remoteUser.is_verified} />
            </div>
            <div className="call-user-name">{callInfo.remoteUser.display_name || callInfo.remoteUser.username}</div>
            <div className="call-status-txt">{statusTxt}</div>
          </div>
        )}
        {callInfo.callType === 'video' && (
          <div className="call-video-info">
            <div className="call-user-name">{callInfo.remoteUser.display_name || callInfo.remoteUser.username}</div>
            <div className="call-status-txt">{statusTxt}</div>
          </div>
        )}
        <div className="call-controls-row">
          {showAcceptReject && (
            <>
              <button className="call-ctrl accept" onClick={handleAccept}><IconPhone size={24} /></button>
              <button className="call-ctrl reject" onClick={handleReject}><IconPhoneOff size={24} /></button>
            </>
          )}
          {accepting && callState === 'idle' && <span className="spinner" style={{ width: 32, height: 32 }} />}
          {showControls && callState !== 'idle' && (
            <>
              <button className={`call-ctrl ${isMuted ? 'active' : ''}`} onClick={toggleMute} title={isMuted ? 'Unmute' : 'Mute'}>
                {isMuted ? <IconMicOff size={20} /> : <IconMic size={20} />}
              </button>
              {callInfo.callType === 'video' && (
                <button className={`call-ctrl ${isCameraOff ? 'active' : ''}`} onClick={toggleCamera}>
                  {isCameraOff ? <IconVideoOff size={20} /> : <IconVideo size={20} />}
                </button>
              )}
              <button className="call-ctrl reject" onClick={handleHangup}><IconPhoneOff size={24} /></button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── Group Call ───────────────────────────────────────────────────────────────
function GroupCallModal({ callInfo, onEnd }) {
  const { user } = useAuth()
  const [elapsed, setElapsed] = useState(0)
  const [isMuted, setIsMuted] = useState(false)
  const [isCameraOff, setIsCameraOff] = useState(false)
  const [remoteStreams, setRemoteStreams] = useState({})
  const [localStream, setLocalStream] = useState(null)
  const [status, setStatus] = useState(callInfo.isIncoming ? 'incoming' : 'calling')
  const pcsRef = useRef({})
  const localStreamRef = useRef(null)
  const localVideoRef = useRef()
  const timerRef = useRef()
  const elapsedRef = useRef(0)
  useEffect(() => { elapsedRef.current = elapsed }, [elapsed])

  useEffect(() => { if (callInfo.isIncoming) startRingtone(); return () => stopRingtone() }, [])
  useEffect(() => { if (localVideoRef.current && localStream) localVideoRef.current.srcObject = localStream }, [localStream])

  async function getStream() {
    if (localStreamRef.current) return localStreamRef.current
    const s = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: callInfo.callType === 'video' ? { width: { ideal: 1280 }, height: { ideal: 720 } } : false,
    })
    localStreamRef.current = s; setLocalStream(s); return s
  }

  async function sig(toId, type, payload) {
    await supabase.from('call_signals').insert({ call_id: callInfo.callId, from_user_id: user.id, to_user_id: toId, signal_type: type, payload })
  }

  function makePC(remoteId) {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS })
    pc.onicecandidate = e => { if (e.candidate) sig(remoteId, 'ice-candidate', { candidate: e.candidate }) }
    pc.ontrack = e => { setRemoteStreams(p => ({ ...p, [remoteId]: e.streams[0] })) }
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'connected') setStatus('connected') }
    pcsRef.current[remoteId] = pc; return pc
  }

  useEffect(() => {
    const ch = supabase.channel(`gcall:${callInfo.callId}:${user.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'call_signals', filter: `call_id=eq.${callInfo.callId}` }, async p => {
        const s = p.new; if (s.to_user_id !== user.id) return
        const fromId = s.from_user_id
        if (s.signal_type === 'offer') {
          const stream = await getStream()
          const pc = makePC(fromId)
          stream.getTracks().forEach(t => pc.addTrack(t, stream))
          await pc.setRemoteDescription(new RTCSessionDescription(s.payload.sdp))
          const ans = await pc.createAnswer(); await pc.setLocalDescription(ans)
          await sig(fromId, 'answer', { sdp: ans })
          stopRingtone(); setStatus('connected')
          await supabase.from('call_logs').update({ status: 'accepted', answered_at: new Date().toISOString() }).eq('id', callInfo.callId)
          await supabase.from('call_participants').update({ joined_at: new Date().toISOString() }).eq('call_id', callInfo.callId).eq('user_id', user.id)
        } else if (s.signal_type === 'answer') {
          await pcsRef.current[fromId]?.setRemoteDescription(new RTCSessionDescription(s.payload.sdp))
        } else if (s.signal_type === 'ice-candidate') {
          try { await pcsRef.current[fromId]?.addIceCandidate(new RTCIceCandidate(s.payload.candidate)) } catch {}
        } else if (s.signal_type === 'hangup' || s.signal_type === 'reject') {
          pcsRef.current[fromId]?.close(); delete pcsRef.current[fromId]
          setRemoteStreams(p => { const n = { ...p }; delete n[fromId]; return n })
          if (Object.keys(pcsRef.current).length === 0) endAll()
        }
      }).subscribe()
    return () => ch.unsubscribe()
  }, [callInfo.callId, user.id])

  useEffect(() => {
    if (callInfo.isIncoming) return
    async function init() {
      const stream = await getStream()
      for (const ru of (callInfo.remoteUsers || [])) {
        const pc = makePC(ru.id)
        stream.getTracks().forEach(t => pc.addTrack(t, stream))
        const offer = await pc.createOffer(); await pc.setLocalDescription(offer)
        await sig(ru.id, 'offer', { sdp: offer, callType: callInfo.callType, conversationId: callInfo.conversationId })
      }
    }
    init()
  }, [])

  useEffect(() => {
    if (status === 'connected') timerRef.current = setInterval(() => setElapsed(e => e + 1), 1000)
    return () => clearInterval(timerRef.current)
  }, [status])

  function endAll() {
    Object.values(pcsRef.current).forEach(pc => pc.close()); pcsRef.current = {}
    localStreamRef.current?.getTracks().forEach(t => t.stop()); localStreamRef.current = null
    setLocalStream(null); setRemoteStreams({}); clearInterval(timerRef.current)
    supabase.from('call_logs').update({ status: 'ended', ended_at: new Date().toISOString(), duration_seconds: elapsedRef.current }).eq('id', callInfo.callId)
    setTimeout(onEnd, 800)
  }
  async function hangup() { for (const ru of (callInfo.remoteUsers || [])) await sig(ru.id, 'hangup', {}); endAll() }
  async function reject() {
    for (const ru of (callInfo.remoteUsers || [])) await sig(ru.id, 'reject', {})
    await supabase.from('call_logs').update({ status: 'rejected', ended_at: new Date().toISOString() }).eq('id', callInfo.callId)
    stopRingtone(); onEnd()
  }
  function toggleMuteLocal() { localStreamRef.current?.getAudioTracks().forEach(t => { t.enabled = !t.enabled }); setIsMuted(m => !m) }
  function toggleCamLocal() { localStreamRef.current?.getVideoTracks().forEach(t => { t.enabled = !t.enabled }); setIsCameraOff(c => !c) }

  const remoteEntries = Object.entries(remoteStreams)
  const totalTiles = 1 + remoteEntries.length // local + remotes
  const gridCols = totalTiles <= 1 ? 1 : totalTiles <= 4 ? 2 : 3

  const statusTxt = status === 'incoming' ? 'Incoming group call…' : status === 'calling' ? 'Ringing…' : status === 'connected' ? formatCallDuration(elapsed) : 'Connecting…'

  return (
    <div className="call-overlay">
      <div className="call-card group-call-card">
        {callInfo.callType === 'video' ? (
          <div className="gcall-grid" style={{ gridTemplateColumns: `repeat(${gridCols}, 1fr)` }}>
            <div className="gcall-tile local">
              <video ref={localVideoRef} autoPlay playsInline muted className="gcall-video" />
              <div className="gcall-label">You{isMuted ? ' 🔇' : ''}</div>
            </div>
            {remoteEntries.map(([uid, stream]) => {
              const ru = callInfo.remoteUsers?.find(u => u.id === uid)
              return <GroupTile key={uid} stream={stream} name={ru?.display_name || ru?.username || 'Member'} />
            })}
          </div>
        ) : (
          <div className="gcall-voice-layout">
            <div className="gcall-voice-grid">
              {/* Local */}
              <div className="gcall-voice-tile">
                <div className="gcall-voice-avatar">
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg>
                </div>
                <span className="gcall-voice-name">You</span>
                {isMuted && <span className="gcall-muted-badge"><IconMicOff size={10} /></span>}
              </div>
              {(callInfo.remoteUsers || []).map(ru => (
                <div key={ru.id} className="gcall-voice-tile">
                  <div className="gcall-voice-avatar">
                    {ru.avatar_url ? <img src={ru.avatar_url} alt="" style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }} /> : null}
                  </div>
                  <span className="gcall-voice-name">{ru.display_name || ru.username}</span>
                  {remoteStreams[ru.id] ? (
                    <span style={{ fontSize: 10, color: 'var(--green)' }}>Connected</span>
                  ) : (
                    <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{status === 'incoming' ? 'Calling' : 'Ringing…'}</span>
                  )}
                </div>
              ))}
            </div>
            <div className="gcall-name">{callInfo.groupName || 'Group Call'}</div>
            <div className="gcall-status">{statusTxt}</div>
          </div>
        )}

        <div className="call-controls-row">
          {status === 'incoming' ? (
            <>
              <button className="call-ctrl accept" onClick={() => { stopRingtone(); setStatus('answering') }}><IconPhone size={24} /></button>
              <button className="call-ctrl reject" onClick={reject}><IconPhoneOff size={24} /></button>
            </>
          ) : (
            <>
              <button className={`call-ctrl ${isMuted ? 'active' : ''}`} onClick={toggleMuteLocal}>{isMuted ? <IconMicOff size={20} /> : <IconMic size={20} />}</button>
              {callInfo.callType === 'video' && <button className={`call-ctrl ${isCameraOff ? 'active' : ''}`} onClick={toggleCamLocal}>{isCameraOff ? <IconVideoOff size={20} /> : <IconVideo size={20} />}</button>}
              <button className="call-ctrl reject" onClick={hangup}><IconPhoneOff size={24} /></button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function GroupTile({ stream, name }) {
  const ref = useRef()
  useEffect(() => { if (ref.current && stream) ref.current.srcObject = stream }, [stream])
  return (
    <div className="gcall-tile">
      <video ref={ref} autoPlay playsInline className="gcall-video" />
      <div className="gcall-label">{name}</div>
    </div>
  )
}

export default function CallModal({ callInfo, onEnd }) {
  if (callInfo.isGroup) return <GroupCallModal callInfo={callInfo} onEnd={onEnd} />
  return <DirectCallModal callInfo={callInfo} onEnd={onEnd} />
}
