import { useState, useRef, useCallback } from 'react'
import { useHighlights, useBuddies } from '../hooks/useHighlights.js'
import { useAuth } from '../hooks/useAuth.jsx'
import Avatar from './ui/Avatar.jsx'
import Modal from './ui/Modal.jsx'

// ─── Visibility icons ───────────────────────────────────────────────────────
function IconGlobe({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/>
      <path d="M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z"/>
    </svg>
  )
}
function IconBuddies({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
    </svg>
  )
}

export default function HighlightsBar() {
  const { user } = useAuth()
  const { highlights, createHighlight, deleteHighlight, markViewed, toggleLike, addReply, fetchReplies } = useHighlights()
  const { isBuddy } = useBuddies()

  // ── viewer state ────────────────────────────────────────────────────────────
  const [viewing, setViewing]         = useState(null) // { profile, items, idx }
  const [panel, setPanel]             = useState(null) // 'viewers' | 'replies'
  const [replies, setReplies]         = useState([])
  const [loadingReplies, setLoadingReplies] = useState(false)
  const [replyText, setReplyText]     = useState('')
  const [sendingReply, setSendingReply] = useState(false)

  // ── create state ────────────────────────────────────────────────────────────
  const [creating, setCreating]       = useState(false)
  const [createTab, setCreateTab]     = useState('text') // 'text' | 'media'
  const [newText, setNewText]         = useState('')
  const [newBg, setNewBg]             = useState('#1a1a2e')
  const [visibility, setVisibility]   = useState('public') // 'public' | 'buddies'
  const [mediaFile, setMediaFile]     = useState(null)
  const [mediaPreview, setMediaPreview] = useState(null)
  const [uploading, setUploading]     = useState(false)
  const [uploadError, setUploadError] = useState('')
  const fileInputRef = useRef()
  const replyInputRef = useRef()

  const colors = ['#1a1a2e', '#0f3460', '#16213e', '#533483', '#2d6a4f', '#9b2226']

  // ── derived ─────────────────────────────────────────────────────────────────
  const currentItem   = viewing?.items[viewing.idx]
  const isMyHighlight = currentItem?.user_id === user?.id
  const iLiked        = currentItem?.likes?.includes(user?.id)

  // ── navigation ──────────────────────────────────────────────────────────────
  function openHighlight(group) {
    setPanel(null); setReplies([])
    setViewing({ ...group, idx: 0 })
    markViewed(group.items[0].id)
  }

  function goTo(idx) {
    if (!viewing) return
    setPanel(null)
    setViewing(v => ({ ...v, idx }))
    markViewed(viewing.items[idx].id)
  }

  function handleAreaClick(e) {
    if (panel) return // don't navigate when a panel is open
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - rect.left
    if (x < rect.width / 3 && viewing.idx > 0) goTo(viewing.idx - 1)
    else if (viewing.idx < viewing.items.length - 1) goTo(viewing.idx + 1)
    else setViewing(null)
  }

  function closeViewer(e) {
    e?.stopPropagation()
    setViewing(null); setPanel(null); setReplies([])
  }

  // ── like ────────────────────────────────────────────────────────────────────
  async function handleLike(e) {
    e.stopPropagation()
    if (!currentItem) return
    await toggleLike(currentItem.id, iLiked)
    setViewing(v => {
      if (!v) return v
      return {
        ...v,
        items: v.items.map((item, i) => {
          if (i !== v.idx) return item
          const likes = iLiked
            ? item.likes.filter(id => id !== user.id)
            : [...item.likes, user.id]
          return { ...item, likes }
        }),
      }
    })
  }

  // ── viewers panel ────────────────────────────────────────────────────────────
  function openViewers(e) {
    e.stopPropagation()
    setPanel(p => p === 'viewers' ? null : 'viewers')
  }

  // ── replies panel ────────────────────────────────────────────────────────────
  async function openReplies(e) {
    e.stopPropagation()
    if (panel === 'replies') { setPanel(null); return }
    setPanel('replies')
    if (!currentItem) return
    setLoadingReplies(true)
    const data = await fetchReplies(currentItem.id)
    setReplies(data); setLoadingReplies(false)
    setTimeout(() => replyInputRef.current?.focus(), 150)
  }

  async function submitReply() {
    if (!replyText.trim() || !currentItem) return
    setSendingReply(true)
    try {
      await addReply(currentItem.id, replyText)
      setReplyText('')
      const data = await fetchReplies(currentItem.id)
      setReplies(data)
    } finally { setSendingReply(false) }
  }

  // ── create ──────────────────────────────────────────────────────────────────
  function handleFileSelect(e) {
    const file = e.target.files?.[0]; if (!file) return
    if (file.size > 50 * 1024 * 1024) { setUploadError('Max 50 MB'); return }
    setUploadError(''); setMediaFile(file)
    setMediaPreview({ url: URL.createObjectURL(file), type: file.type.startsWith('video/') ? 'video' : 'image' })
  }
  function clearMedia() {
    setMediaFile(null)
    if (mediaPreview?.url) URL.revokeObjectURL(mediaPreview.url)
    setMediaPreview(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }
  function closeCreate() {
    setCreating(false); setCreateTab('text'); setNewText('')
    setNewBg('#1a1a2e'); setVisibility('public'); clearMedia(); setUploadError('')
  }
  async function submitCreate() {
    if (createTab === 'text' && !newText.trim()) return
    if (createTab === 'media' && !mediaFile) return
    setUploading(true); setUploadError('')
    try {
      await createHighlight({
        content: createTab === 'text' ? newText.trim() : null,
        file: createTab === 'media' ? mediaFile : null,
        backgroundColor: newBg,
        visibility,
      })
      closeCreate()
    } catch (err) { setUploadError(err.message || 'Upload failed.') }
    finally { setUploading(false) }
  }

  return (
    <>
      {/* ── Bar ────────────────────────────────────────────────────────────── */}
      <div className="highlights-bar">
        <button className="highlight-add" onClick={() => setCreating(true)}>
          <div className="highlight-avatar-wrap">
            <Avatar src={null} name="+" size={52} />
            <span className="highlight-plus">+</span>
          </div>
          <span className="highlight-label">Your Story</span>
        </button>

        {highlights.map(group => {
          const isBuddyOnly = group.items.some(i => i.visibility === 'buddies')
          return (
            <button key={group.profile.id} className="highlight-item" onClick={() => openHighlight(group)}>
              <div className={`highlight-avatar-wrap ${group.profile.id !== user?.id ? 'highlight-ring' : ''}`}>
                <Avatar
                  src={group.profile.avatar_url}
                  name={group.profile.display_name || group.profile.username}
                  size={52}
                />
                {isBuddyOnly && group.profile.id === user?.id && (
                  <span className="highlight-buddy-badge" title="Buddy only">
                    <IconBuddies size={9} />
                  </span>
                )}
              </div>
              <span className="highlight-label">
                {group.profile.display_name || group.profile.username}
              </span>
            </button>
          )
        })}
      </div>

      {/* ── Full-screen Viewer ─────────────────────────────────────────────── */}
      {viewing && currentItem && (
        <div className="hl-viewer">

          {/* Progress bars */}
          <div className="hl-progress-row">
            {viewing.items.map((_, i) => (
              <div key={i} className="hl-progress-track">
                <div className={`hl-progress-fill ${i < viewing.idx ? 'done' : i === viewing.idx ? 'active' : ''}`} />
              </div>
            ))}
          </div>

          {/* Header */}
          <div className="hl-header">
            <Avatar
              src={viewing.profile.avatar_url}
              name={viewing.profile.display_name || viewing.profile.username}
              size={34}
            />
            <div className="hl-header-info">
              <span className="hl-header-name">
                {viewing.profile.display_name || viewing.profile.username}
              </span>
              <span className="hl-header-time">
                {currentItem.visibility === 'buddies' && (
                  <span style={{ marginRight: 4, opacity: .8 }}><IconBuddies size={10} /></span>
                )}
                {new Date(currentItem.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
            {/* Prev / Next */}
            <button
              className="hl-nav-btn"
              onClick={e => { e.stopPropagation(); if (viewing.idx > 0) goTo(viewing.idx - 1) }}
              disabled={viewing.idx === 0}
            >‹</button>
            <button
              className="hl-nav-btn"
              onClick={e => { e.stopPropagation(); if (viewing.idx < viewing.items.length - 1) goTo(viewing.idx + 1); else setViewing(null) }}
            >›</button>
            <button className="hl-close" onClick={closeViewer}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </button>
          </div>

          {/* Content area — tap left/right to navigate */}
          <div
            className="hl-content-area"
            style={{
              background: (currentItem.media_type === 'image' || currentItem.media_type === 'video')
                ? '#000'
                : (currentItem.background_color || '#1a1a2e'),
            }}
            onClick={handleAreaClick}
          >
            {currentItem.media_type === 'video' && currentItem.media_url ? (
              <video
                key={currentItem.id}
                src={currentItem.media_url}
                className="hl-video"
                autoPlay playsInline controls={false}
                onClick={e => e.stopPropagation()}
                onEnded={() => {
                  if (viewing.idx < viewing.items.length - 1) goTo(viewing.idx + 1)
                  else setViewing(null)
                }}
              />
            ) : currentItem.media_url ? (
              <img src={currentItem.media_url} alt="" className="hl-image" />
            ) : (
              <p className="hl-text">{currentItem.content}</p>
            )}
          </div>

          {/* Footer actions */}
          <div className="hl-footer" onClick={e => e.stopPropagation()}>
            {isMyHighlight && (
              <button
                className={`hl-action-btn ${panel === 'viewers' ? 'active' : ''}`}
                onClick={openViewers}
                title="Views"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                  <circle cx="12" cy="12" r="3"/>
                </svg>
                <span>{currentItem.viewers?.length ?? 0}</span>
              </button>
            )}

            <button
              className={`hl-action-btn ${iLiked ? 'liked' : ''}`}
              onClick={handleLike}
              title="Like"
            >
              <svg width="16" height="16" viewBox="0 0 24 24"
                fill={iLiked ? '#f43f5e' : 'none'}
                stroke={iLiked ? '#f43f5e' : 'currentColor'}
                strokeWidth="2">
                <path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/>
              </svg>
              <span>{currentItem.likes?.length ?? 0}</span>
            </button>

            <button
              className={`hl-action-btn ${panel === 'replies' ? 'active' : ''}`}
              onClick={openReplies}
              title="Replies"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>
              </svg>
              <span>Reply</span>
            </button>

            {isMyHighlight && (
              <button
                className="hl-action-btn danger"
                onClick={async e => { e.stopPropagation(); await deleteHighlight(currentItem.id); if (viewing.items.length <= 1) setViewing(null); else goTo(Math.max(0, viewing.idx - 1)) }}
                title="Delete"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <polyline points="3 6 5 6 21 6"/>
                  <path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/>
                  <path d="M10 11v6M14 11v6"/>
                </svg>
              </button>
            )}
          </div>

          {/* ── Viewers / Likes panel (inline, inside viewer) ─────────────── */}
          {panel === 'viewers' && (
            <div className="hl-panel" onClick={e => e.stopPropagation()}>
              <div className="hl-panel-header">
                <span className="hl-panel-title">Views & Likes</span>
                <button className="hl-panel-close" onClick={e => { e.stopPropagation(); setPanel(null) }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                  </svg>
                </button>
              </div>
              <div className="hl-panel-body">
                <div className="hl-panel-section-label">
                  VIEWED BY ({currentItem.viewers?.length ?? 0})
                </div>
                {!currentItem.viewers?.length ? (
                  <p className="hl-panel-empty">No views yet</p>
                ) : (
                  <div className="hl-panel-list">
                    {currentItem.viewers.map((v, i) => (
                      <div key={i} className="hl-panel-user">
                        <Avatar
                          src={v.profile?.avatar_url}
                          name={v.profile?.display_name || v.profile?.username || '?'}
                          size={30}
                        />
                        <span>{v.profile?.display_name || v.profile?.username || 'Unknown'}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="hl-panel-section-label" style={{ marginTop: 14 }}>
                  LIKED BY ({currentItem.likes?.length ?? 0})
                </div>
                {!currentItem.likerProfiles?.length ? (
                  <p className="hl-panel-empty">
                    {currentItem.likes?.length
                      ? `${currentItem.likes.length} ${currentItem.likes.length === 1 ? 'like' : 'likes'}`
                      : 'No likes yet'}
                  </p>
                ) : (
                  <div className="hl-panel-list">
                    {currentItem.likerProfiles.map((p, i) => (
                      <div key={i} className="hl-panel-user">
                        <Avatar src={p?.avatar_url} name={p?.display_name || p?.username} size={30} />
                        <span>{p?.display_name || p?.username}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── Replies panel (inline, inside viewer) ────────────────────── */}
          {panel === 'replies' && (
            <div className="hl-panel" onClick={e => e.stopPropagation()}>
              <div className="hl-panel-header">
                <span className="hl-panel-title">Replies</span>
                <button className="hl-panel-close" onClick={e => { e.stopPropagation(); setPanel(null) }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                  </svg>
                </button>
              </div>
              <div className="hl-panel-body">
                {loadingReplies ? (
                  <div style={{ textAlign: 'center', padding: 16 }}><span className="spinner" /></div>
                ) : !replies.length ? (
                  <p className="hl-panel-empty">No replies yet. Be the first!</p>
                ) : (
                  <div className="hl-panel-list">
                    {replies.map(r => (
                      <div key={r.id} className="hl-reply-item">
                        <Avatar
                          src={r.profiles?.avatar_url}
                          name={r.profiles?.display_name || r.profiles?.username}
                          size={28}
                        />
                        <div>
                          <div className="hl-reply-author">
                            {r.profiles?.display_name || r.profiles?.username}
                          </div>
                          <div className="hl-reply-text">{r.content}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="hl-panel-input-row">
                <input
                  ref={replyInputRef}
                  className="hl-reply-input"
                  placeholder="Write a reply…"
                  value={replyText}
                  onChange={e => setReplyText(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') submitReply() }}
                />
                <button
                  className="hl-reply-send"
                  onClick={submitReply}
                  disabled={!replyText.trim() || sendingReply}
                >
                  {sendingReply
                    ? <span className="spinner" style={{ width: 14, height: 14 }} />
                    : <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
                  }
                </button>
              </div>
            </div>
          )}

        </div>
      )}

      {/* ── Create Modal ────────────────────────────────────────────────────── */}
      <Modal open={creating} onClose={closeCreate} title="New Highlight">
        <div className="highlight-create">

          {/* Tab: text / media */}
          <div className="highlight-tabs">
            <button className={`highlight-tab ${createTab === 'text' ? 'active' : ''}`}
              onClick={() => { setCreateTab('text'); clearMedia() }}>Text</button>
            <button className={`highlight-tab ${createTab === 'media' ? 'active' : ''}`}
              onClick={() => setCreateTab('media')}>Photo / Video</button>
          </div>

          {createTab === 'text' && (
            <>
              <textarea
                className="input-field"
                placeholder="What's on your mind?"
                value={newText}
                onChange={e => setNewText(e.target.value)}
                rows={4}
                style={{ resize: 'none', width: '100%' }}
              />
              <div>
                <div className="input-label" style={{ marginBottom: 8 }}>Background</div>
                <div className="highlight-colors">
                  {colors.map(c => (
                    <button key={c} className={`color-dot ${newBg === c ? 'selected' : ''}`}
                      style={{ background: c }} onClick={() => setNewBg(c)} />
                  ))}
                </div>
              </div>
            </>
          )}

          {createTab === 'media' && (
            <div className="highlight-media-picker">
              {mediaPreview ? (
                <div className="highlight-preview-wrap">
                  {mediaPreview.type === 'video'
                    ? <video src={mediaPreview.url} className="highlight-preview-media" controls />
                    : <img src={mediaPreview.url} alt="preview" className="highlight-preview-media" />
                  }
                  <button className="highlight-preview-remove" onClick={clearMedia}>Remove</button>
                </div>
              ) : (
                <button className="highlight-upload-btn" onClick={() => fileInputRef.current?.click()}>
                  <span className="highlight-upload-icon">
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                      <rect x="3" y="3" width="18" height="18" rx="2"/>
                      <circle cx="8.5" cy="8.5" r="1.5"/>
                      <polyline points="21 15 16 10 5 21"/>
                    </svg>
                  </span>
                  <span style={{ fontWeight: 600 }}>Choose photo or video</span>
                  <span className="highlight-upload-hint">JPG · PNG · MP4 · max 50 MB</span>
                </button>
              )}
              <input ref={fileInputRef} type="file" accept="image/*,video/*" style={{ display: 'none' }} onChange={handleFileSelect} />
            </div>
          )}

          {/* Visibility */}
          <div>
            <div className="input-label" style={{ marginBottom: 8 }}>Who can see this?</div>
            <div className="hl-visibility-row">
              <button
                className={`hl-visibility-btn ${visibility === 'public' ? 'active' : ''}`}
                onClick={() => setVisibility('public')}
              >
                <IconGlobe size={14} /> Everyone
              </button>
              <button
                className={`hl-visibility-btn ${visibility === 'buddies' ? 'active' : ''}`}
                onClick={() => setVisibility('buddies')}
              >
                <IconBuddies size={14} /> Buddies only
              </button>
            </div>
          </div>

          {uploadError && <div className="alert alert-error">{uploadError}</div>}

          <button
            className="btn btn-primary"
            style={{ width: '100%' }}
            onClick={submitCreate}
            disabled={uploading || (createTab === 'text' ? !newText.trim() : !mediaFile)}
          >
            {uploading
              ? <><span className="spinner" style={{ marginRight: 8 }} /> Uploading…</>
              : 'Post Highlight'
            }
          </button>
        </div>
      </Modal>
    </>
  )
}
