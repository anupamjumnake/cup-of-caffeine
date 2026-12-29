import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import Orders from './Orders.jsx'
import CounterOrder from './CounterOrder.jsx'
import History from './History.jsx'
import Settings from './Settings.jsx'
import Customers from './Customers.jsx'
import Offers from './Offers.jsx'
import MenuEditor from './MenuEditor.jsx'
import './admin.css'

const pages = { orders: 'Live orders', payments: 'Pending payment', counter: 'Counter order', menu: 'Menu', offers: 'Offers', history: 'Order History', customers: 'Customers', settings: 'Settings' }

export default function Admin() {
  const [userId, setUserId] = useState(undefined) // undefined = still checking
  const [allowed, setAllowed] = useState(null)
  const [tab, setTab] = useState('orders')
  const [menuOpen, setMenuOpen] = useState(false)
  const [counts, setCounts] = useState({ waiting: 0, due: 0 })
  const [error, setError] = useState('')

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    setAllowed(null)
    if (!userId) return
    supabase.rpc('is_admin').then(({ data, error }) => {
      if (error) setError(error.message)
      setAllowed(Boolean(data))
    })
  }, [userId])

  async function login(e) {
    e.preventDefault()
    setError('')
    const form = new FormData(e.target)
    const { error } = await supabase.auth.signInWithPassword({
      email: form.get('email'),
      password: form.get('password'),
    })
    if (error) setError(error.message)
  }

  if (userId === undefined) return <p className="message">Loading…</p>

  if (!userId) {
    return (
      <form className="login" onSubmit={login}>
        <h1>Owner login</h1>
        <label>Email<input name="email" type="email" autoComplete="username" required /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
        <button className="primary">Log in</button>
        {error && <p role="alert">{error}</p>}
      </form>
    )
  }

  const logout = () => supabase.auth.signOut()
  const open = (key) => {
    setTab(key)
    setMenuOpen(false)
    window.scrollTo(0, 0)
  }

  if (allowed === null) return <p className="message">Checking access…</p>
  if (!allowed) {
    return (
      <div className="message">
        <p>This account is not an owner account. {error}</p>
        <button className="primary" onClick={logout}>Log out</button>
      </div>
    )
  }

  return (
    <main className="admin">
      <div className="topbar">
        <h1>{pages[tab]}</h1>
        <button aria-expanded={menuOpen} aria-label="Open menu" onClick={() => setMenuOpen(!menuOpen)}>
          ☰{counts.waiting > 0 && <span className="badge">{counts.waiting}</span>}
        </button>
        {menuOpen && (
          <nav className="drawer">
            {Object.entries(pages).map(([key, label]) => (
              <button key={key} aria-current={tab === key} onClick={() => open(key)}>
                {label}
                {key === 'orders' && counts.waiting > 0 && ` (${counts.waiting} new)`}
                {key === 'payments' && counts.due > 0 && ` (${counts.due})`}
              </button>
            ))}
            <button onClick={logout}>Log out</button>
          </nav>
        )}
      </div>
      {/* Orders stays mounted so alerts continue while editing the menu */}
      <div hidden={tab !== 'orders' && tab !== 'payments'}>
        <Orders view={tab} onCounts={setCounts} />
      </div>
      {tab === 'counter' && <CounterOrder onPlaced={() => setTab('orders')} />}
      {tab === 'menu' && <MenuEditor />}
      {tab === 'offers' && <Offers />}
      {tab === 'history' && <History />}
      {tab === 'customers' && <Customers />}
      {tab === 'settings' && <Settings />}
    </main>
  )
}
