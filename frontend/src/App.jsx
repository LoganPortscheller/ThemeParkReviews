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
  const [filters, setFilters] = useState({})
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
  function getParkAverage(parkId) {
    const rideIds = data.rides.filter((ride) => ride.park_id === parkId).map((ride) => ride.ride_id)
    const ratings = data.reviews.filter((review) => rideIds.includes(review.ride_id)).map((review) => review.rating)
    return ratings.length ? ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length : null
  }
  function filteredRows() {
    const filter = filters[active] || {}
    return rows.filter((row) => {
      const search = (filter.search || '').toLowerCase()
      if (search && ![row.name, row.address, row.username, row.comment, row.park_name, row.ride_name].some((value) => String(value || '').toLowerCase().includes(search))) return false
      if (active === 'parks' && filter.minRating && (getParkAverage(row.park_id) || 0) < Number(filter.minRating)) return false
      if (active === 'rides' && filter.parkId && row.park_id !== Number(filter.parkId)) return false
      if (active === 'reviews') {
        if (filter.minRating && row.rating < Number(filter.minRating)) return false
        if (filter.userId && row.user_id !== Number(filter.userId)) return false
        if (filter.rideId && row.ride_id !== Number(filter.rideId)) return false
      }
      return true
    })
  }
  function setFilter(name, value) {
    setFilters({ ...filters, [active]: { ...(filters[active] || {}), [name]: value } })
  }
  function editRow(row) {
    setEditingId(row[config.id])
    setForm(Object.fromEntries(config.fields.map((field) => [field.name, row[field.name]])))
    setError('')
  }
  async function responseData(response) {
    const text = await response.text()
    if (!text) return null
    try {
      return JSON.parse(text)
    } catch {
      return { error: `Request failed with status ${response.status}.` }
    }
  }
  async function submit(event) {
    event.preventDefault()
    setError('')
    const url = editingId ? `${config.endpoint}/${editingId}` : config.endpoint
    const payload = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, ['park_id', 'user_id', 'ride_id', 'rating'].includes(key) ? Number(value) : value]))
    try {
      const response = await fetch(url, { method: editingId ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      const result = await responseData(response)
      if (!response.ok) throw new Error(result?.error || `Unable to save ${config.singular}.`)
        setData({ ...data, [active]: editingId ? rows.map((row) => row[config.id] === editingId ? result : row) : [...rows, result] })
      resetForm()
    } catch (requestError) { setError(requestError.message) }
  }
  async function deleteRow(row) {
    if (!window.confirm(`Delete this ${config.singular}?`)) return
    try {
      const response = await fetch(`${config.endpoint}/${row[config.id]}`, { method: 'DELETE' })
      const result = await responseData(response)
      if (!response.ok) throw new Error(result?.error || `Unable to delete ${config.singular}.`)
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
      <section className="parks-panel">
        <div className="panel-heading"><div><p className="eyebrow">{config.label.toUpperCase()}</p><h2>Saved {config.label.toLowerCase()}</h2></div><span className="count-badge">{filteredRows().length}/{rows.length}</span></div>
        <div className="filter-bar">
          <input aria-label="Search" placeholder={`Search ${config.label.toLowerCase()}...`} value={filters[active]?.search || ''} onChange={(event) => setFilter('search', event.target.value)} />
          {active === 'parks' && <input aria-label="Minimum average rating" type="number" min="1" max="5" step=".1" placeholder="Min average rating" value={filters.parks?.minRating || ''} onChange={(event) => setFilter('minRating', event.target.value)} />}
          {active === 'rides' && <select aria-label="Filter by park" value={filters.rides?.parkId || ''} onChange={(event) => setFilter('parkId', event.target.value)}><option value="">All parks</option>{data.parks.map((park) => <option key={park.park_id} value={park.park_id}>{park.name}</option>)}</select>}
          {active === 'reviews' && <><input aria-label="Minimum review rating" type="number" min="1" max="5" placeholder="Min rating" value={filters.reviews?.minRating || ''} onChange={(event) => setFilter('minRating', event.target.value)} /><select aria-label="Filter by user" value={filters.reviews?.userId || ''} onChange={(event) => setFilter('userId', event.target.value)}><option value="">All users</option>{data.users.map((user) => <option key={user.user_id} value={user.user_id}>{user.username}</option>)}</select><select aria-label="Filter by ride" value={filters.reviews?.rideId || ''} onChange={(event) => setFilter('rideId', event.target.value)}><option value="">All rides</option>{data.rides.map((ride) => <option key={ride.ride_id} value={ride.ride_id}>{ride.name}</option>)}</select></>}
          {Object.values(filters[active] || {}).some(Boolean) && <button className="text-button" type="button" onClick={() => setFilters({ ...filters, [active]: {} })}>Clear filters</button>}
        </div>
        {loading ? <p className="empty-state">Loading data...</p> : filteredRows().length === 0 ? <p className="empty-state">No {config.label.toLowerCase()} match the current filters.</p> : <div className="park-list">{filteredRows().map((row) => <article className="park-row" key={row[config.id]}><div className="park-index">{String(row[config.id]).padStart(2, '0')}</div><div className="park-details"><h3>{active === 'reviews' ? `${row.rating}/5 — ${row.ride_name}` : active === 'rides' ? row.name : row.name || row.username}</h3><p>{active === 'reviews' ? `${row.username}: ${row.comment}` : active === 'rides' ? row.park_name : active === 'parks' ? `${row.address} · Average rating: ${getParkAverage(row.park_id)?.toFixed(1) || 'No reviews'}` : 'Registered coaster enthusiast'}</p></div><div className="row-actions"><button className="icon-button" type="button" onClick={() => editRow(row)}>Edit</button><button className="icon-button delete-button" type="button" onClick={() => deleteRow(row)}>Delete</button></div></article>)}</div>}
      </section>
    </section>
  </main>
}

export default App
