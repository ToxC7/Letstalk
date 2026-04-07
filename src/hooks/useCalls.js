import { useEffect, useRef, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase.js'
import { useAuth } from './useAuth.jsx'
import { ICE_SERVERS } from '../lib/constants.js'

export function useCallSignaling(onIncomingCall) {
  const { user } = useAuth()
  const channelRef = useRef(null)

  useEffect(() => {
    if (!user) return
    const channel = supabase.channel(`signals:${user.id}`)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'call_signals',
        filter: `to_user_id=eq.${user.id}`,
      }, (payload) => {
        onIncomingCall?.(payload.new)
      })
      .subscribe()
    channelRef.current = channel
    return () => channel.unsubscribe()
  }, [user, onIncomingCall])

  async function sendSignal(callId, toUserId, signalType, payload) {
    await supabase.from('call_signals').insert({
      call_id: callId,
      from_user_id: user.id,
      to_user_id: toUserId,
      signal_type: signalType,
      payload,
    })
  }

  return { sendSignal }
}

// ── Call Logs ────────────────────────────────────────────────────────────────
export function useCallLogs() {
  const { user } = useAuth()
  const [calls, setCalls] = useState([])
  const [loading, setLoading] = useState(true)

  const fetchCalls = useCallback(async () => {
    if (!user) return
    try {
      // Step 1 — get every call_id this user participated in
      const { data: myParts, error: partsErr } = await supabase
        .from('call_participants')
        .select('call_id')
        .eq('user_id', user.id)

      if (partsErr) throw partsErr

      const partIds = (myParts || []).map(p => p.call_id)

      // Step 2 — fetch call_logs where caller OR participant
      let query = supabase
        .from('call_logs')
        .select(`
          *,
          caller:profiles!call_logs_caller_id_fkey(id, username, display_name, avatar_url),
          call_participants(user_id, role, joined_at,
            profiles(id, username, display_name, avatar_url))
        `)
        .order('started_at', { ascending: false })
        .limit(50)

      if (partIds.length > 0) {
        query = query.or(`caller_id.eq.${user.id},id.in.(${partIds.join(',')})`)
      } else {
        query = query.eq('caller_id', user.id)
      }

      const { data, error } = await query
      if (error) throw error
      setCalls(data || [])
    } catch (err) {
      console.error('fetchCalls error:', err)
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => { fetchCalls() }, [fetchCalls])

  return { calls, loading, refresh: fetchCalls }
}

// ── WebRTC peer connection manager ───────────────────────────────────────────
export function useWebRTC({ callId, localUserId, remoteUserId, sendSignal, callType, conversationId }) {
  const pcRef = useRef(null)
  const localStreamRef = useRef(null)
  const pendingCandidatesRef = useRef([])   // buffer ICE candidates until remote desc is set
  const remoteDescReadyRef = useRef(false)

  const [remoteStream, setRemoteStream] = useState(null)
  const [localStream, setLocalStream] = useState(null)
  const [callState, setCallState] = useState('idle') // idle|ringing|connecting|connected|ended
  const [isMuted, setIsMuted] = useState(false)
  const [isCameraOff, setIsCameraOff] = useState(false)

  async function startLocalStream() {
    const constraints = {
      audio: true,
      video: callType === 'video' ? { width: 1280, height: 720 } : false,
    }
    const stream = await navigator.mediaDevices.getUserMedia(constraints)
    localStreamRef.current = stream
    setLocalStream(stream)
    return stream
  }

  function createPC() {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS })

    pc.onicecandidate = (e) => {
      if (e.candidate) sendSignal(callId, remoteUserId, 'ice-candidate', { candidate: e.candidate })
    }

    pc.ontrack = (e) => {
      setRemoteStream(e.streams[0])
    }

    pc.onconnectionstatechange = () => {
      const s = pc.connectionState
      if (s === 'connected') setCallState('connected')
      if (['disconnected', 'failed', 'closed'].includes(s)) setCallState('ended')
    }

    pcRef.current = pc
    return pc
  }

  async function drainCandidates(pc) {
    for (const c of pendingCandidatesRef.current) {
      try { await pc.addIceCandidate(new RTCIceCandidate(c)) } catch {}
    }
    pendingCandidatesRef.current = []
  }

  // Caller side: create offer and send
  async function startCall() {
    const stream = await startLocalStream()
    const pc = createPC()
    stream.getTracks().forEach(t => pc.addTrack(t, stream))
    const offer = await pc.createOffer()
    await pc.setLocalDescription(offer)
    // Include callType + conversationId so receiver knows the call type
    await sendSignal(callId, remoteUserId, 'offer', { sdp: offer, callType, conversationId })
    setCallState('ringing')
  }

  async function handleSignal(signal) {
    if (signal.signal_type === 'offer') {
      // Reset ICE buffer for fresh call
      pendingCandidatesRef.current = []
      remoteDescReadyRef.current = false

      const stream = await startLocalStream()
      const pc = createPC()
      stream.getTracks().forEach(t => pc.addTrack(t, stream))

      await pc.setRemoteDescription(new RTCSessionDescription(signal.payload.sdp))
      remoteDescReadyRef.current = true

      // Drain any ICE candidates that arrived before we set remote desc
      await drainCandidates(pc)

      const answer = await pc.createAnswer()
      await pc.setLocalDescription(answer)
      await sendSignal(callId, signal.from_user_id, 'answer', { sdp: answer })
      // State transitions to 'connected' via onconnectionstatechange — not forced here

    } else if (signal.signal_type === 'answer') {
      if (!pcRef.current) return
      await pcRef.current.setRemoteDescription(new RTCSessionDescription(signal.payload.sdp))
      remoteDescReadyRef.current = true
      await drainCandidates(pcRef.current)

    } else if (signal.signal_type === 'ice-candidate') {
      const candidate = signal.payload?.candidate
      if (!candidate) return
      if (remoteDescReadyRef.current && pcRef.current) {
        try { await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate)) } catch {}
      } else {
        pendingCandidatesRef.current.push(candidate)
      }

    } else if (signal.signal_type === 'hangup' || signal.signal_type === 'reject') {
      endCall()
    }
  }

  function endCall() {
    pcRef.current?.close()
    pcRef.current = null
    localStreamRef.current?.getTracks().forEach(t => t.stop())
    localStreamRef.current = null
    pendingCandidatesRef.current = []
    remoteDescReadyRef.current = false
    setLocalStream(null)
    setRemoteStream(null)
    setCallState('ended')
  }

  function toggleMute() {
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach(t => { t.enabled = !t.enabled })
      setIsMuted(m => !m)
    }
  }

  function toggleCamera() {
    if (localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach(t => { t.enabled = !t.enabled })
      setIsCameraOff(c => !c)
    }
  }

  return {
    startCall, handleSignal, endCall,
    toggleMute, toggleCamera,
    callState, localStream, remoteStream, isMuted, isCameraOff,
  }
}
