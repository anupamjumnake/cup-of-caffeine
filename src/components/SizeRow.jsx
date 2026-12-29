import { useState } from 'react'
import { photoUrl } from '../lib/photos.js'

export default function SizeRow({ as: Tag, group, control, quantity }) {
  const [open, setOpen] = useState(false)
  const image = group.sizes.find((s) => s.image_path)?.image_path
  const added = group.sizes.reduce((sum, s) => sum + (quantity[s.id] || 0), 0)

  return (
    <Tag className="sized">
      <button type="button" className="sized-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        {image && <img className="thumb" src={photoUrl(image)} alt="" loading="lazy" />}
        <span>{group.name}</span>
        <small>{added > 0 && `${added} added `}{open ? '▲' : '▼'}</small>
      </button>
      {open && group.sizes.map((s) => (
        <div key={s.id} className="size">
          <span>{s.size}</span>
          <b>₹{Number(s.price)}</b>
          {control(s)}
        </div>
      ))}
    </Tag>
  )
}
