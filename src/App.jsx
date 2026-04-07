import { useState, useEffect } from 'react'
import { useAuth } from './hooks/useAuth.jsx'
import { usePresence } from './hooks/usePresence.js'
import AuthPage from './pages/AuthPage.jsx'
import ChatListPage from './pages/ChatListPage.jsx'
import ChatWindow from './pages/ChatWindow.jsx'
import ProfilePage from './pages/ProfilePage.jsx'
import CallLogsPage from './pages/CallLogsPage.jsx'
import GroupManagementPage from './pages/GroupManagementPage.jsx'
import CallModal from './components/CallModal.jsx'
import { useCallSignaling } from './hooks/useCalls.js'
import { supabase } from './lib/supabase.js'
import { IconMenu } from './components/ui/Icons.jsx'

export default function App() {
  const { user } = useAuth()
  const [selected, setSelected] = useState(null)
  const [incomingCall, setIncomingCall] = useState(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)

  usePresence()

  useEffect(() => {
    const isMobile = window.innerWidth <= 768
    if (isMobile && !selected) setSidebarOpen(true)
  }, [selected])

  useCallSignaling(async (signal) => {
    if (signal.signal_type === 'offer' && !incomingCall) {
      const { data: callerProfile } = await supabase.from('profiles').select('*').eq('id', signal.from_user_id).maybeSingle()
      if (!callerProfile) return

      // Check if it's a group call by looking at call_participants count
      const { data: participants } = await supabase.from('call_participants')
        .select('user_id, profiles(id, username, display_name, avatar_url)')
        .eq('call_id', signal.call_id)
        .neq('user_id', user.id)

      const remoteUsers = (participants || []).map(p => p.profiles).filter(Boolean)
      const isGroup = remoteUsers.length > 1

      setIncomingCall({
        callId: signal.call_id,
        remoteUser: callerProfile,
        remoteUsers: isGroup ? remoteUsers : undefined,
        callType: signal.payload?.callType || 'voice',
        isIncoming: true,
        conversationId: signal.payload?.conversationId,
        isGroup,
        groupName: signal.payload?.groupName,
      })
    }
  })

  if (user === undefined) {
    return (
      <div className="app-loading">
        <div className="app-loading-icon">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none">
            <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" fill="url(#lg)"/>
            <defs><linearGradient id="lg" x1="2" y1="3" x2="22" y2="21"><stop stopColor="#7c6aff"/><stop offset="1" stopColor="#6c5ce7"/></linearGradient></defs>
          </svg>
        </div>
        <div className="spinner" />
        <p>Loading Letstalk…</p>
      </div>
    )
  }

  if (!user) return <AuthPage />

  const isGroupSettings = typeof selected === 'string' && selected.startsWith('group:')
  const groupSettingsId = isGroupSettings ? selected.replace('group:', '') : null

  function handleSelectConversation(id) { setSelected(id); setSidebarOpen(false) }

  return (
    <div className="app-layout">
      <div className={`sidebar ${sidebarOpen ? 'mobile-open' : ''}`}>
        <ChatListPage onSelectConversation={handleSelectConversation} selectedId={isGroupSettings ? groupSettingsId : selected} />
      </div>
      {sidebarOpen && <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />}

      <div className="chat-window">
        {selected === 'profile' ? (
          <ProfilePage onBack={() => setSelected(null)} />
        ) : selected === 'calllogs' ? (
          <CallLogsPage onBack={() => setSelected(null)} />
        ) : isGroupSettings ? (
          <GroupManagementPage conversationId={groupSettingsId} onBack={() => setSelected(groupSettingsId)} />
        ) : selected ? (
          <ChatWindow key={selected} conversationId={selected}
            onOpenGroupSettings={(id) => setSelected('group:' + id)}
            onStartCall={(callInfo) => setIncomingCall(callInfo)}
            onOpenSidebar={() => setSidebarOpen(true)} />
        ) : (
          <div className="chat-empty-state">
            <button className="icon-btn hamburger-btn-empty" onClick={() => setSidebarOpen(true)}><IconMenu size={18} /></button>
            <svg width="56" height="56" viewBox="0 0 24 24" fill="none" style={{ opacity: 0.3 }}>
              <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" fill="currentColor"/>
            </svg>
            <h3>Welcome to Letstalk</h3>
            <p>Pick a conversation or search for someone to chat with</p>
          </div>
        )}
      </div>

      {incomingCall && <CallModal callInfo={incomingCall} onEnd={() => setIncomingCall(null)} />}
    </div>
  )
}
