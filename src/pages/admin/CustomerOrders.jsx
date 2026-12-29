import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'

export default function CustomerOrders({ phone }) {
  const [orders, setOrders] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    supabase
      .from('orders')
      .select('*, order_items(*)')
      .eq('customer_phone', phone)
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data, error }) => {
        if (error) setError(error.message)
        else setOrders(data)
      })
  }, [phone])

  if (error) return <p role="alert">{error}</p>
  if (!orders) return <p>Loading…</p>
  if (orders.length === 0) return <p>No orders linked yet.</p>

  return (
    <div className="past">
      {orders.map((o) => (
        <p key={o.id}>
          <b>{new Date(o.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</b>
          <br />
          {o.order_items.map((i) => `${i.quantity} × ${i.item_name}`).join(', ')}
          <br />₹{o.total}, {o.table_number ? `Table ${o.table_number}` : 'Counter'}, {o.status}
        </p>
      ))}
    </div>
  )
}
