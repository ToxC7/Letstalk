import { useState } from 'react'
import { useAuth } from '../hooks/useAuth.jsx'

export default function AuthPage() {
  const { signIn, signUp, resetPassword } = useAuth()
  const [mode, setMode] = useState('login') // login | register | reset
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    setError(''); setSuccess(''); setLoading(true)
    try {
      if (mode === 'login') {
        await signIn(email, password)
      } else if (mode === 'register') {
        if (username.length < 3) throw new Error('Username must be at least 3 characters')
        if (!/^[a-zA-Z0-9_]+$/.test(username)) throw new Error('Username: letters, numbers, underscores only')
        await signUp(email, password, username.toLowerCase(), displayName)
        setSuccess('Check your email to confirm your account!')
      } else if (mode === 'reset') {
        await resetPassword(email)
        setSuccess('Password reset email sent!')
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo">
          <div className="auth-logo-icon">💬</div>
          <h1 className="auth-logo-text">Letstalk</h1>
          <p className="auth-tagline">Real conversations, real time</p>
        </div>

        <div className="auth-tabs">
          {['login', 'register'].map(t => (
            <button key={t} className={`auth-tab ${mode === t ? 'active' : ''}`} onClick={() => { setMode(t); setError(''); setSuccess('') }}>
              {t === 'login' ? 'Sign In' : 'Sign Up'}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {mode === 'register' && (
            <>
              <div className="input-group">
                <label className="input-label">Username</label>
                <input className="input-field" type="text" placeholder="e.g. john_doe" value={username}
                  onChange={e => setUsername(e.target.value)} required autoComplete="username" />
              </div>
              <div className="input-group">
                <label className="input-label">Display Name</label>
                <input className="input-field" type="text" placeholder="Your name" value={displayName}
                  onChange={e => setDisplayName(e.target.value)} />
              </div>
            </>
          )}

          <div className="input-group">
            <label className="input-label">Email</label>
            <input className="input-field" type="email" placeholder="you@example.com" value={email}
              onChange={e => setEmail(e.target.value)} required autoComplete="email" />
          </div>

          {mode !== 'reset' && (
            <div className="input-group">
              <label className="input-label">Password</label>
              <input className="input-field" type="password" placeholder="••••••••" value={password}
                onChange={e => setPassword(e.target.value)} required minLength={6} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
            </div>
          )}

          {error && <div className="alert alert-error">{error}</div>}
          {success && <div className="alert alert-success">{success}</div>}

          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading}>
            {loading ? <span className="spinner" /> : mode === 'login' ? 'Sign In' : mode === 'register' ? 'Create Account' : 'Send Reset Email'}
          </button>

          {mode === 'login' && (
            <button type="button" className="auth-link" onClick={() => { setMode('reset'); setError(''); setSuccess('') }}>
              Forgot password?
            </button>
          )}
          {mode === 'reset' && (
            <button type="button" className="auth-link" onClick={() => { setMode('login'); setError(''); setSuccess('') }}>
              Back to Sign In
            </button>
          )}
        </form>
      </div>
    </div>
  )
}
