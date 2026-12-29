import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase.js'

const unpaid = (o) => o.payment_status === 'pending' && o.payment_method !== 'online' && o.status !== 'rejected'

// Unpaid online orders and finished, settled orders are not shown
const isLive = (o) => {
  if (o.status === 'refunded') return false
  if (o.status === 'completed') return unpaid(o)
  if (o.status === 'rejected') return o.payment_status === 'paid'
  return o.payment_status === 'paid' || o.payment_method !== 'online'
}

const place = (o) => (o.table_number ? `Table ${o.table_number}` : `Counter #${o.id.slice(0, 4).toUpperCase()}`)

export default function Orders({ view, onCounts }) {
  const [orders, setOrders] = useState([])
  const [error, setError] = useState('')
  const [sound, setSound] = useState(false)
  const audio = useRef(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('orders')
      .select('*, order_items(*), order_contacts(name, phone)')
      .or('status.in.(placed,accepted,preparing,rejected),and(status.eq.completed,payment_status.eq.pending)')
      .order('created_at')
    if (error) return setError(error.message)
    setError('')
    setOrders(data.filter(isLive))
  }, [])

  useEffect(() => {
    load()
    const channel = supabase
      .channel('orders')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, load)
      .subscribe()
    const timer = setInterval(load, 15000) // backup if the live connection drops
    return () => {
      clearInterval(timer)
      supabase.removeChannel(channel)
    }
  }, [load])

  const waiting = orders.filter((o) => o.status === 'placed').length

  // Beep every 5 seconds until every new order is handled
  useEffect(() => {
    document.title = waiting ? `(${waiting}) New order` : 'Cup of Caffeine'
    if (!sound || !waiting) return
    const beep = () => {
      const ctx = audio.current
      const tone = ctx.createOscillator()
      tone.frequency.value = 880
      tone.connect(ctx.destination)
      tone.start()
      tone.stop(ctx.currentTime + 0.3)
    }
    beep()
    const timer = setInterval(beep, 5000)
    return () => clearInterval(timer)
  }, [waiting, sound])

  const dueCount = orders.filter(unpaid).length
  useEffect(() => {
    onCounts({ waiting, due: dueCount })
  }, [waiting, dueCount, onCounts])

  function enableSound() {
    audio.current = new AudioContext()
    setSound(true)
  }

  async function update(id, changes) {
    const { error } = await supabase.from('orders').update(changes).eq('id', id)
    if (error) return setError(error.message)
    load()
  }

  function reject(o) {
    if (window.confirm(`Reject the order for ${place(o)}?`)) {
      update(o.id, { status: 'rejected' })
    }
  }

  function actions(o) {
    if (o.status === 'rejected') {
      return (
        <>
          <p>Refund the money in Razorpay or cash, then:</p>
          <button className="primary" onClick={() => update(o.id, { status: 'refunded', payment_status: 'refunded' })}>Mark refunded</button>
        </>
      )
    }
    return (
      <>
        {o.status === 'placed' && (
          <button className="primary" onClick={() => update(o.id, { status: 'accepted' })}>
            Accept
          </button>
        )}
        {o.status === 'accepted' && <button className="primary" onClick={() => update(o.id, { status: 'preparing' })}>Start preparing</button>}
        {o.status === 'preparing' && <button className="primary" onClick={() => update(o.id, { status: 'completed' })}>Completed</button>}
        <button onClick={() => reject(o)}>Reject</button>
      </>
    )
  }

  const due = orders.filter(unpaid)
  // One group per table; counter orders group by the bill they were added to
  const group = (list) =>
    Object.values(
      list.reduce((all, o) => {
        const key = o.table_number || o.bill_id || o.id
        all[key] = [...(all[key] || []), o]
        return all
      }, {}),
    )
  const bills = group(due)
  const sum = (list) => Number(list.reduce((total, o) => total + Number(o.total), 0).toFixed(2))

  async function pay(list, method) {
    const { error } = await supabase
      .from('orders')
      .update({ payment_status: 'paid', payment_method: method })
      .in('id', list.map((o) => o.id))
    if (error) return setError(error.message)
    load()
  }
  const kitchen = orders.filter((o) => o.status !== 'completed')

  return (
    <>
      {!sound && <button className="primary" onClick={enableSound}>Turn on order sound</button>}
      {error && <p role="alert">{error}</p>}
      {view === 'payments' && due.length === 0 && <p className="message">No pending payments.</p>}
      {view === 'payments' && due.length > 0 && (
        <section className="order due">
          <h2>Pending payment: ₹{sum(due)}</h2>
          {bills.map((bill) => (
            <div key={bill[0].table_number || bill[0].bill_id || bill[0].id} className="bill">
              <h3>{place(bill[0])}: ₹{sum(bill)}</h3>
              {bill.map((o) => (
                <div key={o.id} className="bill-order">
                  <b>{o.order_contacts?.name} ({o.status}): ₹{o.total}</b>
                  <span>{o.order_items.map((i) => `${i.quantity} × ${i.item_name}`).join(', ')}</span>
                  {bill.length > 1 && (
                    <div className="actions">
                      <button onClick={() => pay([o], 'cash')}>This one: cash</button>
                      <button onClick={() => pay([o], 'upi')}>This one: UPI</button>
                    </div>
                  )}
                </div>
              ))}
              <div className="actions">
                <button className="primary" onClick={() => pay(bill, 'cash')}>Paid ₹{sum(bill)} cash</button>
                <button className="primary" onClick={() => pay(bill, 'upi')}>Paid ₹{sum(bill)} UPI</button>
              </div>
            </div>
          ))}
        </section>
      )}
      {view === 'orders' && kitchen.length === 0 && <p className="message">No live orders.</p>}
      {view === 'orders' && group(kitchen).map((card) => {
        const first = card[0]
        const served = due.filter(
          (o) => o.status === 'completed' && (o.table_number || o.bill_id || o.id) === (first.table_number || first.bill_id || first.id),
        )
        return (
          <article
            key={first.table_number || first.bill_id || first.id}
            className={card.some((o) => o.status === 'placed') ? 'order new' : 'order'}
          >
            <h2>{place(first)}: ₹{sum(card)}</h2>
            {card.map((o) => (
              <div key={o.id} className="bill">
                <b>{o.order_contacts?.name} {o.order_contacts?.phone} ({o.status})</b>
                <ul>
                  {o.order_items.map((i) => <li key={i.id}>{i.quantity} × {i.item_name}</li>)}
                </ul>
                <span>₹{o.total}, {o.payment_method}, {o.payment_status === 'paid' ? 'paid' : 'awaiting payment'}</span>
                <div className="actions">{actions(o)}</div>
              </div>
            ))}
            {served.length > 0 && <small>Already served and unpaid: ₹{sum(served)}</small>}
          </article>
        )
      })}
    </>
  )
}
