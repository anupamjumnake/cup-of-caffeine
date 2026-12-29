import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'

const dayKey = (date) => {
  const d = new Date(date)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const rupees = (n) => `₹${Number(n.toFixed(2)).toLocaleString('en-IN')}`
const total = (list, value) => list.reduce((sum, x) => sum + Number(value(x)), 0)

function Bars({ rows, format }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return rows.map((r) => (
    <div key={r.label} className="bar">
      <span>{r.label}</span>
      <span className="track"><i style={{ width: `${(r.value / max) * 100}%` }} /></span>
      <b>{format(r.value)}</b>
    </div>
  ))
}

// First day of the chosen period, counted back from the picked date
function periodStart(day, period) {
  const d = new Date(`${day}T00:00`)
  if (period === 'week') d.setDate(d.getDate() - 6)
  if (period === 'month') d.setDate(1)
  if (period === 'year') d.setMonth(0, 1)
  return d
}

function Trend({ day }) {
  const [period, setPeriod] = useState('week')
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let stale = false
    async function load() {
      setRows(null)
      setError('')
      const start = periodStart(day, period)
      const end = new Date(`${day}T00:00`)
      end.setDate(end.getDate() + 1)
      const all = []
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase
          .from('orders')
          .select('created_at, total')
          .eq('status', 'completed')
          .eq('payment_status', 'paid')
          .gte('created_at', start.toISOString())
          .lt('created_at', end.toISOString())
          .order('created_at')
          .order('id')
          .range(from, from + 999)
        if (stale) return
        if (error) return setError(error.message)
        all.push(...data)
        if (data.length < 1000) break
      }
      // One bar per month for the year view, otherwise one per day
      const format = period === 'year' ? { month: 'short' } : { day: 'numeric', month: 'short' }
      const label = (date) => new Date(date).toLocaleDateString('en-IN', format)
      const sums = {}
      for (const d = start; d < end; d.setDate(d.getDate() + 1)) sums[label(d)] ??= 0
      for (const o of all) sums[label(o.created_at)] += Number(o.total)
      setRows(Object.entries(sums).map(([name, value]) => ({ label: name, value })))
    }
    load()
    return () => {
      stale = true
    }
  }, [day, period])

  return (
    <section className="order">
      <select aria-label="Graph period" value={period} onChange={(e) => setPeriod(e.target.value)}>
        <option value="week">Last 7 days</option>
        <option value="month">This month</option>
        <option value="year">This year</option>
      </select>
      {error && <p role="alert">{error}</p>}
      {!rows && !error && <p>Loading…</p>}
      {rows && (
        <>
          <h2>Total: {rupees(total(rows, (r) => r.value))}</h2>
          <Bars rows={rows} format={rupees} />
        </>
      )}
    </section>
  )
}

export default function History() {
  const [day, setDay] = useState(dayKey(new Date()))
  const [orders, setOrders] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let stale = false
    async function load() {
      setOrders(null)
      setError('')
      const start = new Date(`${day}T00:00`)
      const end = new Date(`${day}T00:00`)
      end.setDate(end.getDate() + 1)
      const all = []
      // Supabase returns limited rows per request, so read in pages
      for (let from = 0; ; from += 500) {
        const { data, error } = await supabase
          .from('orders')
          .select('*, order_items(*)')
          .eq('status', 'completed')
          .gte('created_at', start.toISOString())
          .lt('created_at', end.toISOString())
          .order('created_at')
          .order('id')
          .range(from, from + 499)
        if (stale) return
        if (error) return setError(error.message)
        all.push(...data)
        if (data.length < 500) break
      }
      setOrders(all)
    }
    if (day) load()
    return () => {
      stale = true
    }
  }, [day])

  const picker = <label>Date<input type="date" value={day} max={dayKey(new Date())} onChange={(e) => setDay(e.target.value)} /></label>

  if (error) return <>{picker}<p role="alert">{error}</p></>
  if (!orders) return <>{picker}<p className="message">Loading…</p></>

  const paid = orders.filter((o) => o.payment_status === 'paid')
  const today = paid.filter((o) => dayKey(o.created_at) === day)
  const unpaid = orders.filter((o) => o.payment_status === 'pending' && dayKey(o.created_at) === day)
  const lines = today.flatMap((o) => o.order_items)
  const costed = lines.filter((i) => i.unit_cost !== null)
  const profit = total(costed, (i) => (i.unit_price - i.unit_cost) * i.quantity)

  const sold = {}
  for (const i of lines) sold[i.item_name] = (sold[i.item_name] || 0) + i.quantity
  const top = Object.entries(sold)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([label, value]) => ({ label, value }))

  const by = (method) => rupees(total(today.filter((o) => o.payment_method === method), (o) => o.total))

  return (
    <>
      {picker}
      <section className="order">
        <h2>Sales: {rupees(total(today, (o) => o.total))}</h2>
        <p>{today.length} paid orders. Cash {by('cash')}, UPI {by('upi')}, online {by('online')}.</p>
        <p><b>Profit on items: {costed.length ? rupees(profit) : 'add cost prices in Menu'}</b></p>
        {costed.length > 0 && costed.length < lines.length && <small>Some items have no cost price, so they are left out of profit.</small>}
        {unpaid.length > 0 && <p>Served but unpaid: {rupees(total(unpaid, (o) => o.total))}</p>}
      </section>

      {day && <Trend day={day} />}

      <section className="order">
        <h2>Most ordered</h2>
        {top.length ? <Bars rows={top} format={(n) => n} /> : <p>No sales on this date.</p>}
      </section>

      <section className="order">
        <h2>Orders</h2>
        {today.length === 0 && <p>No completed, paid orders.</p>}
        {[...today].reverse().map((o) => (
          <p key={o.id}>
            <b>
              {new Date(o.created_at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })},{' '}
              {o.table_number ? `Table ${o.table_number}` : 'Counter'}, ₹{o.total}
            </b>
            <br />
            {o.order_items.map((i) => `${i.quantity} × ${i.item_name}`).join(', ')}
          </p>
        ))}
      </section>
    </>
  )
}
