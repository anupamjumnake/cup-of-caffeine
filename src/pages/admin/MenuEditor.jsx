import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { uploadPhoto, removePhoto } from '../../lib/photos.js'
import PhotoControls from './PhotoControls.jsx'

export default function MenuEditor() {
  const [items, setItems] = useState([])
  const [costs, setCosts] = useState({})
  const [photos, setPhotos] = useState({})
  const [soon, setSoon] = useState([])
  const [search, setSearch] = useState('')
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    const [menu, cost, cats, upcoming] = await Promise.all([
      supabase.from('menu_items').select('*').order('sort_order').order('id'),
      supabase.from('item_costs').select('*'),
      supabase.from('category_images').select('*'),
      supabase.from('coming_soon').select('category'),
    ])
    if (menu.error || cost.error) return setMessage((menu.error || cost.error).message)
    setItems(menu.data)
    if (upcoming.error) setMessage(upcoming.error.message)
    else setSoon(upcoming.data.map((c) => c.category))
    if (cats.error) setMessage(cats.error.message)
    else setPhotos(Object.fromEntries(cats.data.map((c) => [c.category, c.image_path])))
    setCosts(Object.fromEntries(cost.data.map((c) => [c.item_id, c.cost_price])))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function run(request, done) {
    const { error } = await request
    setMessage(error ? error.message : done)
    if (!error) await load()
    return !error
  }

  async function save(e, item) {
    e.preventDefault()
    const form = new FormData(e.target)
    const saved = await run(
      supabase.from('menu_items').update({ name: form.get('name').trim(), price: form.get('price') }).eq('id', item.id),
      `Saved ${form.get('name')}`,
    )
    if (!saved) return
    const cost = form.get('cost')
    run(
      cost === ''
        ? supabase.from('item_costs').delete().eq('item_id', item.id)
        : supabase.from('item_costs').upsert({ item_id: item.id, cost_price: cost }),
      `Saved ${form.get('name')}`,
    )
  }

  async function add(e) {
    e.preventDefault()
    const formElement = e.target
    const form = new FormData(formElement)
    const added = await run(
      supabase.from('menu_items').insert({
        category: form.get('category').trim(),
        name: form.get('name').trim(),
        price: form.get('price'),
        sort_order: Math.max(0, ...items.map((i) => i.sort_order)) + 1,
      }),
      'Item added',
    )
    if (added) formElement.reset()
  }

  // Saves the new photo first, then deletes the old file
  async function setPhoto(file, oldPath, save) {
    try {
      const path = await uploadPhoto(file)
      if (await run(save(path), 'Photo saved')) await removePhoto(oldPath)
      else await removePhoto(path)
    } catch (e) {
      setMessage(e.message)
    }
  }

  async function deletePhoto(path, request) {
    if (await run(request, 'Photo deleted')) await removePhoto(path)
  }

  async function remove(item) {
    if (window.confirm(`Delete ${item.name}?`)) {
      if (await run(supabase.from('menu_items').delete().eq('id', item.id), `Deleted ${item.name}`)) {
        await removePhoto(item.image_path)
      }
    }
  }

  const categories = [...new Set(items.map((i) => i.category))]
  const shown = items.filter((i) => `${i.category} ${i.name}`.toLowerCase().includes(search.toLowerCase()))

  return (
    <>
      <form className="item" onSubmit={add}>
        <h2>Add an item</h2>
        <label>Category<input name="category" list="categories" required /></label>
        <datalist id="categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
        <label>Name<input name="name" required /></label>
        <label>Price ₹<input name="price" type="number" min="0" step="0.01" required /></label>
        <button className="primary">Add item</button>
      </form>

      <details className="item">
        <summary>Categories: photos and Coming Soon</summary>
        {categories.map((c) => (
          <div key={c}>
            <div className="actions row">
              <b>{c}{soon.includes(c) && ' (Coming Soon)'}</b>
            <button
              type="button"
              onClick={() =>
                run(
                  soon.includes(c)
                    ? supabase.from('coming_soon').delete().eq('category', c)
                    : supabase.from('coming_soon').insert({ category: c }),
                  'Updated',
                )
              }
            >
              {soon.includes(c) ? 'Make available' : 'Mark Coming Soon'}
            </button>
            </div>
            <PhotoControls
              path={photos[c]}
              label={c}
              onUpload={(file) => setPhoto(file, photos[c], (path) => supabase.from('category_images').upsert({ category: c, image_path: path }))}
              onDelete={() => deletePhoto(photos[c], supabase.from('category_images').delete().eq('category', c))}
            />
          </div>
        ))}
      </details>

      <label>Search<input value={search} onChange={(e) => setSearch(e.target.value)} /></label>
      <p className="toast" role="status">{message}</p>

      {shown.map((item) => (
        // the key changes after saving so the boxes show the stored values
        <form key={`${item.id}-${item.name}-${item.price}-${costs[item.id]}`} className="item" onSubmit={(e) => save(e, item)}>
          <small>{item.category}</small>
          <PhotoControls
            path={item.image_path}
            label={item.name}
            onUpload={(file) => setPhoto(file, item.image_path, (path) => supabase.from('menu_items').update({ image_path: path }).eq('id', item.id))}
            onDelete={() => deletePhoto(item.image_path, supabase.from('menu_items').update({ image_path: null }).eq('id', item.id))}
          />
          <label>Name<input name="name" defaultValue={item.name} required /></label>
          <label>Price ₹<input name="price" type="number" min="0" step="0.01" defaultValue={item.price} required /></label>
          <label>Cost ₹<input name="cost" type="number" min="0" step="0.01" defaultValue={costs[item.id] ?? ''} /></label>
          <div className="actions">
            <button className="primary">Save</button>
            <button type="button" onClick={() => run(supabase.from('menu_items').update({ is_sold_out: !item.is_sold_out }).eq('id', item.id), 'Updated')}>
              {item.is_sold_out ? 'Mark available' : 'Mark sold out'}
            </button>
            <button type="button" onClick={() => remove(item)}>Delete</button>
          </div>
          {item.is_sold_out && <b>Sold Out</b>}
        </form>
      ))}
    </>
  )
}
