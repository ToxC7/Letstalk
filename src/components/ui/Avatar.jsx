import { getInitials } from '../../lib/helpers.js'
import { IconVerified, IconUntrusted } from './Icons.jsx'

export default function Avatar({ src, name, size = 40, online = false, verified = false, untrusted = false, className = '' }) {
  const style = { width: size, height: size, minWidth: size, fontSize: size * 0.38 }
  const tickSize = Math.max(12, Math.round(size * 0.30))

  return (
    <div className={`avatar-wrap ${className}`} style={{ position: 'relative', display: 'inline-flex', flexShrink: 0 }}>
      {src ? (
        <img
          src={src}
          alt={name}
          style={{ ...style, borderRadius: '50%', objectFit: 'cover', display: 'block' }}
        />
      ) : (
        <div
          className="avatar-fallback"
          style={{ ...style, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, userSelect: 'none' }}
        >
          {getInitials(name)}
        </div>
      )}

      {/* Online dot — bottom-right */}
      {online && !verified && !untrusted && (
        <span style={{
          position: 'absolute', bottom: 1, right: 1,
          width: size * 0.28, height: size * 0.28,
          borderRadius: '50%', background: '#22c55e',
          border: '2px solid var(--bg-primary)', display: 'block',
        }} />
      )}

      {/* Verified badge — bottom-right (overrides online dot) */}
      {verified && (
        <span style={{
          position: 'absolute', bottom: -1, right: -1,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'var(--bg-primary)', borderRadius: '50%',
          padding: 1,
          lineHeight: 0,
        }}>
          <IconVerified size={tickSize} />
        </span>
      )}

      {/* Untrusted badge — bottom-right */}
      {untrusted && !verified && (
        <span style={{
          position: 'absolute', bottom: -1, right: -1,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'var(--bg-primary)', borderRadius: '50%',
          padding: 1,
          lineHeight: 0,
        }}>
          <IconUntrusted size={tickSize} />
        </span>
      )}
    </div>
  )
}
