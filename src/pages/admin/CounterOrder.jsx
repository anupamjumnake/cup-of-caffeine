import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { photoUrl } from '../../lib/photos.js'
import { groupSizes, fullName } from '../../lib/sizes.js'
import SizeRow from '../../components/SizeRow.jsx'

export default function CounterOrder({ onPlaced }) {
  const [items, setItems] = useState([])
  const [photos, setPhotos] = useState({})
  const [soon, setSoon] = useState([])
  const [offers, setOffers] = useState([])

  useEffect(() => {
    supabase.from('offers').select('*').eq('active', true).order('id').then(({ data, error }) => {
      if (error) setError(error.message)
      else setOffers(data)
    })
  }, [])

  useEffect(() => {
    supabase.from('coming_soon').select('category').then(({ data }) => {
      setSoon((data || []).map((c) => c.category))
    })
  }, [])

  useEffect(() => {
    supabase.from('category_images').select('*').then(({ data }) => {
      setPhotos(Object.fromEntries((data || []).map((c) => [c.category, c.image_path])))
    })
  }, [])
  const [cart, setCart] = useState({})
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [bills, setBills] = useState([])
  const [bill, setBill] = useState('')

  // Unpaid bills that new items can be added to
  useEffect(() => {
    supabase
      .from('orders')
      .select('id, bill_id, table_number, total, order_contacts(name)')
      .eq('payment_status', 'pending')
      .neq('payment_method', 'online')
      .neq('status', 'rejected')
      .order('created_at')
      .then(({ data, error }) => {
        if (error) return setError(error.message)
        const open = {}
        for (const o of data) {
          const key = o.table_number || o.bill_id || o.id
          const label = o.table_number
            ? `Table ${o.table_number}`
            : `Counter #${(o.bill_id || o.id).slice(0, 4).toUpperCase()} ${o.order_contacts?.name || ''}`
          open[key] ??= { id: o.id, label, total: 0 }
          open[key].total += Number(o.total)
        }
        setBills(Object.values(open))
      })
  }, [])

  useEffect(() => {
    supabase.from('menu_items').select('*').order('sort_order').then(({ data, error }) => {
      if (error) setError(error.message)
      else setItems(data)
    })
  }, [])

  const change = (id, by) => setCart((c) => ({ ...c, [id]: Math.max(0, Math.min(20, (c[id] || 0) + by)) }))
  // Offers share the order with menu items; their ids start with "o"
  const find = (id) => items.find((i) => i.id === id)
  const deals = offers.map((o) => ({
    id: `o${o.id}`, offerId: o.id, name: o.title, price: o.price, category: 'Offer',
    is_sold_out: o.items.some((p) => !find(p.id) || find(p.id).is_sold_out || soon.includes(find(p.id).category)),
    contents: o.items.map((p) => `${p.qty} × ${find(p.id) ? fullName(find(p.id)) : 'removed item'}`).join(', '),
  }))
  const shownDeals = deals.filter((d) =>
    search ? `offer ${d.name} ${d.contents}`.toLowerCase().includes(search.toLowerCase()) : !category,
  )
  const chosen = [...items, ...deals].filter((i) => cart[i.id] > 0)
  const subtotal = chosen.reduce((sum, i) => sum + cart[i.id] * i.price, 0)
  const categories = [...new Set(items.map((i) => i.category))]
  // Searching looks through every category
  const shown = items.filter((i) =>
    search ? `${i.category} ${i.name}`.toLowerCase().includes(search.toLowerCase()) : i.category === category,
  )
  const inCart = (c) => chosen.filter((i) => i.category === c).reduce((sum, i) => sum + cart[i.id], 0)

  async function placeOrder(payment) {
    if (phone && !/^[6-9][0-9]{9}$/.test(phone)) return setError('Enter a 10-digit mobile number, or leave it empty.')
    setBusy(true)
    const { error } = await supabase.rpc('counter_order', {
      p_items: chosen.map((i) => (i.offerId ? { offer: i.offerId, qty: cart[i.id] } : { id: i.id, qty: cart[i.id] })),
      p_name: name,
      p_phone: phone,
      p_payment: payment,
      p_bill: bill || null,
    })
    if (error) {
      setBusy(false)
      return setError(error.message)
    }
    setBusy(false)
    onPlaced()
  }

  const control = (i) => {
    if (soon.includes(i.category)) return <b>Coming Soon</b>
    if (i.is_sold_out) return <b>Sold Out</b>
    return (
      <span className="actions">
        <button aria-label={`Remove one ${fullName(i)}`} onClick={() => change(i.id, -1)}>−</button>
        <b>{cart[i.id] || 0}</b>
        <button aria-label={`Add one ${fullName(i)}`} onClick={() => change(i.id, 1)}>+</button>
      </span>
    )
  }

  // The category is shown only where items from different categories are mixed
  const row = (i, mixed = true) => (
    <div key={i.id} className="actions row">
      <span className="name">
        {i.image_path && <img className="thumb" src={photoUrl(i.image_path)} alt="" loading="lazy" />}
        <span>{mixed ? fullName(i) : fullName(i).replace(`, ${i.category}`, '')}</span>
        <b>₹{Number(i.price)}</b>
      </span>
      {control(i)}
    </div>
  )

  return (
    <>
      {chosen.length > 0 && (
        <section className="order">
          <h2>This order: ₹{subtotal}</h2>
          {chosen.map((i) => row(i))}
          <label>
            Add to an open bill
            <select value={bill} onChange={(e) => setBill(e.target.value)}>
              <option value="">No, start a new bill</option>
              {bills.map((b) => <option key={b.id} value={b.id}>{b.label}: ₹{b.total}</option>)}
            </select>
          </label>
          <label>Customer name (optional)<input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></label>
          <label>Mobile number (optional)<input type="tel" inputMode="numeric" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} /></label>
          <small>GST is added to the total if it is switched on.</small>
          <div className="actions">
            <button className="primary" disabled={busy} onClick={() => placeOrder('cash')}>Paid cash</button>
            <button className="primary" disabled={busy} onClick={() => placeOrder('upi')}>Paid UPI</button>
            <button disabled={busy} onClick={() => placeOrder('later')}>Pay later</button>
          </div>
        </section>
      )}
      {error && <p role="alert">{error}</p>}
      <label>Search menu<input value={search} onChange={(e) => setSearch(e.target.value)} /></label>
      {shownDeals.length > 0 && (
        <section className="order">
          <h2>Today's offers</h2>
          {shownDeals.map((d) => (
            <div key={d.id}>
              {row(d)}
              <small>{d.contents}</small>
            </div>
          ))}
        </section>
      )}
      {!search && !category ? (
        <div className="grid">
          {[...categories].sort((a, b) => soon.includes(a) - soon.includes(b)).map((c) => (
            <button key={c} className={photos[c] ? 'photo' : ''} disabled={soon.includes(c)} onClick={() => setCategory(c)}>
              {photos[c] && <img src={photoUrl(photos[c])} alt="" />}
              <span>
                {c}
                {soon.includes(c) && <small className="soon">Coming Soon</small>}
                {inCart(c) > 0 && <small>{inCart(c)} added</small>}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <>
          {!search && <button onClick={() => setCategory('')}>← All categories</button>}
          <section className="order">
            {!search && <h2>{category}</h2>}
            {groupSizes(shown).map((g) =>
              g.sizes
                ? <SizeRow key={g.key} as="div" group={search ? { ...g, name: `${g.name}, ${g.item.category}` } : g} control={control} quantity={cart} />
                : row(g.item, Boolean(search)),
            )}
            {shown.length === 0 && shownDeals.length === 0 && <p>No matching items.</p>}
          </section>
        </>
      )}
    </>
  )
}
