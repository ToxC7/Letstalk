import { useEffect, useRef, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase.js'
import { useAuth } from './useAuth.jsx'
import { detectFileType, generateFilePath, uploadFile, getSignedUrl } from '../lib/helpers.js'

export function useConversations() {
  const { user } = useAuth()
  const [conversations, setConversations] = useState([])
  const [loading, setLoading] = useState(true)

  const fetchConversations = useCallback(async () => {
    if (!user) return
    try {
      const { data: memberships, error: mErr } = await supabase
        .from('conversation_members').select('conversation_id, role, last_read_at, is_muted').eq('user_id', user.id)
      if (mErr) throw mErr
      if (!memberships?.length) { setConversations([]); setLoading(false); return }
      const convIds = memberships.map(m => m.conversation_id)
      const { data: convs, error: cErr } = await supabase
        .from('conversations').select('id, type, name, avatar_url, last_message_at')
        .in('id', convIds).order('last_message_at', { ascending: false })
      if (cErr) throw cErr
      const { data: lastMsgs } = await supabase
        .from('messages').select('id, conversation_id, content, message_type, created_at, sender_id, is_deleted')
        .in('conversation_id', convIds).order('created_at', { ascending: false })
      const lastMsgMap = {}
      for (const msg of (lastMsgs || [])) { if (!lastMsgMap[msg.conversation_id]) lastMsgMap[msg.conversation_id] = msg }
      const directConvIds = (convs || []).filter(c => c.type === 'direct').map(c => c.id)
      const otherMembersMap = {}
      if (directConvIds.length) {
        const { data: otherMembers } = await supabase
          .from('conversation_members')
          .select('conversation_id, profiles(id, username, display_name, avatar_url, is_online, last_seen, is_verified, is_trusted)')
          .in('conversation_id', directConvIds).neq('user_id', user.id)
        for (const m of (otherMembers || [])) otherMembersMap[m.conversation_id] = m.profiles
      }
      const membershipMap = {}
      for (const m of memberships) membershipMap[m.conversation_id] = m
      setConversations((convs || []).map(conv => ({
        ...conv, myRole: membershipMap[conv.id]?.role, isMuted: membershipMap[conv.id]?.is_muted,
        lastReadAt: membershipMap[conv.id]?.last_read_at, lastMessage: lastMsgMap[conv.id] || null,
        otherUser: otherMembersMap[conv.id] || null,
      })))
    } catch (err) { console.error('fetchConversations error:', err) }
    finally { setLoading(false) }
  }, [user])

  useEffect(() => { fetchConversations() }, [fetchConversations])

  useEffect(() => {
    if (!user) return
    const channel = supabase.channel(`convlist:${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, fetchConversations)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversation_members', filter: `user_id=eq.${user.id}` }, fetchConversations)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, (payload) => {
        const u = payload.new
        setConversations(prev => prev.map(c =>
          c.type === 'direct' && c.otherUser?.id === u.id
            ? { ...c, otherUser: { ...c.otherUser, is_online: u.is_online, last_seen: u.last_seen } }
            : c
        ))
      })
      .subscribe()
    return () => channel.unsubscribe()
  }, [user, fetchConversations])

  return { conversations, loading, refresh: fetchConversations }
}

const PAGE_SIZE = 50

export function useMessages(conversationId) {
  const { user } = useAuth()
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [readReceipts, setReadReceipts] = useState({})
  const [replyMap, setReplyMap] = useState({})
  // reactionsMap: messageId -> [{ message_id, user_id, emoji }]
  const [reactionsMap, setReactionsMap] = useState({})
  const channelRef = useRef(null)
  const readChannelRef = useRef(null)
  const reactChannelRef = useRef(null)
  const messagesRef = useRef([])
  const readReceiptsRef = useRef({})

  useEffect(() => { messagesRef.current = messages }, [messages])
  useEffect(() => { readReceiptsRef.current = readReceipts }, [readReceipts])

  const fetchMessages = useCallback(async () => {
    if (!conversationId) return
    const { data, error } = await supabase
      .from('messages')
      .select('*, profiles(id, username, display_name, avatar_url, is_verified, is_trusted)')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: false }).limit(PAGE_SIZE)
    if (error) { console.error('fetchMessages error:', error); setLoading(false); return }
    const sorted = (data || []).reverse()
    setMessages(sorted)
    setHasMore((data || []).length === PAGE_SIZE)
    setLoading(false)

    if (sorted.length) {
      const msgIds = sorted.map(m => m.id)
      const [{ data: reads }, { data: reactData }, replyResult] = await Promise.all([
        supabase.from('message_reads').select('message_id, user_id, read_at').in('message_id', msgIds),
        supabase.from('message_reactions').select('message_id, user_id, emoji').in('message_id', msgIds),
        (async () => {
          const replyIds = [...new Set(sorted.filter(m => m.reply_to_id).map(m => m.reply_to_id))]
          if (!replyIds.length) return { data: [] }
          return supabase.from('messages').select('id, content, message_type, sender_id, file_name, is_deleted, profiles(id, username, display_name)').in('id', replyIds)
        })(),
      ])
      const rmap = {}
      for (const r of (reads || [])) { if (!rmap[r.message_id]) rmap[r.message_id] = []; rmap[r.message_id].push(r) }
      setReadReceipts(rmap)
      const emap = {}
      for (const r of (reactData || [])) { if (!emap[r.message_id]) emap[r.message_id] = []; emap[r.message_id].push(r) }
      setReactionsMap(emap)
      const rm = {}
      for (const r of (replyResult.data || [])) rm[r.id] = r
      setReplyMap(rm)
    }
  }, [conversationId])

  const loadMore = useCallback(async () => {
    if (!conversationId || loadingMore) return
    setLoadingMore(true)
    const oldest = messages[0]
    if (!oldest) { setLoadingMore(false); return }
    const { data, error } = await supabase
      .from('messages').select('*, profiles(id, username, display_name, avatar_url, is_verified, is_trusted)')
      .eq('conversation_id', conversationId).order('created_at', { ascending: false }).lt('created_at', oldest.created_at).limit(PAGE_SIZE)
    if (!error && data) {
      const sorted = data.reverse()
      setMessages(prev => [...sorted, ...prev])
      setHasMore(data.length === PAGE_SIZE)
      const replyIds = [...new Set(sorted.filter(m => m.reply_to_id).map(m => m.reply_to_id))]
      if (replyIds.length) {
        const { data: replies } = await supabase.from('messages')
          .select('id, content, message_type, sender_id, file_name, is_deleted, profiles(id, username, display_name)').in('id', replyIds)
        const rm = {}; for (const r of (replies || [])) rm[r.id] = r
        setReplyMap(prev => ({ ...prev, ...rm }))
      }
    }
    setLoadingMore(false)
  }, [conversationId, messages, loadingMore])

  useEffect(() => {
    setMessages([]); setLoading(true); setHasMore(false)
    setReadReceipts({}); setReplyMap({}); setReactionsMap({})
    const t = setTimeout(() => fetchMessages(), 80)
    return () => clearTimeout(t)
  }, [fetchMessages])

  // Messages realtime channel
  useEffect(() => {
    if (!conversationId || !user) return
    if (channelRef.current) channelRef.current.unsubscribe()
    const channel = supabase.channel(`messages:${conversationId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` }, async (payload) => {
        const { data } = await supabase.from('messages')
          .select('*, profiles(id, username, display_name, avatar_url, is_verified, is_trusted)').eq('id', payload.new.id).single()
        if (data) {
          setMessages(prev => prev.find(m => m.id === data.id) ? prev : [...prev, data])
          if (data.reply_to_id) {
            setReplyMap(prev => {
              if (prev[data.reply_to_id]) return prev
              supabase.from('messages').select('id, content, message_type, sender_id, file_name, is_deleted, profiles(id, username, display_name)')
                .eq('id', data.reply_to_id).single().then(({ data: r }) => { if (r) setReplyMap(p => ({ ...p, [r.id]: r })) })
              return prev
            })
          }
        }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` }, async (payload) => {
        const { data } = await supabase.from('messages')
          .select('*, profiles(id, username, display_name, avatar_url, is_verified, is_trusted)').eq('id', payload.new.id).single()
        if (data) setMessages(prev => prev.map(m => m.id === data.id ? data : m))
      })
      .subscribe()
    channelRef.current = channel
    return () => channel.unsubscribe()
  }, [conversationId, user])

  // Read receipts realtime
  useEffect(() => {
    if (!conversationId || !user) return
    if (readChannelRef.current) readChannelRef.current.unsubscribe()
    const readChannel = supabase.channel(`reads:${conversationId}:${user.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'message_reads' }, (payload) => {
        const r = payload.new
        if (!messagesRef.current.find(m => m.id === r.message_id)) return
        setReadReceipts(prev => ({
          ...prev,
          [r.message_id]: [...(prev[r.message_id] || []).filter(x => x.user_id !== r.user_id), { user_id: r.user_id, read_at: r.read_at }],
        }))
      }).subscribe()
    readChannelRef.current = readChannel
    return () => readChannel.unsubscribe()
  }, [conversationId, user])

  // Reactions realtime
  useEffect(() => {
    if (!conversationId || !user) return
    if (reactChannelRef.current) reactChannelRef.current.unsubscribe()
    const reactChannel = supabase.channel(`reactions:${conversationId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'message_reactions' }, (payload) => {
        const r = payload.new
        if (!messagesRef.current.find(m => m.id === r.message_id)) return
        setReactionsMap(prev => ({
          ...prev,
          [r.message_id]: [...(prev[r.message_id] || []).filter(x => !(x.user_id === r.user_id && x.emoji === r.emoji)), r],
        }))
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'message_reactions' }, (payload) => {
        const r = payload.old
        setReactionsMap(prev => ({
          ...prev,
          [r.message_id]: (prev[r.message_id] || []).filter(x => !(x.user_id === r.user_id && x.emoji === r.emoji)),
        }))
      }).subscribe()
    reactChannelRef.current = reactChannel
    return () => reactChannel.unsubscribe()
  }, [conversationId, user])

  async function sendMessage({ content, type = 'text', fileUrl, fileName, fileSize, mimeType, durationSeconds, thumbnailUrl, replyToId }) {
    if (!user || !conversationId) throw new Error('Not authenticated')
    const { error } = await supabase.from('messages').insert({
      conversation_id: conversationId, sender_id: user.id, content, message_type: type,
      file_url: fileUrl, file_name: fileName, file_size: fileSize, mime_type: mimeType,
      duration_seconds: durationSeconds, thumbnail_url: thumbnailUrl, reply_to_id: replyToId || null,
    })
    if (error) throw error
  }

  async function editMessage(messageId, newContent) {
    const { error } = await supabase.from('messages')
      .update({ content: newContent, is_edited: true, edited_at: new Date().toISOString() })
      .eq('id', messageId).eq('sender_id', user.id)
    if (error) throw error
  }

  async function deleteMessage(messageId) {
    const { error } = await supabase.from('messages')
      .update({ is_deleted: true, deleted_at: new Date().toISOString(), content: null, file_url: null })
      .eq('id', messageId).eq('sender_id', user.id)
    if (error) throw error
  }

  async function uploadAndSend(file, replyToId) {
    const fileType = detectFileType(file.type)
    const path = generateFilePath(user.id, conversationId, file)
    await uploadFile('chat-media', path, file)
    const url = await getSignedUrl('chat-media', path, 60 * 60 * 24 * 7)
    await sendMessage({ type: fileType, fileUrl: url, fileName: file.name, fileSize: file.size, mimeType: file.type, replyToId })
  }

  async function markAsRead() {
    if (!user || !conversationId) return
    const current = messagesRef.current; if (!current.length) return
    const currentRR = readReceiptsRef.current
    await supabase.from('conversation_members').update({ last_read_at: new Date().toISOString() })
      .eq('conversation_id', conversationId).eq('user_id', user.id)
    const unread = current.filter(m => m.sender_id !== user.id && !(currentRR[m.id] || []).find(r => r.user_id === user.id))
    if (!unread.length) return
    const { error } = await supabase.from('message_reads').upsert(
      unread.map(m => ({ message_id: m.id, user_id: user.id })), { onConflict: 'message_id,user_id' }
    )
    if (!error) {
      setReadReceipts(prev => {
        const next = { ...prev }
        for (const m of unread) next[m.id] = [...(next[m.id] || []).filter(r => r.user_id !== user.id), { user_id: user.id, read_at: new Date().toISOString() }]
        return next
      })
    }
  }

  return { messages, loading, loadingMore, hasMore, loadMore, readReceipts, replyMap, reactionsMap, sendMessage, editMessage, deleteMessage, uploadAndSend, refresh: fetchMessages, markAsRead }
}

export function useConversationMembers(conversationId) {
  const [members, setMembers] = useState([])
  const [loading, setLoading] = useState(true)

  const fetchMembers = useCallback(async () => {
    if (!conversationId) return
    const { data, error } = await supabase
      .from('conversation_members')
      .select('*, profiles(id, username, display_name, avatar_url, is_online, last_seen, bio, is_verified, is_trusted)')
      .eq('conversation_id', conversationId)
    if (error) { console.error(error); return }
    setMembers(data || []); setLoading(false)
  }, [conversationId])

  useEffect(() => { fetchMembers() }, [fetchMembers])

  useEffect(() => {
    if (!conversationId) return
    const channel = supabase.channel(`members:${conversationId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversation_members', filter: `conversation_id=eq.${conversationId}` }, fetchMembers)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, (payload) => {
        setMembers(prev => prev.map(m =>
          m.profiles?.id === payload.new.id
            ? { ...m, profiles: { ...m.profiles, is_online: payload.new.is_online, last_seen: payload.new.last_seen } }
            : m
        ))
      })
      .subscribe()
    return () => channel.unsubscribe()
  }, [conversationId, fetchMembers])

  return { members, loading, refresh: fetchMembers }
}
