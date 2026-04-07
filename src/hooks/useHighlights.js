import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase.js'
import { useAuth } from './useAuth.jsx'
import { uploadFile, getSignedUrl } from '../lib/helpers.js'

export function useHighlights() {
  const { user } = useAuth()
  const [highlights, setHighlights] = useState([])
  const [loading, setLoading] = useState(true)

  const fetchHighlights = useCallback(async () => {
    if (!user) return
    const { data, error } = await supabase
      .from('highlights')
      .select('*, profiles(id, username, display_name, avatar_url)')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
    if (error) { console.error(error); return }

    const ids = (data || []).map(h => h.id)
    let likesMap = {}, viewsMap = {}, likerProfilesMap = {}

    if (ids.length) {
      const [{ data: likes }, { data: views }] = await Promise.all([
        // likes — fetch with profile info so we can show who liked
        supabase.from('highlight_likes')
          .select('highlight_id, user_id, profiles(id, username, display_name, avatar_url)')
          .in('highlight_id', ids),
        // views — fetch with viewer profile via explicit FK hint
        supabase.from('highlight_views')
          .select('highlight_id, viewer_id, profiles!highlight_views_viewer_id_fkey(id, username, display_name, avatar_url)')
          .in('highlight_id', ids),
      ])

      for (const l of (likes || [])) {
        if (!likesMap[l.highlight_id]) likesMap[l.highlight_id] = []
        likesMap[l.highlight_id].push(l.user_id)
        if (!likerProfilesMap[l.highlight_id]) likerProfilesMap[l.highlight_id] = []
        if (l.profiles) likerProfilesMap[l.highlight_id].push(l.profiles)
      }
      for (const v of (views || [])) {
        if (!viewsMap[v.highlight_id]) viewsMap[v.highlight_id] = []
        viewsMap[v.highlight_id].push({
          viewer_id: v.viewer_id,
          profile: v.profiles || null,
        })
      }
    }

    const grouped = {}
    for (const h of (data || [])) {
      const uid = h.user_id
      if (!grouped[uid]) grouped[uid] = { profile: h.profiles, items: [] }
      grouped[uid].items.push({
        ...h,
        likes: likesMap[h.id] || [],
        likerProfiles: likerProfilesMap[h.id] || [],
        viewers: viewsMap[h.id] || [],
      })
    }
    setHighlights(Object.values(grouped))
    setLoading(false)
  }, [user])

  useEffect(() => { fetchHighlights() }, [fetchHighlights])

  async function createHighlight({ content, file, mediaType, backgroundColor, visibility = 'public' }) {
    let mediaUrl = null
    let finalMediaType = mediaType || 'text'
    if (file) {
      const ext = file.name.split('.').pop().toLowerCase()
      const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`
      await uploadFile('highlights', path, file)
      mediaUrl = await getSignedUrl('highlights', path, 60 * 60 * 48)
      finalMediaType = file.type.startsWith('video/') ? 'video' : 'image'
    }
    const { error } = await supabase.from('highlights').insert({
      user_id: user.id, content: content || null,
      media_url: mediaUrl, media_type: finalMediaType,
      background_color: backgroundColor || '#1a1a2e',
      visibility,
    })
    if (error) throw error
    fetchHighlights()
  }

  async function deleteHighlight(id) {
    await supabase.from('highlights').delete().eq('id', id).eq('user_id', user.id)
    fetchHighlights()
  }

  async function markViewed(highlightId) {
    await supabase.from('highlight_views').upsert(
      { highlight_id: highlightId, viewer_id: user.id },
      { onConflict: 'highlight_id,viewer_id' }
    )
    setHighlights(prev => prev.map(group => ({
      ...group,
      items: group.items.map(item => {
        if (item.id !== highlightId) return item
        if (item.viewers.some(v => v.viewer_id === user.id)) return item
        return { ...item, viewers: [...item.viewers, { viewer_id: user.id, profile: null }] }
      }),
    })))
  }

  async function toggleLike(highlightId, currentlyLiked) {
    if (currentlyLiked) {
      await supabase.from('highlight_likes').delete().eq('highlight_id', highlightId).eq('user_id', user.id)
    } else {
      await supabase.from('highlight_likes').upsert(
        { highlight_id: highlightId, user_id: user.id },
        { onConflict: 'highlight_id,user_id' }
      )
    }
    setHighlights(prev => prev.map(group => ({
      ...group,
      items: group.items.map(item => {
        if (item.id !== highlightId) return item
        const likes = currentlyLiked
          ? item.likes.filter(id => id !== user.id)
          : [...item.likes, user.id]
        return { ...item, likes }
      }),
    })))
  }

  async function addReply(highlightId, content) {
    const { error } = await supabase.from('highlight_replies').insert({
      highlight_id: highlightId, user_id: user.id, content: content.trim(),
    })
    if (error) throw error
  }

  async function fetchReplies(highlightId) {
    const { data, error } = await supabase
      .from('highlight_replies')
      .select('*, profiles!highlight_replies_user_id_fkey(id, username, display_name, avatar_url)')
      .eq('highlight_id', highlightId)
      .order('created_at', { ascending: true })
    if (error) console.error('fetchReplies error:', error)
    return data || []
  }

  return { highlights, loading, createHighlight, deleteHighlight, markViewed, toggleLike, addReply, fetchReplies, refresh: fetchHighlights }
}

// ── Buddy system hook ──────────────────────────────────────────────────────────
export function useBuddies() {
  const { user } = useAuth()
  const [buddies, setBuddies] = useState([])   // profiles of people I added as buddy
  const [loading, setLoading] = useState(true)

  const fetchBuddies = useCallback(async () => {
    if (!user) return
    const { data, error } = await supabase
      .from('buddies')
      .select('buddy_id, profiles!buddies_buddy_id_fkey(id, username, display_name, avatar_url, is_online, is_verified)')
      .eq('user_id', user.id)
    if (error) { console.error(error); return }
    setBuddies((data || []).map(b => b.profiles).filter(Boolean))
    setLoading(false)
  }, [user])

  useEffect(() => { fetchBuddies() }, [fetchBuddies])

  async function addBuddy(buddyId) {
    await supabase.from('buddies').upsert({ user_id: user.id, buddy_id: buddyId }, { onConflict: 'user_id,buddy_id' })
    fetchBuddies()
  }

  async function removeBuddy(buddyId) {
    await supabase.from('buddies').delete().eq('user_id', user.id).eq('buddy_id', buddyId)
    fetchBuddies()
  }

  function isBuddy(userId) { return buddies.some(b => b.id === userId) }

  return { buddies, loading, addBuddy, removeBuddy, isBuddy, refresh: fetchBuddies }
}
