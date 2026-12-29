import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import CustomerOrders from './CustomerOrders.jsx'

const date = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

function inPeriod(customer, period, month) {
  const visit = new Date(customer.last_visit)
  const now = new Date()
  if (period === 'week') return visit >= new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6)
  if (period === 'month') {
    const [y, m] = month.split('-').map(Number)
    return visit.getFullYear() === y && visit.getMonth() === m - 1
  }
  return true
}

// Stops a typed name from running as a formula in Excel
const cell = (value) => {
  const text = String(value).replace(/^([=+\-@])/, "'$1")
  return `"${text.replace(/"/g, '""')}"`
}

export default function Customers() {
  const [list, setList] = useState(null)
  const [selected, setSelected] = useState(new Set())
  const [search, setSearch] = useState('')
  const [viewing, setViewing] = useState('')
  const [period, setPeriod] = useState('all')
  const now = new Date()
  const [month, setMonth] = useState(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`)
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    const all = []
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase
        .from('customers')
        .select('*')
        .order('last_visit', { ascending: false })
        .order('phone')
        .range(from, from + 999)
      if (error) return setMessage(error.message)
      all.push(...data)
      if (data.length < 1000) break
    }
    setList(all)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  if (!list) return <p className="message">{message || 'Loading…'}</p>

  const shown = list.filter(
    (c) => inPeriod(c, period, month) && `${c.name} ${c.phone}`.toLowerCase().includes(search.toLowerCase()),
  )
  // Only rows that are visible can be deleted
  const chosen = shown.filter((c) => selected.has(c.phone))
  const allChosen = shown.length > 0 && chosen.length === shown.length

  function toggle(phone) {
    const next = new Set(selected)
    if (next.has(phone)) next.delete(phone)
    else next.add(phone)
    setSelected(next)
  }

  // Numbers are already unique, so look for one name saved under several numbers.
  // The latest entry is left unticked; the older ones are ticked for review.
  function selectDuplicates() {
    const names = new Set()
    const extra = []
    for (const c of list) {
      const key = c.name.trim().toLowerCase().replace(/\s+/g, ' ')
      if (key === 'walk-in') continue
      if (names.has(key)) extra.push(c.phone)
      else names.add(key)
    }
    setPeriod('all')
    setSearch('')
    setSelected(new Set(extra))
    setMessage(extra.length ? `${extra.length} older entries ticked. Check the numbers before deleting.` : 'No repeated names found.')
  }

  async function remove() {
    if (!window.confirm(`Permanently delete ${chosen.length} customer(s)?`)) return
    for (let i = 0; i < chosen.length; i += 200) {
      const phones = chosen.slice(i, i + 200).map((c) => c.phone)
      const { error } = await supabase.from('customers').delete().in('phone', phones)
      if (error) {
        setMessage(error.message)
        return load()
      }
    }
    setMessage(`Deleted ${chosen.length}`)
    setSelected(new Set())
    load()
  }

  function download() {
    const rows = [['Name', 'Mobile', 'First visit', 'Last visit', 'Orders']].concat(
      shown.map((c) => [c.name, c.phone, date(c.first_visit), date(c.last_visit), c.orders_count]),
    )
    const csv = '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    link.download = 'customers.csv'
    link.click()
    URL.revokeObjectURL(link.href)
  }

  return (
    <>
      <label>
        Last visit
        <select value={period} onChange={(e) => { setPeriod(e.target.value); setSelected(new Set()) }}>
          <option value="all">All time</option>
          <option value="week">Last 7 days</option>
          <option value="month">A chosen month</option>
        </select>
      </label>
      {period === 'month' && (
        <label>Month<input type="month" value={month} onChange={(e) => { setMonth(e.target.value); setSelected(new Set()) }} /></label>
      )}
      <label>Search name or number<input value={search} onChange={(e) => setSearch(e.target.value)} /></label>
      <p className="toast" role="status">{message}</p>

      <section className="item">
        <label className="check">
          <input type="checkbox" checked={allChosen} onChange={() => setSelected(new Set(allChosen ? [] : shown.map((c) => c.phone)))} />
          Select all shown ({shown.length})
        </label>
        {shown.map((c) => (
          <div key={c.phone}>
          <div className="actions row">
          <label className="check customer">
            <input type="checkbox" checked={selected.has(c.phone)} onChange={() => toggle(c.phone)} />
            <span>
              {c.name}, {c.phone}
              <small>Last visit {date(c.last_visit)}, orders: {c.orders_count}</small>
            </span>
          </label>
          <button type="button" aria-expanded={viewing === c.phone} onClick={() => setViewing(viewing === c.phone ? '' : c.phone)}>
            {viewing === c.phone ? 'Hide' : 'Orders'}
          </button>
          </div>
          {viewing === c.phone && <CustomerOrders phone={c.phone} />}
          </div>
        ))}
        {shown.length === 0 && <p>No saved customers here.</p>}
      </section>

      <div className="actions">
        <button className="primary" disabled={chosen.length === 0} onClick={remove}>Delete selected ({chosen.length})</button>
        <button onClick={selectDuplicates}>Find duplicates</button>
        <button disabled={shown.length === 0} onClick={download}>Download CSV</button>
      </div>
    </>
  )
}
