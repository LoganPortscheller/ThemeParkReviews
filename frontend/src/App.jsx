import { useEffect, useState } from 'react'
import './App.css'

const configs = {
  parks: {
    label: 'Parks', singular: 'park', id: 'park_id', endpoint: '/api/parks',
    fields: [{ name: 'name', label: 'Park name', type: 'text' }, { name: 'address', label: 'Address', type: 'text' }],
  },
  rides: {
    label: 'Rides', singular: 'ride', id: 'ride_id', endpoint: '/api/rides',
    fields: [{ name: 'name', label: 'Ride name', type: 'text' }, { name: 'park_id', label: 'Park', type: 'select', options: 'parks' }],
  },
  users: {
    label: 'Users', singular: 'user', id: 'user_id', endpoint: '/api/users',
    fields: [{ name: 'username', label: 'Username', type: 'text' }],
  },
  reviews: {
    label: 'Reviews', singular: 'review', id: 'review_id', endpoint: '/api/reviews',
    fields: [
      { name: 'rating', label: 'Rating (1-5)', type: 'number' },
      { name: 'comment', label: 'Comment', type: 'textarea' },
      { name: 'user_id', label: 'User', type: 'select', options: 'users' },
      { name: 'ride_id', label: 'Ride', type: 'select', options: 'rides' },
    ],
  },
}

const optionIds = { parks: 'park_id', users: 'user_id', rides: 'ride_id' }
const emptyForms = {
  parks: { name: '', address: '' },
  rides: { name: '', park_id: '' },
  users: { username: '' },
  reviews: { rating: '', comment: '', user_id: '', ride_id: '' },
}

function App() {
  const [active, setActive] = useState('rides')
  const [data, setData] = useState({ parks: [], rides: [], users: [], reviews: [] })
  const [form, setForm] = useState(emptyForms.rides)
  const [editingId, setEditingId] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const config = configs[active]
  const rows = data[active]

  useEffect(() => {
    Promise.all(Object.entries({ parks: '/api/parks', rides: '/api/rides', users: '/api/users', reviews: '/api/reviews' }).map(async ([key, url]) => {
      const response = await fetch(url)
      if (!response.ok) throw new Error(`Unable to load ${key}.`)
      return [key, await response.json()]
    })).then((entries) => setData(Object.fromEntries(entries))).catch((requestError) => setError(requestError.message)).finally(() => setLoading(false))
  }, [])

  function resetForm(table = active) {
    setEditingId(null)
    setForm({ ...emptyForms[table] })
  }
  function editRow(row) {
    setEditingId(row[config.id])
    setForm(Object.fromEntries(config.fields.map((field) => [field.name, row[field.name]])))
    setError('')
  }
  async function submit(event) {
    event.preventDefault()
    setError('')
    const url = editingId ? `${config.endpoint}/${editingId}` : config.endpoint
    const payload = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, ['park_id', 'user_id', 'ride_id', 'rating'].includes(key) ? Number(value) : value]))
    try {
      const response = await fetch(url, { method: editingId ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      const result = response.status === 204 ? null : await response.json()
      if (!response.ok) throw new Error(result.error || `Unable to save ${config.singular}.`)
        setData({ ...data, [active]: editingId ? rows.map((row) => row[config.id] === editingId ? result : row) : [...rows, result] })
      resetForm()
    } catch (requestError) { setError(requestError.message) }
  }
  async function deleteRow(row) {
    if (!window.confirm(`Delete this ${config.singular}?`)) return
    try {
      const response = await fetch(`${config.endpoint}/${row[config.id]}`, { method: 'DELETE' })
      const result = response.status === 204 ? null : await response.json()
      if (!response.ok) throw new Error(result.error || `Unable to delete ${config.singular}.`)
        setData({ ...data, [active]: rows.filter((item) => item[config.id] !== row[config.id]) })
      if (editingId === row[config.id]) resetForm()
    } catch (requestError) { setError(requestError.message) }
  }

  return <main className="app-shell">
    <header className="hero-banner">
      <p className="eyebrow">COASTER DATABASE</p>
      <h1>Manage your data</h1>
      <p className="subtitle">Add, update, and remove parks, rides, users, and reviews.</p>
    </header>
    <nav className="tabs" aria-label="Tables">{Object.entries(configs).map(([key, item]) => <button className={active === key ? 'tab active' : 'tab'} key={key} onClick={() => { setActive(key); resetForm(key); setError('') }}>{item.label}</button>)}</nav>
    <section className="content-grid">
      <form className="park-form" onSubmit={submit}>
        <div className="form-heading"><div><p className="eyebrow">{editingId ? `EDIT ${config.label.toUpperCase()}` : `NEW ${config.singular.toUpperCase()}`}</p><h2>{editingId ? `Update ${config.singular}` : `Add a ${config.singular}`}</h2></div><span className="form-number">{editingId ? `#${editingId}` : '+'}</span></div>
        {config.fields.map((field) => <label key={field.name}>{field.label}
          {field.type === 'select' ? <select name={field.name} value={form[field.name]} onChange={(event) => setForm({ ...form, [field.name]: event.target.value })} required><option value="">Select {field.label.toLowerCase()}</option>{data[field.options].map((option) => <option key={option[optionIds[field.options]]} value={option[optionIds[field.options]]}>{option.name || option.username}</option>)}</select>
            : field.type === 'textarea' ? <textarea name={field.name} value={form[field.name]} onChange={(event) => setForm({ ...form, [field.name]: event.target.value })} required />
              : <input name={field.name} type={field.type} min={field.type === 'number' ? 1 : undefined} max={field.type === 'number' ? 5 : undefined} value={form[field.name]} onChange={(event) => setForm({ ...form, [field.name]: event.target.value })} required />}
        </label>)}
        <div className="form-actions"><button className="primary-button" type="submit">{editingId ? 'Save changes' : `Add ${config.singular}`}</button>{editingId && <button className="text-button" type="button" onClick={resetForm}>Cancel</button>}</div>
        {error && <p className="error-message" role="alert">{error}</p>}
      </form>
      <section className="parks-panel"><div className="panel-heading"><div><p className="eyebrow">{config.label.toUpperCase()}</p><h2>Saved {config.label.toLowerCase()}</h2></div><span className="count-badge">{rows.length}</span></div>
        {loading ? <p className="empty-state">Loading data...</p> : rows.length === 0 ? <p className="empty-state">No {config.label.toLowerCase()} yet.</p> : <div className="park-list">{rows.map((row) => <article className="park-row" key={row[config.id]}><div className="park-index">{String(row[config.id]).padStart(2, '0')}</div><div className="park-details"><h3>{active === 'reviews' ? `${row.rating}/5 — ${row.ride_name}` : active === 'rides' ? row.name : row.name || row.username}</h3><p>{active === 'reviews' ? `${row.username}: ${row.comment}` : active === 'rides' ? row.park_name : active === 'parks' ? row.address : 'Registered coaster enthusiast'}</p></div><div className="row-actions"><button className="icon-button" type="button" onClick={() => editRow(row)}>Edit</button><button className="icon-button delete-button" type="button" onClick={() => deleteRow(row)}>Delete</button></div></article>)}</div>}
      </section>
    </section>
  </main>
}

export default App
