export default function Button({ children, variant = 'primary', size = 'md', loading = false, icon, className = '', ...props }) {
  const cls = `btn btn-${variant} btn-${size} ${loading ? 'btn-loading' : ''} ${className}`
  return (
    <button className={cls} disabled={loading || props.disabled} {...props}>
      {loading ? <span className="spinner" /> : icon && <span className="btn-icon">{icon}</span>}
      {children}
    </button>
  )
}
