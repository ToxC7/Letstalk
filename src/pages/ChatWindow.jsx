import { useState, useEffect, useRef } from 'react'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../hooks/useAuth.jsx'
import { useMessages, useConversationMembers } from '../hooks/useChat.js'
import { useTyping } from '../hooks/useTyping.js'
import { useBuddies } from '../hooks/useHighlights.js'
import MessageBubble from '../components/MessageBubble.jsx'
import FileUploadButton from '../components/FileUploadButton.jsx'
import VoiceRecorder from '../components/VoiceRecorder.jsx'
import EmojiPicker from '../components/EmojiPicker.jsx'
import Avatar from '../components/ui/Avatar.jsx'
import Modal from '../components/ui/Modal.jsx'
import {
  IconPhone, IconVideo, IconBlock, IconUnlock,
  IconSettings, IconGroup, IconMenu, IconSend, IconClose,
} from '../components/ui/Icons.jsx'

export default function ChatWindow({ conversationId, onOpenGroupSettings, onStartCall, onOpenSidebar }) {
  const { user } = useAuth()
  const {
    messages, loading, loadingMore, hasMore, loadMore,
    readReceipts, replyMap, reactionsMap,
    sendMessage, editMessage, deleteMessage, uploadAndSend, markAsRead,
  } = useMessages(conversationId)
  const { members } = useConversationMembers(conversationId)
  const { typingUsers, startTyping, stopTyping } = useTyping(conversationId)
  const { isBuddy, addBuddy, removeBuddy } = useBuddies()

  const [conv, setConv] = useState(null)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const [replyTo, setReplyTo] = useState(null)
  const [isBlocked, setIsBlocked] = useState(false)
  const [showBlockModal, setShowBlockModal] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [lightboxSrc, setLightboxSrc] = useState(null)
  const [showEmojiPicker, setShowEmojiPicker] = useState(false)

  const bottomRef = useRef()
  const textareaRef = useRef()
  const messagesAreaRef = useRef()
  const prevScrollHeightRef = useRef(0)

  useEffect(() => {
    if (!conversationId) return
    supabase.from('conversations').select('*').eq('id', conversationId).single()
      .then(({ data }) => setConv(data))
  }, [conversationId])

  useEffect(() => {
    if (!conv || conv.type !== 'direct' || !user) return
    const other = members.find(m => m.user_id !== user.id)
    if (!other) return
    supabase.from('blocks').select('id').or(`blocker_id.eq.${user.id},blocker_id.eq.${other.user_id}`)
      .then(({ data }) => setIsBlocked((data?.length || 0) > 0))
  }, [conv, members, user])

  useEffect(() => {
    if (!loading) bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length, loading])

  useEffect(() => {
    if (!loadingMore && messagesAreaRef.current) {
      const el = messagesAreaRef.current
      el.scrollTop = el.scrollHeight - prevScrollHeightRef.current
    }
  }, [loadingMore])

  useEffect(() => { markAsRead() }, [conversationId, messages.length])

  useEffect(() => {
    if (!lightboxSrc) return
    const onKey = (e) => { if (e.key === 'Escape') setLightboxSrc(null) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [lightboxSrc])

  function handleLoadMore() {
    if (messagesAreaRef.current) prevScrollHeightRef.current = messagesAreaRef.current.scrollHeight
    loadMore()
  }

  const otherMember = conv?.type === 'direct' ? members.find(m => m.user_id !== user?.id) : null
  const otherProfile = otherMember?.profiles
  const myMember = members.find(m => m.user_id === user?.id)
  const isGroup = conv?.type === 'group'
  const otherMembers = isGroup ? members.filter(m => m.user_id !== user?.id) : []

  const headerName = isGroup ? (conv?.name || 'Group') : (otherProfile?.display_name || otherProfile?.username || '…')
  const headerAvatar = isGroup ? conv?.avatar_url : otherProfile?.avatar_url
  const headerSub = isGroup
    ? `${members.length} members`
    : otherProfile?.is_online ? 'Online'
      : otherProfile?.last_seen ? `Last seen ${new Date(otherProfile.last_seen).toLocaleDateString()}` : ''

  const typingLabel = typingUsers.length === 1 ? `${typingUsers[0]} is typing…`
    : typingUsers.length > 1 ? 'Several people are typing…' : null

  async function handleSend() {
    const t = text.trim()
    if (!t || sending) return
    setSending(true); setSendError(''); setText(''); stopTyping()
    try {
      await sendMessage({ content: t, type: 'text', replyToId: replyTo?.id })
      setReplyTo(null)
    } catch { setText(t); setSendError('Failed to send. Click to retry.') }
    finally { setSending(false) }
  }

  function handleKeyDown(e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend() } }
  function handleTextChange(e) { setText(e.target.value); if (e.target.value) startTyping(); else stopTyping() }

  function handleEmojiSelect(emoji) {
    setText(prev => prev + emoji)
    setShowEmojiPicker(false)
    textareaRef.current?.focus()
  }

  async function handleFile(file) {
    setUploading(true)
    try { await uploadAndSend(file, replyTo?.id); setReplyTo(null) }
    catch (e) { console.error(e) }
    finally { setUploading(false) }
  }

  async function handleVoiceSend(opts) {
    await sendMessage({ ...opts, replyToId: replyTo?.id })
    setReplyTo(null)
  }

  async function startCall(callType) {
    const { data: callLog } = await supabase.from('call_logs').insert({
      conversation_id: conversationId, caller_id: user.id, call_type: callType, status: 'ringing',
    }).select().single()
    if (!callLog) return
    await supabase.from('call_participants').insert({ call_id: callLog.id, user_id: user.id, role: 'caller', joined_at: new Date().toISOString() })
    if (isGroup) {
      const others = otherMembers.map(m => m.profiles).filter(Boolean)
      if (others.length) await supabase.from('call_participants').insert(others.map(p => ({ call_id: callLog.id, user_id: p.id, role: 'participant' })))
      onStartCall({ callId: callLog.id, remoteUsers: others, remoteUser: others[0], callType, isIncoming: false, conversationId, isGroup: true, groupName: conv?.name, groupAvatar: conv?.avatar_url })
    } else {
      if (otherProfile) await supabase.from('call_participants').insert({ call_id: callLog.id, user_id: otherProfile.id, role: 'participant' })
      onStartCall({ callId: callLog.id, remoteUser: otherProfile, callType, isIncoming: false, conversationId, isGroup: false })
    }
  }

  async function toggleBlock() {
    if (!otherProfile) return
    if (isBlocked) {
      await supabase.from('blocks').delete().eq('blocker_id', user.id).eq('blocked_id', otherProfile.id)
      setIsBlocked(false)
    } else {
      await supabase.from('blocks').insert({ blocker_id: user.id, blocked_id: otherProfile.id })
      setIsBlocked(true)
    }
    setShowBlockModal(false)
  }

  function replyToPreview() {
    if (!replyTo) return null
    const name = replyTo.profiles?.display_name || replyTo.profiles?.username || 'Unknown'
    const preview = replyTo.is_deleted ? 'Deleted'
      : replyTo.message_type === 'image' ? 'Photo'
      : replyTo.message_type === 'video' ? 'Video'
      : replyTo.message_type === 'voice' ? 'Voice note'
      : replyTo.message_type === 'document' ? (replyTo.file_name || 'Document')
      : replyTo.content?.slice(0, 80) || ''
    return { name, preview }
  }

  if (!conversationId) return null
  const replyPreview = replyToPreview()

  return (
    <div className="chat-window-inner">
      <div className="chat-header">
        <button className="icon-btn hamburger-btn" onClick={onOpenSidebar}><IconMenu size={18} /></button>
        <Avatar src={headerAvatar} name={headerName} size={38}
          online={!isGroup && otherProfile?.is_online}
          verified={!isGroup && otherProfile?.is_verified}
          untrusted={!isGroup && otherProfile?.is_trusted === false} />
        <div className="chat-header-info">
          <div className="chat-header-name">{headerName}</div>
          <div className="chat-header-sub">{typingLabel ? <span className="typing-label">{typingLabel}</span> : headerSub}</div>
        </div>
        <div className="chat-header-actions">
          {!isGroup && otherProfile && (
            <>
              <button
                className={`icon-btn ${isBuddy(otherProfile.id) ? 'buddy-active' : ''}`}
                onClick={() => isBuddy(otherProfile.id) ? removeBuddy(otherProfile.id) : addBuddy(otherProfile.id)}
                title={isBuddy(otherProfile.id) ? 'Remove buddy' : 'Add as buddy (close friend)'}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill={isBuddy(otherProfile.id) ? 'var(--yellow)' : 'none'} stroke={isBuddy(otherProfile.id) ? 'var(--yellow)' : 'currentColor'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
              </button>
              <button className="icon-btn" onClick={() => startCall('voice')} title="Voice Call"><IconPhone size={16} /></button>
              <button className="icon-btn" onClick={() => startCall('video')} title="Video Call"><IconVideo size={16} /></button>
              <button className="icon-btn" onClick={() => setShowBlockModal(true)} title={isBlocked ? 'Unblock' : 'Block'}>
                {isBlocked ? <IconUnlock size={15} /> : <IconBlock size={15} />}
              </button>
            </>
          )}
          {isGroup && (
            <>
              <button className="icon-btn" onClick={() => startCall('voice')} title="Group Voice Call"><IconPhone size={16} /></button>
              <button className="icon-btn" onClick={() => startCall('video')} title="Group Video Call"><IconVideo size={16} /></button>
              {(myMember?.role === 'owner' || myMember?.role === 'admin') && (
                <button className="icon-btn" onClick={() => onOpenGroupSettings(conversationId)} title="Settings"><IconSettings size={15} /></button>
              )}
              <button className="icon-btn" onClick={() => onOpenGroupSettings(conversationId)} title="Members"><IconGroup size={15} /></button>
            </>
          )}
        </div>
      </div>

      <div className="messages-area" ref={messagesAreaRef}>
        {hasMore && (
          <div className="load-more-wrap">
            <button className="btn btn-ghost btn-sm load-more-btn" onClick={handleLoadMore} disabled={loadingMore}>
              {loadingMore ? <span className="spinner" /> : '↑ Load earlier messages'}
            </button>
          </div>
        )}
        {loading && <div className="msgs-loading"><span className="spinner" /></div>}
        {messages.map((msg, i) => {
          const prevMsg = messages[i - 1]
          const showDate = !prevMsg || new Date(msg.created_at).toDateString() !== new Date(prevMsg.created_at).toDateString()
          return (
            <div key={msg.id}>
              {showDate && (
                <div className="msgs-date-label">
                  {new Date(msg.created_at).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}
                </div>
              )}
              <MessageBubble
                msg={msg} onEdit={editMessage} onDelete={deleteMessage}
                onReply={(m) => { setReplyTo(m); textareaRef.current?.focus() }}
                onImageClick={setLightboxSrc}
                readBy={readReceipts[msg.id] || []}
                replyMsg={msg.reply_to_id ? replyMap[msg.reply_to_id] || null : null}
                reactions={reactionsMap[msg.id] || []}
              />
            </div>
          )
        })}
        <div ref={bottomRef} />
      </div>

      {typingLabel && (
        <div className="typing-bar">
          <span className="typing-dots"><span /><span /><span /></span>
          <span className="typing-bar-label">{typingLabel}</span>
        </div>
      )}

      {replyTo && replyPreview && (
        <div className="reply-bar">
          <div className="reply-bar-content">
            <div className="reply-bar-label">↩ Replying to {replyPreview.name}</div>
            <div className="reply-bar-text">{replyPreview.preview}</div>
          </div>
          <button className="reply-close" onClick={() => setReplyTo(null)}><IconClose size={14} /></button>
        </div>
      )}

      {sendError && <div className="send-error-banner" onClick={() => { setSendError(''); handleSend() }}>{sendError}</div>}

      {isBlocked ? (
        <div className="blocked-notice">You have blocked this user. Unblock to send messages.</div>
      ) : (
        <div className="chat-input-wrap">
          {showEmojiPicker && (
            <EmojiPicker onSelect={handleEmojiSelect} onClose={() => setShowEmojiPicker(false)} />
          )}
          <div className="chat-input-bar">
            <FileUploadButton onFile={handleFile} disabled={uploading || sending} />
            <VoiceRecorder conversationId={conversationId} onSend={handleVoiceSend} disabled={uploading || sending} />
            <button
              type="button"
              className="icon-btn emoji-toggle-btn"
              onClick={() => setShowEmojiPicker(p => !p)}
              title="Emoji"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10"/>
                <path d="M8 14s1.5 2 4 2 4-2 4-2"/>
                <line x1="9" y1="9" x2="9.01" y2="9" strokeLinecap="round" strokeWidth="2.5"/>
                <line x1="15" y1="9" x2="15.01" y2="9" strokeLinecap="round" strokeWidth="2.5"/>
              </svg>
            </button>
            <textarea
              ref={textareaRef}
              className="chat-textarea"
              placeholder={uploading ? 'Uploading…' : 'Message…'}
              value={text}
              onChange={handleTextChange}
              onKeyDown={handleKeyDown}
              onBlur={stopTyping}
              rows={1}
              disabled={uploading || sending}
            />
            <button className="chat-send-btn" onClick={handleSend} disabled={!text.trim() || sending || uploading}>
              <IconSend size={17} />
            </button>
          </div>
        </div>
      )}

      <Modal open={showBlockModal} onClose={() => setShowBlockModal(false)} title={isBlocked ? 'Unblock User' : 'Block User'} width={360}>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginBottom: 16 }}>
          {isBlocked ? `Unblock ${otherProfile?.display_name || otherProfile?.username}?`
            : `Block ${otherProfile?.display_name || otherProfile?.username}? They won't be able to message you.`}
        </p>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setShowBlockModal(false)}>Cancel</button>
          <button className={`btn ${isBlocked ? 'btn-primary' : 'btn-danger'}`} style={{ flex: 1 }} onClick={toggleBlock}>
            {isBlocked ? 'Unblock' : 'Block'}
          </button>
        </div>
      </Modal>

      {lightboxSrc && (
        <div className="lightbox-overlay" onClick={() => setLightboxSrc(null)}>
          <button className="lightbox-close" onClick={() => setLightboxSrc(null)}><IconClose size={16} /></button>
          <img src={lightboxSrc} className="lightbox-img" onClick={e => e.stopPropagation()} alt="Preview" />
        </div>
      )}
    </div>
  )
}
