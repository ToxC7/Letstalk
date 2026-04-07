import { useRef, useState } from 'react'
import { FILE_ACCEPT, MAX_FILE_SIZE } from '../lib/constants.js'
import { IconAttach } from './ui/Icons.jsx'

export default function FileUploadButton({ onFile, disabled }) {
  const ref = useRef()
  const [error, setError] = useState('')

  function handleChange(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    if (file.size > MAX_FILE_SIZE) {
      setError('File too large (max 100MB)')
      setTimeout(() => setError(''), 3000)
      return
    }
    setError('')
    onFile(file)
  }

  return (
    <>
      <input
        type="file"
        ref={ref}
        style={{ display: 'none' }}
        accept={`${FILE_ACCEPT.image},${FILE_ACCEPT.video},${FILE_ACCEPT.audio},${FILE_ACCEPT.document}`}
        onChange={handleChange}
      />
      {error && <span className="upload-error">{error}</span>}
      <button
        type="button"
        className="icon-btn"
        onClick={() => ref.current?.click()}
        disabled={disabled}
        title="Attach file"
      >
        <IconAttach size={17} />
      </button>
    </>
  )
}
