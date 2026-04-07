import { useEffect } from 'react'

/**
 * ImageLightbox — full-screen image overlay.
 * Click outside or press ESC to close.
 */
export default function ImageLightbox({ src, alt = '', onClose }) {
  useEffect(() => {
    function onKey(e) { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    // Prevent body scroll while lightbox is open
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])

  return (
    <div className="lightbox-overlay" onClick={onClose}>
      <button className="lightbox-close" onClick={onClose} title="Close (ESC)">✕</button>
      <img
        src={src}
        alt={alt}
        className="lightbox-img"
        onClick={e => e.stopPropagation()} // clicking the image itself doesn't close
        draggable={false}
      />
    </div>
  )
}
