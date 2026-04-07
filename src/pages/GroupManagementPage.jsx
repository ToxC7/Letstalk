import { useState, useEffect, useRef } from 'react'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../hooks/useAuth.jsx'
import { useConversationMembers } from '../hooks/useChat.js'
import { uploadFile, getPublicUrl } from '../lib/helpers.js'
import Avatar from '../components/ui/Avatar.jsx'
import Modal from '../components/ui/Modal.jsx'

export default function GroupManagementPage({ conversationId, onBack }) {
  const { user } = useAuth()
  const { members, loading, refresh } = useConversationMembers(conversationId)
  const [conv, setConv] = useState(null)
  const [editName, setEditName] = useState('')
  const [editDesc, setEditDesc] = useState('')
  const [saving, setSaving] = useState(false)
  const [avatarUploading, setAvatarUploading] = useState(false)
  const [addSearch, setAddSearch] = useState('')
  const [addResults, setAddResults] = useState([])
  const [adding, setAdding] = useState(false)
  const [showLeaveModal, setShowLeaveModal] = useState(false)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const avatarInputRef = useRef()

  const myMember = members.find(m => m.user_id === user?.id)
  const isOwner = myMember?.role === 'owner'
  const isAdmin = myMember?.role === 'admin' || isOwner
  const existingIds = new Set(members.map(m => m.user_id))

  useEffect(() => {
    supabase.from('conversations').select('*').eq('id', conversationId).single()
      .then(({ data }) => { setConv(data); setEditName(data?.name || ''); setEditDesc(data?.description || '') })
  }, [conversationId])

  async function handleAvatarUpload(e) {
    const file = e.target.files?.[0]; if (!file) return
    if (file.size > 5 * 1024 * 1024) return
    setAvatarUploading(true)
    try {
      const path = `group-${conversationId}.${file.name.split('.').pop()}`
      await uploadFile('avatars', path, file)
      const url = getPublicUrl('avatars', path)
      await supabase.from('conversations').update({ avatar_url: url }).eq('id', conversationId)
      setConv(c => ({ ...c, avatar_url: url }))
    } catch (err) { console.error(err) }
    finally { setAvatarUploading(false) }
  }

  async function saveGroupInfo() {
    setSaving(true)
    await supabase.from('conversations').update({ name: editName.trim(), description: editDesc.trim() }).eq('id', conversationId)
    setConv(c => ({ ...c, name: editName.trim(), description: editDesc.trim() }))
    setSaving(false)
  }

  async function searchNewMembers(q) {
    if (!q.trim()) { setAddResults([]); return }
    const { data } = await supabase.from('profiles')
      .select('id, username, display_name, avatar_url').ilike('username', `%${q}%`).neq('id', user.id).limit(6)
    setAddResults((data || []).filter(u => !existingIds.has(u.id)))
  }

  async function addMember(p) {
    setAdding(true)
    await supabase.from('conversation_members').insert({ conversation_id: conversationId, user_id: p.id, role: 'member' })
    setAddSearch(''); setAddResults([]); refresh(); setAdding(false)
  }

  async function removeMember(memberId) {
    await supabase.from('conversation_members').delete().eq('conversation_id', conversationId).eq('user_id', memberId)
    refresh()
  }

  // Admin can promote member→admin or demote admin→member
  // Only owner can do anything with admins
  async function changeRole(memberId, newRole) {
    await supabase.from('conversation_members').update({ role: newRole }).eq('conversation_id', conversationId).eq('user_id', memberId)
    refresh()
  }

  async function leaveGroup() {
    await supabase.rpc('leave_group', { p_conversation_id: conversationId })
    onBack()
  }

  async function deleteGroup() {
    await supabase.from('conversations').delete().eq('id', conversationId)
    onBack()
  }

  // Determine what actions current user can take on a given member
  function canManage(m) {
    if (m.user_id === user?.id) return false   // can't manage yourself
    if (m.role === 'owner') return false         // nobody can touch owner
    if (isOwner) return true                     // owner can manage everyone else
    if (isAdmin && m.role === 'member') return true // admin can manage members only
    return false
  }

  function canPromote(m) {
    // Only owner can promote/demote admins
    return isOwner && m.role !== 'owner' && m.user_id !== user?.id
  }

  return (
    <div className="groupmgmt-page">
      <div className="groupmgmt-header">
        <button className="icon-btn" onClick={onBack}>←</button>
        <div style={{ position: 'relative', cursor: isAdmin ? 'pointer' : 'default' }}
          onClick={isAdmin ? () => avatarInputRef.current?.click() : undefined}>
          <Avatar src={conv?.avatar_url} name={conv?.name} size={40} />
          {isAdmin && (
            <div className="group-avatar-overlay">
              {avatarUploading ? <span className="spinner" style={{ width: 14, height: 14 }} /> : '📷'}
            </div>
          )}
        </div>
        <input ref={avatarInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleAvatarUpload} />
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 600, fontSize: 15 }}>{conv?.name || 'Group'}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{members.length} members</div>
        </div>
      </div>

      <div className="groupmgmt-body">
        {isAdmin && (
          <div className="groupmgmt-section">
            <div className="groupmgmt-section-header"><span className="groupmgmt-section-title">Group Info</span></div>
            <div style={{ padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="input-group">
                <label className="input-label">Group Name</label>
                <input className="input-field" value={editName} onChange={e => setEditName(e.target.value)} maxLength={60} />
              </div>
              <div className="input-group">
                <label className="input-label">Description</label>
                <input className="input-field" value={editDesc} onChange={e => setEditDesc(e.target.value)} placeholder="Description…" maxLength={200} />
              </div>
              <button className="btn btn-primary btn-sm" onClick={saveGroupInfo} disabled={saving}>
                {saving ? <span className="spinner" /> : 'Save'}
              </button>
            </div>
          </div>
        )}

        {isAdmin && (
          <div className="groupmgmt-section">
            <div className="groupmgmt-section-header"><span className="groupmgmt-section-title">Add Members</span></div>
            <div style={{ padding: '12px 18px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <input className="input-field" placeholder="Search username…" value={addSearch}
                onChange={e => { setAddSearch(e.target.value); searchNewMembers(e.target.value) }} />
              {addResults.map(p => (
                <button key={p.id} className="member-result" onClick={() => addMember(p)} disabled={adding}>
                  <Avatar src={p.avatar_url} name={p.display_name || p.username} size={30} />
                  <span>{p.display_name || p.username} <span style={{ color: 'var(--text-muted)' }}>@{p.username}</span></span>
                  <span style={{ marginLeft: 'auto', color: 'var(--accent)' }}>+</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="groupmgmt-section">
          <div className="groupmgmt-section-header"><span className="groupmgmt-section-title">Members ({members.length})</span></div>
          {loading ? (
            <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)' }}>Loading…</div>
          ) : (
            members.map(m => {
              const isMe = m.user_id === user?.id
              const p = m.profiles
              const manage = canManage(m)
              const promote = canPromote(m)
              return (
                <div key={m.id} className="group-member-item">
                  <Avatar src={p?.avatar_url} name={p?.display_name || p?.username} size={38} online={p?.is_online} />
                  <div className="group-member-info">
                    <div className="group-member-name">{p?.display_name || p?.username}{isMe ? ' (you)' : ''}</div>
                    <div className="group-member-username">@{p?.username}</div>
                  </div>
                  <span className={`role-badge ${m.role}`}>{m.role}</span>
                  {(manage || promote) && (
                    <div className="group-member-actions">
                      {promote && (
                        <button className="icon-btn" style={{ fontSize: 11, width: 28, height: 28 }}
                          title={m.role === 'admin' ? 'Demote to member' : 'Promote to admin'}
                          onClick={() => changeRole(m.user_id, m.role === 'admin' ? 'member' : 'admin')}>
                          {m.role === 'admin' ? '⬇' : '⬆'}
                        </button>
                      )}
                      {manage && (
                        <button className="icon-btn danger" style={{ fontSize: 11, width: 28, height: 28 }}
                          title="Remove from group" onClick={() => removeMember(m.user_id)}>
                          ✕
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8 }}>
          <button className="btn btn-ghost" onClick={() => setShowLeaveModal(true)} style={{ color: 'var(--yellow)' }}>
            Leave Group
          </button>
          {isOwner && (
            <button className="btn btn-danger" onClick={() => setShowDeleteModal(true)}>Delete Group</button>
          )}
        </div>
      </div>

      <Modal open={showLeaveModal} onClose={() => setShowLeaveModal(false)} title="Leave Group" width={360}>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginBottom: 16 }}>
          {isOwner ? 'Leaving will transfer ownership to the next admin or member.' : `Leave "${conv?.name}"?`}
        </p>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setShowLeaveModal(false)}>Cancel</button>
          <button className="btn btn-danger" style={{ flex: 1 }} onClick={leaveGroup}>Leave</button>
        </div>
      </Modal>

      <Modal open={showDeleteModal} onClose={() => setShowDeleteModal(false)} title="Delete Group" width={360}>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginBottom: 16 }}>
          Permanently delete "{conv?.name}" and all messages?
        </p>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setShowDeleteModal(false)}>Cancel</button>
          <button className="btn btn-danger" style={{ flex: 1 }} onClick={deleteGroup}>Delete</button>
        </div>
      </Modal>
    </div>
  )
}
