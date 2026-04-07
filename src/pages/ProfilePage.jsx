import { useState, useRef } from 'react'
import { useAuth } from '../hooks/useAuth.jsx'
import Avatar from '../components/ui/Avatar.jsx'
import Modal from '../components/ui/Modal.jsx'
import { uploadFile, getPublicUrl, formatTime } from '../lib/helpers.js'
import { MAX_AVATAR_SIZE } from '../lib/constants.js'
import { supabase } from '../lib/supabase.js'

export default function ProfilePage({ onBack }) {
  const { user, profile, updateProfile } = useAuth()
  const [displayName, setDisplayName] = useState(profile?.display_name || '')
  const [bio, setBio] = useState(profile?.bio || '')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [avatarUploading, setAvatarUploading] = useState(false)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState('')
  const [deleting, setDeleting] = useState(false)
  const avatarInputRef = useRef()

  async function handleSave() {
    setSaving(true); setError(''); setSaved(false)
    try {
      await updateProfile({ display_name: displayName.trim(), bio: bio.trim() })
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    } catch (e) { setError(e.message) }
    finally { setSaving(false) }
  }

  async function handleAvatarChange(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    if (file.size > MAX_AVATAR_SIZE) { setError('Image too large (max 5MB)'); return }
    setAvatarUploading(true)
    try {
      const path = `${user.id}/avatar.${file.name.split('.').pop()}`
      await uploadFile('avatars', path, file)
      const url = getPublicUrl('avatars', path) + '?v=' + Date.now()
      await updateProfile({ avatar_url: url })
    } catch (e) { setError(e.message) }
    finally { setAvatarUploading(false) }
  }

  async function handleDeleteAccount() {
    if (deleteConfirm !== profile?.username) return
    setDeleting(true)
    try {
      await supabase.rpc('delete_my_account')
      await supabase.auth.signOut()
    } catch (e) { setError(e.message); setDeleting(false) }
  }

  return (
    <div className="profile-page">
      <div className="profile-card">
        <div className="profile-banner" />

        <div className="profile-avatar-section">
          <input type="file" ref={avatarInputRef} style={{ display: 'none' }} accept="image/jpeg,image/png,image/webp,image/gif" onChange={handleAvatarChange} />
          <button className="profile-avatar-btn" onClick={() => avatarInputRef.current?.click()} disabled={avatarUploading}>
            <Avatar src={profile?.avatar_url} name={profile?.display_name || profile?.username} size={80} />
            <div className="profile-avatar-overlay">{avatarUploading ? '⏳' : '📷'}</div>
          </button>
          <div className="profile-meta">
            <div className="profile-username">{profile?.display_name || profile?.username}</div>
            <div className="profile-handle">@{profile?.username}</div>
          </div>
        </div>

        <div className="profile-form">
          <div className="profile-section-title">Edit Profile</div>

          <div className="input-group">
            <label className="input-label">Display Name</label>
            <input className="input-field" value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="Your name" maxLength={50} />
          </div>

          <div className="input-group">
            <label className="input-label">Username</label>
            <input className="input-field" value={profile?.username || ''} disabled style={{ opacity: 0.5, cursor: 'not-allowed' }} />
          </div>

          <div className="input-group">
            <label className="input-label">Bio / Status</label>
            <textarea className="input-field" value={bio} onChange={e => setBio(e.target.value)}
              placeholder="Tell people about yourself…" rows={3} maxLength={160} style={{ resize: 'none' }} />
            <span style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'right' }}>{bio.length}/160</span>
          </div>

          {error && <div className="alert alert-error">{error}</div>}
          {saved && <div className="alert alert-success">✓ Profile saved</div>}

          <button className="btn btn-primary" onClick={handleSave} disabled={saving} style={{ width: '100%' }}>
            {saving ? <span className="spinner" /> : 'Save Changes'}
          </button>
        </div>

        <div className="profile-stats">
          <div className="profile-stat">
            <div className="profile-stat-num">{profile?.username ? '✓' : '–'}</div>
            <div className="profile-stat-lbl">Verified</div>
          </div>
          <div className="profile-stat">
            <div className="profile-stat-num" style={{ color: 'var(--green)', fontSize: 14 }}>🟢</div>
            <div className="profile-stat-lbl">Online</div>
          </div>
          <div className="profile-stat">
            <div className="profile-stat-num" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {profile?.created_at ? new Date(profile.created_at).toLocaleDateString([], { month: 'short', year: 'numeric' }) : '–'}
            </div>
            <div className="profile-stat-lbl">Joined</div>
          </div>
        </div>

        <div className="danger-zone">
          <h4>⚠ Danger Zone</h4>
          <p>Permanently delete your account and all data. This cannot be undone.</p>
          <button className="btn btn-danger btn-sm" onClick={() => setShowDeleteModal(true)}>Delete Account</button>
        </div>
      </div>

      <Modal open={showDeleteModal} onClose={() => setShowDeleteModal(false)} title="Delete Account" width={380}>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginBottom: 12 }}>
          This will permanently delete your account, all messages, and data. Type your username <strong style={{ color: 'var(--text-primary)' }}>{profile?.username}</strong> to confirm.
        </p>
        <input className="input-field" placeholder={`Type "${profile?.username}"`}
          value={deleteConfirm} onChange={e => setDeleteConfirm(e.target.value)} style={{ marginBottom: 14 }} />
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn-ghost" style={{ flex: 1 }} onClick={() => { setShowDeleteModal(false); setDeleteConfirm('') }}>Cancel</button>
          <button className="btn btn-danger" style={{ flex: 1 }}
            disabled={deleteConfirm !== profile?.username || deleting} onClick={handleDeleteAccount}>
            {deleting ? <span className="spinner" /> : 'Delete Forever'}
          </button>
        </div>
      </Modal>
    </div>
  )
}
