import { useCallLogs } from '../hooks/useCalls.js'
import { useAuth } from '../hooks/useAuth.jsx'
import Avatar from '../components/ui/Avatar.jsx'
import { formatTime, formatCallDuration } from '../lib/helpers.js'
import { IconPhone, IconVideo, IconArrowLeft } from '../components/ui/Icons.jsx'

export default function CallLogsPage({ onBack }) {
  const { user } = useAuth()
  const { calls, loading } = useCallLogs()

  function getDir(c) {
    if (c.status === 'missed') return 'missed'
    return c.caller_id === user?.id ? 'outgoing' : 'incoming'
  }

  function getOther(c) {
    if (c.caller_id === user?.id) {
      const part = c.call_participants?.find(p => p.user_id !== user.id)
      return part?.profiles || null
    }
    return c.caller || null
  }

  function getLabel(c) {
    const dir = getDir(c)
    const type = c.call_type === 'video' ? 'Video' : 'Voice'
    if (dir === 'missed') return `Missed ${type} Call`
    if (dir === 'outgoing') return `Outgoing ${type} Call`
    return `Incoming ${type} Call`
  }

  return (
    <div className="calllogs-page">
      <div className="calllogs-header">
        <button className="icon-btn" onClick={onBack} title="Back">
          <IconArrowLeft size={16} />
        </button>
        <h2>Call Logs</h2>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', paddingTop: 40 }}><span className="spinner" /></div>
      ) : calls.length === 0 ? (
        <div style={{ textAlign: 'center', color: 'var(--text-muted)', paddingTop: 60, fontSize: 14 }}>
          <div style={{ marginBottom: 12 }}>
            <IconPhone size={36} />
          </div>
          No call history yet
        </div>
      ) : (
        <div className="call-log-list">
          {calls.map(c => {
            const other = getOther(c)
            const dir = getDir(c)
            return (
              <div key={c.id} className="call-log-item">
                <div className={`call-log-icon ${dir}`}>
                  {c.call_type === 'video' ? <IconVideo size={16} /> : <IconPhone size={16} />}
                </div>
                <Avatar src={other?.avatar_url} name={other?.display_name || other?.username || '?'} size={40}
                  verified={other?.is_verified} />
                <div className="call-log-info">
                  <div className="call-log-name">{other?.display_name || other?.username || 'Unknown'}</div>
                  <div className="call-log-sub">{getLabel(c)}</div>
                </div>
                <div className="call-log-meta">
                  <div className="call-log-time">{formatTime(c.started_at)}</div>
                  {c.duration_seconds > 0 && (
                    <div className="call-log-dur">{formatCallDuration(c.duration_seconds)}</div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
