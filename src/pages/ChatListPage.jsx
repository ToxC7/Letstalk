import { useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../hooks/useAuth.jsx'
import { useConversations } from '../hooks/useChat.js'
import Avatar from '../components/ui/Avatar.jsx'
import Modal from '../components/ui/Modal.jsx'
import HighlightsBar from '../components/HighlightsBar.jsx'
import { formatTime } from '../lib/helpers.js'
import {
  IconCallLog, IconGroup, IconLogout, IconMenu,
} from '../components/ui/Icons.jsx'

export default function ChatListPage({ onSelectConversation, selectedId }) {
  const { user, profile, signOut } = useAuth()
  const { conversations, loading } = useConversations()
  const [search, setSearch] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [showNewGroup, setShowNewGroup] = useState(false)
  const [groupName, setGroupName] = useState('')
  const [groupMembers, setGroupMembers] = useState([])
  const [memberSearch, setMemberSearch] = useState('')
  const [memberResults, setMemberResults] = useState([])
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteSent, setInviteSent] = useState(false)

  async function searchUsers(q) {
    if (!q.trim()) { setSearchResults([]); return }
    const { data } = await supabase.from('profiles')
      .select('id, username, display_name, avatar_url, is_online, is_verified, is_trusted')
      .ilike('username', `%${q}%`)
      .neq('id', user.id)
      .limit(8)
    setSearchResults(data || [])
  }

  async function openDM(otherUserId) {
    const { data, error } = await supabase.rpc('get_or_create_direct_conversation', { other_user_id: otherUserId })
    if (error) { console.error(error); return }
    setSearch(''); setSearchResults([])
    onSelectConversation(data)
  }

  async function searchGroupMembers(q) {
    if (!q.trim()) { setMemberResults([]); return }
    const { data } = await supabase.from('profiles')
      .select('id, username, display_name, avatar_url')
      .ilike('username', `%${q}%`)
      .neq('id', user.id)
      .limit(6)
    setMemberResults(data || [])
  }

  function toggleMember(p) {
    setGroupMembers(prev => prev.find(m => m.id === p.id) ? prev.filter(m => m.id !== p.id) : [...prev, p])
  }

  async function createGroup() {
    if (!groupName.trim() || groupMembers.length === 0) return
    setCreating(true)
    setCreateError('')
    try {
      // Use the SECURITY DEFINER RPC to bypass RLS chicken-and-egg issue
      const memberIds = groupMembers.map(m => m.id)
      const { data: convId, error } = await supabase.rpc('create_group_conversation', {
        p_name: groupName.trim(),
        p_member_ids: memberIds,
      })
      if (error) throw error
      setShowNewGroup(false)
      setGroupName('')
      setGroupMembers([])
      onSelectConversation(convId)
    } catch (err) {
      console.error('Create group error:', err)
      setCreateError(err.message || 'Failed to create group. Try again.')
    } finally {
      setCreating(false)
    }
  }

  async function sendInvite() {
    if (!inviteEmail.trim()) return
    await supabase.from('invites').insert({ inviter_id: user.id, email: inviteEmail.trim() })
    setInviteSent(true)
    setTimeout(() => { setInviteSent(false); setInviteEmail('') }, 3000)
  }

  const filtered = conversations.filter(c => {
    const name = c.type === 'direct'
      ? (c.otherUser?.display_name || c.otherUser?.username || '')
      : (c.name || '')
    return name.toLowerCase().includes(search.toLowerCase())
  })

  function getConvName(c) {
    return c.type === 'direct' ? (c.otherUser?.display_name || c.otherUser?.username || 'Unknown') : (c.name || 'Group')
  }

  function getConvAvatar(c) {
    return c.type === 'direct' ? c.otherUser?.avatar_url : c.avatar_url
  }

  function getLastMsgPreview(c) {
    if (!c.lastMessage) return 'No messages yet'
    if (c.lastMessage.is_deleted) return 'Message deleted'
    if (c.lastMessage.message_type === 'text') return c.lastMessage.content?.slice(0, 40) || ''
    if (c.lastMessage.message_type === 'image') return 'Photo'
    if (c.lastMessage.message_type === 'video') return 'Video'
    if (c.lastMessage.message_type === 'voice') return 'Voice note'
    if (c.lastMessage.message_type === 'document') return 'Document'
    return ''
  }

  return (
    <div className="chatlist-page">
      <div className="sidebar-header">
        <div className="sidebar-logo">
          <IconChat24 />
          Letstalk
        </div>
        <div className="sidebar-actions">
          <button className="icon-btn" onClick={() => onSelectConversation('calllogs')} title="Call Logs">
            <IconCallLog size={16} />
          </button>
          <button className="icon-btn" onClick={() => setShowNewGroup(true)} title="New Group">
            <IconGroup size={16} />
          </button>
          <button className="icon-btn" onClick={signOut} title="Sign Out">
            <IconLogout size={16} />
          </button>
        </div>
      </div>

      {/* My profile */}
      <div className="my-profile-mini" onClick={() => onSelectConversation('profile')}>
        <Avatar
          src={profile?.avatar_url}
          name={profile?.display_name || profile?.username}
          size={36}
          online
          verified={profile?.is_verified}
          untrusted={profile?.is_trusted === false}
        />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="my-name" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            {profile?.display_name || profile?.username}
          </div>
          <div className="my-status">{profile?.bio || 'Online'}</div>
        </div>
      </div>

      <HighlightsBar />

      {/* Search */}
      <div className="search-wrap">
        <input
          className="input-field search-input"
          placeholder="Search users or chats…"
          value={search}
          onChange={e => { setSearch(e.target.value); searchUsers(e.target.value) }}
        />
      </div>

      {searchResults.length > 0 && (
        <div className="search-results">
          {searchResults.map(u => (
            <button key={u.id} className="search-result-item" onClick={() => openDM(u.id)}>
              <Avatar
                src={u.avatar_url}
                name={u.display_name || u.username}
                size={36}
                online={u.is_online}
                verified={u.is_verified}
                untrusted={u.is_trusted === false}
              />
              <div>
                <div className="result-name" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  {u.display_name || u.username}
                </div>
                <div className="result-username">@{u.username}</div>
              </div>
            </button>
          ))}
          <div className="invite-section">
            <span className="invite-hint">Not finding them?</span>
            <input className="input-field invite-email" placeholder="Email to invite…" value={inviteEmail}
              onChange={e => setInviteEmail(e.target.value)} />
            {inviteSent
              ? <span className="invite-sent">Invite sent!</span>
              : <button className="btn btn-ghost btn-sm" onClick={sendInvite}>Send Invite</button>
            }
          </div>
        </div>
      )}

      {/* Conversation list */}
      <div className="conv-list">
        {loading ? (
          <div className="conv-loading"><span className="spinner" /></div>
        ) : filtered.length === 0 ? (
          <div className="conv-empty">
            <div>No conversations yet.</div>
            <div className="conv-empty-hint">Search a username above to start chatting</div>
          </div>
        ) : (
          filtered.map(c => {
            const hasUnread = c.lastMessage &&
              c.lastMessage.sender_id !== user.id &&
              (!c.lastReadAt || new Date(c.lastMessage.created_at) > new Date(c.lastReadAt))
            return (
              <button
                key={c.id}
                className={`conv-item ${selectedId === c.id ? 'active' : ''} ${hasUnread ? 'unread' : ''}`}
                onClick={() => onSelectConversation(c.id)}
              >
                <Avatar
                  src={getConvAvatar(c)}
                  name={getConvName(c)}
                  size={44}
                  online={c.type === 'direct' && c.otherUser?.is_online}
                  verified={c.type === 'direct' && c.otherUser?.is_verified}
                  untrusted={c.type === 'direct' && c.otherUser?.is_trusted === false}
                />
                <div className="conv-info">
                  <div className="conv-top">
                    <span className="conv-name">{getConvName(c)}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                      <span className="conv-time">{formatTime(c.last_message_at)}</span>
                      {hasUnread && <span className="unread-dot" />}
                    </div>
                  </div>
                  <div className="conv-preview">{getLastMsgPreview(c)}</div>
                </div>
              </button>
            )
          })
        )}
      </div>

      {/* New Group Modal */}
      <Modal open={showNewGroup} onClose={() => { setShowNewGroup(false); setCreateError('') }} title="New Group Chat">
        <div className="new-group-form">
          <input
            className="input-field"
            placeholder="Group name…"
            value={groupName}
            onChange={e => setGroupName(e.target.value)}
          />
          <input
            className="input-field"
            placeholder="Search members by username…"
            value={memberSearch}
            onChange={e => { setMemberSearch(e.target.value); searchGroupMembers(e.target.value) }}
          />
          {memberResults.map(p => (
            <button key={p.id} className={`member-result ${groupMembers.find(m => m.id === p.id) ? 'selected' : ''}`} onClick={() => toggleMember(p)}>
              <Avatar src={p.avatar_url} name={p.display_name || p.username} size={30} />
              <span>{p.display_name || p.username} <span style={{ color: 'var(--text-muted)' }}>@{p.username}</span></span>
              <span style={{ marginLeft: 'auto' }}>{groupMembers.find(m => m.id === p.id) ? '✓' : '+'}</span>
            </button>
          ))}
          {groupMembers.length > 0 && (
            <div className="selected-members">
              {groupMembers.map(m => (
                <span key={m.id} className="member-chip">
                  {m.display_name || m.username}
                  <button onClick={() => toggleMember(m)}>×</button>
                </span>
              ))}
            </div>
          )}
          {createError && <div className="alert alert-error">{createError}</div>}
          <button
            className="btn btn-primary"
            style={{ width: '100%', marginTop: 4 }}
            disabled={!groupName.trim() || groupMembers.length === 0 || creating}
            onClick={createGroup}
          >
            {creating ? <span className="spinner" /> : 'Create Group'}
          </button>
        </div>
      </Modal>
    </div>
  )
}

// Inline SVG for sidebar logo (avoids emoji)
function IconChat24() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
      <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"
        fill="url(#chatGrad)" stroke="none"/>
      <defs>
        <linearGradient id="chatGrad" x1="2" y1="3" x2="22" y2="21">
          <stop offset="0%" stopColor="#7c6aff"/>
          <stop offset="100%" stopColor="#6c5ce7"/>
        </linearGradient>
      </defs>
    </svg>
  )
}
