import { useEffect, useRef, useCallback } from 'react'
import { supabase } from '../lib/supabase.js'
import { useAuth } from './useAuth.jsx'

export function usePresence() {
  const { user } = useAuth()
  const channelRef = useRef(null)

  useEffect(() => {
    if (!user) return

    // ── DB presence (is_online column) ─────────────────────────────────────
    async function setOnline() {
      await supabase.from('profiles')
        .update({ is_online: true, last_seen: new Date().toISOString() })
        .eq('id', user.id)
    }
    async function setOffline() {
      await supabase.from('profiles')
        .update({ is_online: false, last_seen: new Date().toISOString() })
        .eq('id', user.id)
    }

    setOnline()
    const interval = setInterval(setOnline, 20_000) // heartbeat every 20s

    function handleVisibility() {
      if (document.visibilityState === 'hidden') setOffline()
      else setOnline()
    }
    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('beforeunload', setOffline)

    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('beforeunload', setOffline)
      setOffline()
    }
  }, [user])
}

// Hook to watch a specific user's online status in real time
export function useOnlineStatus(userId) {
  const [isOnline, setIsOnline] = useRef ? undefined : undefined
  // Exported separately below via useProfilePresence
}

// Subscribe to realtime profile changes for online indicators in conversation list
export function useProfilesPresence(userIds, onUpdate) {
  const onUpdateRef = useRef(onUpdate)
  useEffect(() => { onUpdateRef.current = onUpdate }, [onUpdate])

  useEffect(() => {
    if (!userIds?.length) return
    const channel = supabase.channel(`profiles-presence:${userIds.sort().join(',')}`)
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'profiles',
      }, (payload) => {
        if (userIds.includes(payload.new.id)) {
          onUpdateRef.current?.(payload.new)
        }
      })
      .subscribe()
    return () => channel.unsubscribe()
  }, [userIds?.join(',')])
}
