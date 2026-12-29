import { useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { unlockSound } from '../../lib/sound.js'

const detailsKey = 'coc-customer'

function savedDetails() {
  try {
    const saved = JSON.parse(localStorage.getItem(detailsKey))
    // Remembered for the same day only
    return saved?.day === new Date().toDateString() ? saved : null
  } catch {
    return null
  }
}

export default function Checkout({ table, code, items, onPlaced, enabled }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [details, setDetails] = useState(savedDetails)
  const [editing, setEditing] = useState(false)

  if (!table || !code) return <p>To order, scan the QR code on your table.</p>

  if (!enabled) return <p>Please order at the counter.</p>

  async function submit(e) {
    e.preventDefault()
    unlockSound() // the tap on Order allows later status beeps
    const form = new FormData(e.target)
    setBusy(true)
    setError('')
    const { data, error } = await supabase.rpc('place_order', {
      p_table: Number(table),
      p_code: code,
      p_items: items,
      p_name: form.get('name'),
      p_phone: form.get('phone'),
    })
    if (error) {
      setBusy(false)
      return setError(error.message)
    }
    // Remembered on this phone so the next order needs no typing
    const next = { name: form.get('name'), phone: form.get('phone'), day: new Date().toDateString() }
    try {
      localStorage.setItem(detailsKey, JSON.stringify(next))
    } catch {
      // the customer will just type them again
    }
    setDetails(next)
    setEditing(false)
    setBusy(false)
    onPlaced(data)
  }

  return (
    <form className="checkout" onSubmit={submit}>
      {details && !editing ? (
        <div className="who">
          <span>Ordering as <b>{details.name}</b>, {details.phone}</span>
          <button type="button" onClick={() => setEditing(true)}>Change</button>
          <input type="hidden" name="name" value={details.name} />
          <input type="hidden" name="phone" value={details.phone} />
        </div>
      ) : (
        <>
          <label>Your name<input name="name" autoComplete="name" defaultValue={details?.name} maxLength={60} required /></label>
          <label>Mobile number<input name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" defaultValue={details?.phone} pattern="[6-9][0-9]{9}" maxLength={10} required /></label>
        </>
      )}
      <small>Cup of Caffeine saves your name, number and orders, and keeps them confidential. Ask at the counter to have them deleted.</small>
      {error && <p role="alert">{error}</p>}
      <button className="pay" disabled={busy}>{busy ? 'Placing order…' : 'Order now, pay at counter'}</button>
    </form>
  )
}
