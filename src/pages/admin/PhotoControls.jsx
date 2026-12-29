import { useState } from 'react'
import { photoUrl } from '../../lib/photos.js'

export default function PhotoControls({ path, label, onUpload, onDelete }) {
  const [busy, setBusy] = useState(false)

  async function choose(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    await onUpload(file)
    setBusy(false)
  }

  return (
    <div className="actions">
      {path && <img className="thumb" src={photoUrl(path)} alt="" />}
      <label className="file">
        {busy ? 'Uploading…' : path ? 'Change photo' : 'Upload photo'}
        <input type="file" accept="image/*" aria-label={`Photo for ${label}`} disabled={busy} onChange={choose} />
      </label>
      {path && (
        <button type="button" onClick={() => window.confirm(`Delete the photo for ${label}?`) && onDelete()}>
          Delete photo
        </button>
      )}
    </div>
  )
}
