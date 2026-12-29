import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { uploadPhoto, removePhoto, photoUrl } from '../../lib/photos.js'
import { fullName } from '../../lib/sizes.js'

export default function Offers() {
  const [items, setItems] = useState([])
  const [offers, setOffers] = useState([])
  const [picked, setPicked] = useState({})
  const [step, setStep] = useState('list')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [search, setSearch] = useState('')

  const load = useCallback(async () => {
    const [m, o] = await Promise.all([
      supabase.from('menu_items').select('*').order('sort_order'),
      supabase.from('offers').select('*').order('id'),
    ])
    if (m.error || o.error) return setMessage((m.error || o.error).message)
    setItems(m.data)
    setOffers(o.data)
  }, [])
  useEffect(() => { load() }, [load])

  const chosen = items.filter((i) => picked[i.id] > 0)
  const change = (id, by) => setPicked((p) => ({ ...p, [id]: Math.max(0, (p[id] || 0) + by) }))
  const summary = (list) => list.map((p) => {
    const item = items.find((i) => i.id === p.id)
    return `${p.qty} × ${item ? fullName(item) : 'removed item'}`
  }).join(', ')

  async function run(request) {
    const { error } = await request
    setMessage(error ? error.message : 'Saved')
    if (!error) await load()
    return !error
  }

  async function save(e) {
    e.preventDefault()
    const form = new FormData(e.target)
    const file = form.get('photo')
    setBusy(true)
    try {
      const image_path = file.size ? await uploadPhoto(file) : null
      const ok = await run(supabase.from('offers').insert({
        title: form.get('title').trim(),
        price: form.get('price'),
        cost: form.get('cost') || null,
        old_price: form.get('old_price') || null,
        show_only: form.has('only'),
        items: chosen.map((i) => ({ id: i.id, qty: picked[i.id] })),
        image_path,
      }))
      if (ok) { setPicked({}); setStep('list') }
    } catch (err) {
      setMessage(err.message)
    }
    setBusy(false)
  }

  async function remove(o) {
    if (window.confirm(`Delete ${o.title}?`) && (await run(supabase.from('offers').delete().eq('id', o.id)))) {
      await removePhoto(o.image_path)
    }
  }

  if (step === 'pick') {
    const query = search.trim().toLowerCase()
    const matches = items.filter((i) => `${i.category} ${fullName(i)}`.toLowerCase().includes(query))
    const pickRow = (i) => (
      <div key={i.id} className="actions row">
        <span>{fullName(i)}, ₹{Number(i.price)}</span>
        <span className="actions">
          <button aria-label={`Remove one ${fullName(i)}`} onClick={() => change(i.id, -1)}>−</button>
          <b>{picked[i.id] || 0}</b>
          <button aria-label={`Add one ${fullName(i)}`} onClick={() => change(i.id, 1)}>+</button>
        </span>
      </div>
    )
    return (
      <>
        <label>Search items<input type="search" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
        {chosen.length > 0 && <p><b>Added:</b> {summary(chosen.map((i) => ({ id: i.id, qty: picked[i.id] })))}</p>}
        {query ? (
          <section className="item">
            {matches.map(pickRow)}
            {matches.length === 0 && <p>No matching items.</p>}
          </section>
        ) : (
          [...new Set(items.map((i) => i.category))].map((c) => (
            <details key={c} className="item">
              <summary>{c}</summary>
              {items.filter((i) => i.category === c).map(pickRow)}
            </details>
          ))
        )}
        <div className="actions">
          <button className="primary" disabled={!chosen.length} onClick={() => { setSearch(''); setStep('details') }}>Done ({chosen.length})</button>
          <button onClick={() => { setSearch(''); setStep('list') }}>Cancel</button>
        </div>
      </>
    )
  }

  if (step === 'details') {
    const normal = chosen.reduce((sum, i) => sum + i.price * picked[i.id], 0)
    return (
      <form className="item" onSubmit={save}>
        <p>{summary(chosen.map((i) => ({ id: i.id, qty: picked[i.id] })))} (menu price ₹{normal})</p>
        <label>Title<input name="title" maxLength={50} required /></label>
        <label>Before price ₹ (optional, shown crossed out)<input name="old_price" type="number" min="0" step="0.01" /></label>
        <label>Offer price ₹<input name="price" type="number" min="0" step="0.01" required /></label>
        <label className="check"><input type="checkbox" name="only" /> Show "Only" after the offer price</label>
        <label>Your cost ₹<input name="cost" type="number" min="0" step="0.01" /></label>
        <label>Background photo (optional)<input name="photo" type="file" accept="image/*" /></label>
        {message && <p role="alert">{message}</p>}
        <div className="actions">
          <button className="primary" disabled={busy}>Save offer</button>
          <button type="button" onClick={() => setStep('pick')}>Back</button>
        </div>
      </form>
    )
  }

  return (
    <>
      <button className="primary" onClick={() => { setMessage(''); setStep('pick') }}>Create offer</button>
      <p role="status">{message}</p>
      {offers.map((o) => (
        <article key={o.id} className="item">
          {o.image_path && <img className="thumb" src={photoUrl(o.image_path)} alt="" />}
          <h2>{o.title}: ₹{Number(o.price)}</h2>
          <p>{summary(o.items)}</p>
          <div className="actions row">
            <button onClick={() => run(supabase.from('offers').update({ active: !o.active }).eq('id', o.id))}>
              {o.active ? 'Hide from customers' : 'Show to customers'}
            </button>
            <button onClick={() => remove(o)}>Delete</button>
          </div>
        </article>
      ))}
    </>
  )
}
