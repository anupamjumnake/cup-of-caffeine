import { useCallback, useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { supabase } from '../../lib/supabase.js'

export default function Settings() {
  const [settings, setSettings] = useState(null)
  const [tables, setTables] = useState([])
  const [codes, setCodes] = useState({})
  const [site, setSite] = useState(window.location.origin)
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    const [s, t] = await Promise.all([
      supabase.from('settings').select('*').single(),
      supabase.from('cafe_tables').select('*').order('table_number'),
    ])
    if (s.error || t.error) return setMessage((s.error || t.error).message)
    setSettings(s.data)
    setTables(t.data)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    const base = site.trim().replace(/\/+$/, '')
    Promise.all(
      tables.map(async (t) => [
        t.table_number,
        await QRCode.toDataURL(`${base}/?table=${t.table_number}&code=${t.code}`, { width: 600, margin: 2 }),
      ]),
    ).then((list) => setCodes(Object.fromEntries(list)))
  }, [tables, site])

  async function run(request, done) {
    const { error } = await request
    setMessage(error ? error.message : done)
    if (!error) await load()
  }

  function save(e) {
    e.preventDefault()
    const form = new FormData(e.target)
    run(
      supabase.from('settings').update({
        gst_enabled: form.has('gst'),
        gst_rate: form.get('rate'),
        cash_enabled: form.has('cash'),
      }).eq('id', 1),
      'Settings saved',
    )
  }

  const last = tables.at(-1)?.table_number || 0

  if (!settings) return <p className="message">{message || 'Loading…'}</p>

  return (
    <>
      <p className="toast" role="status">{message}</p>
      <form className="item" onSubmit={save}>
        <label className="check"><input type="checkbox" name="cash" defaultChecked={settings.cash_enabled} /> Customers can order from the table (pay at counter)</label>
        <label className="check"><input type="checkbox" name="gst" defaultChecked={settings.gst_enabled} /> Add GST to bills</label>
        <label>GST rate %<input name="rate" type="number" min="0" max="100" step="0.01" defaultValue={settings.gst_rate} required /></label>
        <button className="primary">Save</button>
      </form>

      <section className="item">
        <h2>Table QR codes</h2>
        <label>Website address in the QR<input value={site} onChange={(e) => setSite(e.target.value)} /></label>
        {/localhost|127\.0\.0\.1|192\.168\.|\/\/10\./.test(site) && (
          <b role="alert">This is a test address. Print the codes only after the website is online.</b>
        )}
        <div className="actions">
          <button type="button" onClick={() => run(supabase.from('cafe_tables').insert({ table_number: last + 1 }), 'Table added')}>Add table</button>
          {last > 0 && (
            <button type="button" onClick={() => window.confirm(`Remove table ${last}? Its printed QR will stop working.`) && run(supabase.from('cafe_tables').delete().eq('table_number', last), 'Table removed')}>
              Remove table {last}
            </button>
          )}
          <button type="button" className="primary" onClick={() => window.print()}>Print all</button>
        </div>
      </section>

      <div className="qr-sheet">
        {tables.map((t) => (
          <figure key={t.table_number}>
            <b>Cup of Caffeine</b>
            {codes[t.table_number] && <img src={codes[t.table_number]} alt={`QR code for table ${t.table_number}`} />}
            <figcaption>Table {t.table_number}: scan to order</figcaption>
            {codes[t.table_number] && <a href={codes[t.table_number]} download={`table-${t.table_number}.png`}>Download</a>}
          </figure>
        ))}
      </div>
    </>
  )
}
