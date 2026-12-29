import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { photoUrl } from '../../lib/photos.js'
import { groupSizes, fullName } from '../../lib/sizes.js'
import SizeRow from '../../components/SizeRow.jsx'
import OfferSlider from '../../components/OfferSlider.jsx'
import Loader from '../../components/Loader.jsx'
import Checkout from './Checkout.jsx'
import OrderStatus from './OrderStatus.jsx'

const params = new URLSearchParams(window.location.search)
const table = params.get('table')
const code = params.get('code')
const ordersKey = `coc-orders-${table}`
const storageKey = `coc-cart-${table}`
const rupees = (n) => `₹${Number(n.toFixed(2))}`

function savedCart() {
  try {
    return JSON.parse(sessionStorage.getItem(storageKey)) || {}
  } catch {
    return {}
  }
}

function savedOrders() {
  try {
    return JSON.parse(localStorage.getItem(ordersKey)) || []
  } catch {
    return []
  }
}

export default function Menu() {
  const [orderIds, setOrderIds] = useState(savedOrders)
  const [items, setItems] = useState([])
  const [settings, setSettings] = useState(null)
  const [photos, setPhotos] = useState({})
  const [soon, setSoon] = useState([])
  const [offers, setOffers] = useState([])

  useEffect(() => {
    supabase?.from('offers').select('id, title, price, old_price, show_only, items, image_path').eq('active', true).order('id')
      .then(({ data }) => setOffers(data || []))
  }, [])
  const [state, setState] = useState('loading')
  const [cart, setCart] = useState(savedCart)
  const [open, setOpen] = useState(false)
  const [hash, setHash] = useState(window.location.hash)

  // The address keeps the chosen category, so the phone's Back button works
  useEffect(() => {
    const onChange = () => {
      setHash(window.location.hash)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  useEffect(() => {
    async function load() {
      if (!supabase) return setState('error')
      const [menu, config, cats, upcoming] = await Promise.all([
        supabase.from('menu_items').select('*').order('sort_order').order('id'),
        supabase.from('settings').select('*').single(),
        supabase.from('category_images').select('*'),
        supabase.from('coming_soon').select('category'),
        new Promise((done) => setTimeout(done, 500)), // shows the pouring animation briefly
      ])
      if (menu.error || config.error) {
        console.error(menu.error || config.error)
        return setState('error')
      }
      setItems(menu.data)
      setSoon((upcoming.data || []).map((c) => c.category))
      setPhotos(Object.fromEntries((cats.data || []).map((c) => [c.category, c.image_path])))
      setSettings(config.data)
      setState('ready')
    }
    load()
  }, [])

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(cart))
    } catch {
      // the cart still works without storage
    }
  }, [cart])

  function placed(id) {
    const next = [...orderIds, id]
    setOrderIds(next)
    try {
      localStorage.setItem(ordersKey, JSON.stringify(next))
    } catch {
      // status still shows until the page is closed
    }
    setCart({})
    setOpen(false)
    window.scrollTo(0, 0)
  }

  function change(id, by) {
    setCart((old) => {
      const qty = Math.min(20, (old[id] || 0) + by)
      const next = { ...old, [id]: qty }
      if (qty <= 0) delete next[id]
      return next
    })
  }

  if (state === 'loading') return <Loader />
  if (state === 'error') {
    return <p className="message">The menu could not load. Please refresh, or order at the counter.</p>
  }

  const categories = [...new Set(items.map((i) => i.category))]
  const find = (id) => items.find((i) => i.id === id)
  // Category is kept only for sized drinks, where the name alone is unclear
  const shortName = (i) => (/\((M|L)\)/.test(i.name) ? fullName(i) : i.name)
  const describe = (o) => o.items.map((p) => `${p.qty} × ${find(p.id) ? shortName(find(p.id)) : ''}`).join(', ')
  // Offers share the cart with menu items; their ids start with "o"
  const deals = offers.map((o) => ({
    id: `o${o.id}`, offerId: o.id, name: o.title, price: Number(o.price), category: 'Offer',
    is_sold_out: o.items.some((p) => !find(p.id) || find(p.id).is_sold_out || soon.includes(find(p.id).category)),
    contents: describe(o),
  }))
  const open_ = deals.filter((d) => !d.is_sold_out)
  const liveOffers = offers.filter((o) => open_.some((d) => d.offerId === o.id))
  const chosen = [...items, ...deals].filter((i) => cart[i.id] && !i.is_sold_out && !soon.includes(i.category))
  const count = chosen.reduce((sum, i) => sum + cart[i.id], 0)
  const subtotal = chosen.reduce((sum, i) => sum + cart[i.id] * i.price, 0)
  const gst = settings.gst_enabled ? Math.round(subtotal * settings.gst_rate) / 100 : 0

  const selected = hash.startsWith('#c') ? categories[Number(hash.slice(2))] : undefined
  const showing = soon.includes(selected) ? undefined : selected
  const inCart = (c) => chosen.filter((i) => i.category === c).reduce((sum, i) => sum + cart[i.id], 0)

  const control = (item) => {
    if (item.is_sold_out) return <span className="sold">Sold Out</span>
    if (!cart[item.id]) {
      return <button className="add" onClick={() => change(item.id, 1)}>Add</button>
    }
    return (
      <span className="stepper">
        <button aria-label={`Remove one ${item.name}`} onClick={() => change(item.id, -1)}>−</button>
        <b>{cart[item.id]}</b>
        <button aria-label={`Add one ${item.name}`} onClick={() => change(item.id, 1)}>+</button>
      </span>
    )
  }

  const row = (item) => (
    <li key={item.id}>
      <span className="name">
        {item.image_path && <img className="thumb" src={photoUrl(item.image_path)} alt="" loading="lazy" />}
        {item.name}
      </span>
      <span className="price">{rupees(Number(item.price))}</span>
      {control(item)}
    </li>
  )

  return (
    <main>
      <header>
        <img src="/logo.png" alt="" width="72" height="72" />
        <div>
          <h1>Cup of Caffeine</h1>
          <p>{table ? `Table ${table}` : 'Scan the QR code on your table to order'}</p>
        </div>
      </header>

      <OrderStatus ids={orderIds} />

      {!showing && hash !== '#offers' && liveOffers.length > 0 && <OfferSlider offers={liveOffers} describe={describe} quantity={cart} onOrder={(o, by) => change(`o${o.id}`, by)} />}

      {hash === '#offers' ? (
        <section>
          <a className="back" href="#">← Menu</a>
          <h2>Today's offers</h2>
          <ul>{deals.map((d) => row({ ...d, name: `${d.name}: ${d.contents}` }))}</ul>
        </section>
      ) : showing ? (
        <section>
          <a className="back" href="#">← All categories</a>
          <h2>{showing}</h2>
          <ul>
            {groupSizes(items.filter((i) => i.category === showing)).map((g) =>
              g.sizes
                ? <SizeRow key={g.key} as="li" group={g} control={control} quantity={cart} />
                : row({ ...g.item, name: g.item.name.replace(` · ${showing}`, '') }),
            )}
          </ul>
        </section>
      ) : (
        <nav className="grid" aria-label="Menu categories">
          {/* Coming Soon boxes go last; the original order is never changed */}
          {categories.map((c, n) => [c, n]).sort((a, b) => soon.includes(a[0]) - soon.includes(b[0])).map(([c, n]) => (
            <a key={c} href={soon.includes(c) ? undefined : `#c${n}`} className={photos[c] ? 'photo' : ''} aria-disabled={soon.includes(c)}>
              {photos[c] && <img src={photoUrl(photos[c])} alt="" />}
              <span>
                {c}
                {soon.includes(c) && <small className="soon">Coming Soon</small>}
                {inCart(c) > 0 && <small>{inCart(c)} in cart</small>}
              </span>
            </a>
          ))}
        </nav>
      )}

      {count > 0 && (
        <div className="cart">
          {open && (
            <div className="cart-list">
              <ul>{chosen.map((i) => row(i.offerId ? i : { ...i, name: fullName(i) }))}</ul>
              {gst > 0 && <p>GST ({settings.gst_rate}%): {rupees(gst)}</p>}
              <Checkout table={table} code={code} onPlaced={placed} enabled={settings.cash_enabled}
                items={chosen.map((i) => (i.offerId ? { offer: i.offerId, qty: cart[i.id] } : { id: i.id, qty: cart[i.id] }))} />
            </div>
          )}
          <button className="cart-bar" aria-expanded={open} onClick={() => setOpen(!open)}>
            <span>{count} {count === 1 ? 'item' : 'items'}, {rupees(subtotal + gst)}</span>
            <span>{open ? 'Close cart' : 'View cart'}</span>
          </button>
        </div>
      )}
    </main>
  )
}
