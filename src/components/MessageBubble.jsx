import { useState, useRef, useEffect } from 'react'
import { useAuth } from '../hooks/useAuth.jsx'
import { supabase } from '../lib/supabase.js'
import Avatar from './ui/Avatar.jsx'
import { formatFullTime, formatBytes } from '../lib/helpers.js'
import { MSG_EDIT_WINDOW } from '../lib/constants.js'
import { IconDocument, IconDownload } from './ui/Icons.jsx'

// Quick reaction emojis shown on hover
const QUICK_REACTIONS = ['❤️','😂','😮','😢','😡','👍','👎','🔥']

function DoubleTickIcon({ seen }) {
  const color = seen ? '#7c6aff' : 'currentColor'
  return (
    <svg width="16" height="10" viewBox="0 0 16 10" fill="none" style={{ opacity: seen ? 1 : 0.45 }}>
      <path d="M1 5L4 8L8 2" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M6 5L9 8L13 2" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  )
}

function previewText(msg) {
  if (!msg) return ''
  if (msg.is_deleted) return 'Deleted message'
  switch (msg.message_type) {
    case 'image': return '📷 Photo'
    case 'video': return '🎬 Video'
    case 'voice': return '🎤 Voice note'
    case 'document': return `📄 ${msg.file_name || 'Document'}`
    default: return msg.content?.slice(0, 80) || ''
  }
}

export default function MessageBubble({ msg, onEdit, onDelete, onReply, onImageClick, readBy = [], replyMsg = null, reactions = [] }) {
  const { user } = useAuth()
  const [showMenu, setShowMenu] = useState(false)
  const [showReactions, setShowReactions] = useState(false)
  const [editing, setEditing] = useState(false)
  const [editText, setEditText] = useState(msg.content || '')
  const isMine = msg.sender_id === user?.id
  const withinWindow = Date.now() - new Date(msg.created_at).getTime() < MSG_EDIT_WINDOW
  const inputRef = useRef()
  const seenByOthers = readBy.some(r => r.user_id !== user?.id)

  // Group reactions: { emoji: [user_ids] }
  const reactionMap = {}
  for (const r of reactions) {
    if (!reactionMap[r.emoji]) reactionMap[r.emoji] = []
    reactionMap[r.emoji].push(r.user_id)
  }
  const reactionEntries = Object.entries(reactionMap)

  function startEdit() {
    setEditing(true); setEditText(msg.content); setShowMenu(false)
    setTimeout(() => inputRef.current?.focus(), 50)
  }
  function submitEdit() {
    if (editText.trim() && editText !== msg.content) onEdit(msg.id, editText.trim())
    setEditing(false)
  }

  async function sendReaction(emoji) {
    const already = (reactionMap[emoji] || []).includes(user?.id)
    if (already) {
      await supabase.from('message_reactions').delete()
        .eq('message_id', msg.id).eq('user_id', user.id).eq('emoji', emoji)
    } else {
      await supabase.from('message_reactions').upsert(
        { message_id: msg.id, user_id: user.id, emoji },
        { onConflict: 'message_id,user_id,emoji' }
      )
    }
    setShowReactions(false)
  }

  if (msg.is_deleted) {
    return (
      <div className={`msg-row ${isMine ? 'mine' : 'theirs'}`}>
        <div className="msg-bubble deleted"><span className="deleted-text">Message deleted</span></div>
      </div>
    )
  }

  return (
    <div className={`msg-row ${isMine ? 'mine' : 'theirs'}`}
      onMouseLeave={() => { setShowMenu(false); setShowReactions(false) }}>
      {!isMine && (
        <Avatar src={msg.profiles?.avatar_url} name={msg.profiles?.display_name || msg.profiles?.username}
          size={28} verified={msg.profiles?.is_verified} untrusted={msg.profiles?.is_trusted === false} />
      )}
      <div className="msg-content-wrap">
        {!isMine && <span className="msg-sender">{msg.profiles?.display_name || msg.profiles?.username}</span>}

        <div className={`msg-bubble ${isMine ? 'mine' : ''}`} onMouseEnter={() => setShowMenu(true)}>
          {msg.reply_to_id && (
            <div className="msg-reply-preview">
              <div className="msg-reply-author">{replyMsg?.profiles?.display_name || replyMsg?.profiles?.username || 'Unknown'}</div>
              <div className="msg-reply-text">{previewText(replyMsg)}</div>
            </div>
          )}

          {msg.message_type === 'text' && (
            editing ? (
              <div className="msg-edit-wrap">
                <input ref={inputRef} className="msg-edit-input" value={editText}
                  onChange={e => setEditText(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') submitEdit(); if (e.key === 'Escape') setEditing(false) }} />
                <button className="msg-edit-save" onClick={submitEdit}>✓</button>
                <button className="msg-edit-cancel" onClick={() => setEditing(false)}>✕</button>
              </div>
            ) : <p className="msg-text">{msg.content}</p>
          )}
          {msg.message_type === 'image' && (
            <img src={msg.file_url} alt={msg.file_name || 'Image'} className="msg-image"
              onClick={() => onImageClick?.(msg.file_url)} />
          )}
          {msg.message_type === 'video' && <video src={msg.file_url} controls className="msg-video" />}
          {msg.message_type === 'voice' && (
            <div className="msg-voice">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/>
                <path d="M19 10v2a7 7 0 01-14 0v-2"/>
                <line x1="12" y1="19" x2="12" y2="23"/>
              </svg>
              <audio src={msg.file_url} controls className="msg-audio" />
            </div>
          )}
          {msg.message_type === 'document' && (
            <a href={msg.file_url} target="_blank" rel="noopener noreferrer" className="msg-doc">
              <IconDocument size={22} />
              <div><div className="msg-doc-name">{msg.file_name}</div><div className="msg-doc-size">{formatBytes(msg.file_size)}</div></div>
              <IconDownload size={16} style={{ marginLeft: 4, opacity: 0.7 }} />
            </a>
          )}

          <div className="msg-meta">
            <span className="msg-time">{formatFullTime(msg.created_at)}</span>
            {msg.is_edited && <span className="msg-edited">edited</span>}
            {isMine && <span className="msg-read-receipt" title={seenByOthers ? 'Seen' : 'Delivered'}><DoubleTickIcon seen={seenByOthers} /></span>}
          </div>

          {/* Reaction quick-bar */}
          {showReactions && (
            <div className={`msg-reaction-bar ${isMine ? 'mine' : ''}`} onClick={e => e.stopPropagation()}>
              {QUICK_REACTIONS.map(e => (
                <button key={e} className={`reaction-quick-btn ${(reactionMap[e] || []).includes(user?.id) ? 'active' : ''}`}
                  onClick={() => sendReaction(e)}>{e}</button>
              ))}
            </div>
          )}

          {/* Context menu */}
          {showMenu && !showReactions && (
            <div className={`msg-menu ${isMine ? 'mine' : ''}`}>
              <button onClick={() => { setShowReactions(true); setShowMenu(false) }}>React</button>
              <button onClick={() => { onReply(msg); setShowMenu(false) }}>Reply</button>
              {isMine && withinWindow && msg.message_type === 'text' && <button onClick={startEdit}>Edit</button>}
              {isMine && withinWindow && <button className="danger" onClick={() => { onDelete(msg.id); setShowMenu(false) }}>Delete</button>}
            </div>
          )}
        </div>

        {/* Reaction badges below bubble */}
        {reactionEntries.length > 0 && (
          <div className={`msg-reactions ${isMine ? 'mine' : ''}`}>
            {reactionEntries.map(([emoji, userIds]) => (
              <button key={emoji}
                className={`reaction-badge ${userIds.includes(user?.id) ? 'mine' : ''}`}
                onClick={() => sendReaction(emoji)}
                title={`${userIds.length} ${userIds.length === 1 ? 'reaction' : 'reactions'}`}>
                {emoji} {userIds.length > 1 && <span>{userIds.length}</span>}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
