import { useEffect, useRef, useState } from 'react'
import { beep } from '../../lib/sound.js'
import { supabase } from '../../lib/supabase.js'

const labels = {
  placed: 'Waiting for the cafe to accept',
  accepted: 'Accepted',
  preparing: 'Being prepared',
  completed: 'Completed',
  rejected: 'Could not be accepted. Please ask at the counter',
  refunded: 'Refunded',
}

const seenKey = 'coc-seen-status'

function savedSeen() {
  try {
    return JSON.parse(localStorage.getItem(seenKey)) || {}
  } catch {
    return {}
  }
}

export default function OrderStatus({ ids }) {
  const [orders, setOrders] = useState([])
  // Remembers which status the customer has already tapped OK on, per order
  const [seen, setSeen] = useState(savedSeen)

  function dismiss(o) {
    const next = { ...seen, [o.id]: o.status }
    setSeen(next)
    try {
      localStorage.setItem(seenKey, JSON.stringify(next))
    } catch {
      // still hidden until the page is closed
    }
  }

  useEffect(() => {
    if (ids.length === 0) return
    const load = async () => {
      const { data, error } = await supabase.rpc('order_status', { p_ids: ids })
      if (!error) setOrders(data)
    }
    load()
    const timer = setInterval(load, 5000)
    return () => clearInterval(timer)
  }, [ids])

  const unseen = orders.filter((o) => seen[o.id] !== o.status)
  const ready = unseen.some((o) => o.status === 'completed')

  // One beep each time an order gets a new status
  const last = useRef({})
  useEffect(() => {
    const changed = orders.some(
      (o) => o.status !== 'completed' && last.current[o.id] !== o.status && seen[o.id] !== o.status,
    )
    last.current = Object.fromEntries(orders.map((o) => [o.id, o.status]))
    if (changed) beep()
  }, [orders, seen])

  // Completed keeps beeping until OK is tapped
  useEffect(() => {
    if (!ready) return
    beep()
    const timer = setInterval(beep, 3000)
    return () => clearInterval(timer)
  }, [ready])

  if (unseen.length === 0) return null

  return (
    <section className={ready ? 'status ready' : 'status'} aria-live="polite">
      <h2>Your orders</h2>
      {unseen.map((o) => (
        <div key={o.id} className="notice">
          <p>
            <b>#{o.id.slice(0, 4).toUpperCase()}: {labels[o.status]}</b>
            <br />₹{o.total}, {o.payment_status === 'paid' ? 'paid' : 'pay at counter'}
          </p>
          <button onClick={() => dismiss(o)}>OK</button>
        </div>
      ))}
    </section>
  )
}
