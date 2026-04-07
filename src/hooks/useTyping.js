import { useEffect, useRef, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase.js'
import { useAuth } from './useAuth.jsx'

export function useTyping(conversationId) {
  const { user, profile } = useAuth()
  const [typingUsers, setTypingUsers] = useState([])
  const channelRef = useRef(null)
  const subscribedRef = useRef(false)
  const stopTimerRef = useRef(null)

  useEffect(() => {
    if (!conversationId || !user) return
    subscribedRef.current = false

    const channel = supabase.channel(`typing:${conversationId}`, {
      config: { presence: { key: user.id } },
    })

    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState()
        const others = Object.entries(state)
          .filter(([key]) => key !== user.id)
          .flatMap(([, presences]) => presences)
          .map(p => p.display_name)
          .filter(Boolean)
        setTypingUsers(others)
      })
      .on('presence', { event: 'join' }, ({ key, newPresences }) => {
        if (key === user.id) return
        const name = newPresences[0]?.display_name
        if (name) setTypingUsers(prev => prev.includes(name) ? prev : [...prev, name])
      })
      .on('presence', { event: 'leave' }, ({ key }) => {
        if (key === user.id) return
        // Re-sync on leave
        const state = channel.presenceState()
        const others = Object.entries(state)
          .filter(([k]) => k !== user.id)
          .flatMap(([, presences]) => presences)
          .map(p => p.display_name)
          .filter(Boolean)
        setTypingUsers(others)
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') subscribedRef.current = true
      })

    channelRef.current = channel

    return () => {
      subscribedRef.current = false
      if (stopTimerRef.current) clearTimeout(stopTimerRef.current)
      channel.untrack().then(() => channel.unsubscribe())
      channelRef.current = null
      setTypingUsers([])
    }
  }, [conversationId, user?.id])

  const startTyping = useCallback(() => {
    const ch = channelRef.current
    if (!ch || !subscribedRef.current) return
    ch.track({
      user_id: user?.id,
      display_name: profile?.display_name || profile?.username || 'Someone',
    })
    if (stopTimerRef.current) clearTimeout(stopTimerRef.current)
    stopTimerRef.current = setTimeout(() => {
      ch.untrack()
    }, 3000)
  }, [user?.id, profile?.display_name, profile?.username])

  const stopTyping = useCallback(() => {
    const ch = channelRef.current
    if (ch && subscribedRef.current) ch.untrack()
    if (stopTimerRef.current) { clearTimeout(stopTimerRef.current); stopTimerRef.current = null }
  }, [])

  return { typingUsers, startTyping, stopTyping }
}
