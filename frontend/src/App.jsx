import { useEffect, useState } from 'react'
import './App.css'

const emptyForm = { name: '', address: '' }

function App() {
  const [parks, setParks] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  async function loadParks() {
    try {
      const response = await fetch('/api/parks')
      if (!response.ok) throw new Error('Unable to load parks.')
      setParks(await response.json())
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadParks()
  }, [])

  function handleChange(event) {
    setForm({ ...form, [event.target.name]: event.target.value })
  }

  function startEditing(park) {
    setEditingId(park.park_id)
    setForm({ name: park.name, address: park.address })
    setError('')
  }

  function resetForm() {
    setEditingId(null)
    setForm(emptyForm)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    const url = editingId ? `/api/parks/${editingId}` : '/api/parks'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to save park.')

      if (editingId) {
        setParks(parks.map((park) => (park.park_id === editingId ? data : park)))
      } else {
        setParks([...parks, data])
      }
      resetForm()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function handleDelete(park) {
    if (!window.confirm(`Delete ${park.name}?`)) return
    setError('')
    try {
      const response = await fetch(`/api/parks/${park.park_id}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('Unable to delete park.')
      setParks(parks.filter((item) => item.park_id !== park.park_id))
      if (editingId === park.park_id) resetForm()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  return (
    <main className="app-shell">
      <header className="hero-banner">
        <p className="eyebrow">COASTER DATABASE</p>
        <h1>Park directory</h1>
        <p className="subtitle">Keep every destination in your ride database up to date.</p>
      </header>

      <section className="content-grid">
        <form className="park-form" onSubmit={handleSubmit}>
          <div className="form-heading">
            <div>
              <p className="eyebrow">{editingId ? 'EDIT PARK' : 'NEW ENTRY'}</p>
              <h2>{editingId ? 'Update park' : 'Add a park'}</h2>
            </div>
            <span className="form-number">{editingId ? `#${editingId}` : '+'}</span>
          </div>
          <label>
            Park name
            <input name="name" value={form.name} onChange={handleChange} placeholder="e.g. Cedar Point" required />
          </label>
          <label>
            Address
            <input name="address" value={form.address} onChange={handleChange} placeholder="e.g. Sandusky, OH" required />
          </label>
          <div className="form-actions">
            <button className="primary-button" type="submit">{editingId ? 'Save changes' : 'Add park'}</button>
            {editingId && <button className="text-button" type="button" onClick={resetForm}>Cancel</button>}
          </div>
          {error && <p className="error-message" role="alert">{error}</p>}
        </form>

        <section className="parks-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">PARKS</p>
              <h2>Saved destinations</h2>
            </div>
            <span className="count-badge">{parks.length}</span>
          </div>
          {isLoading ? <p className="empty-state">Loading parks...</p> : parks.length === 0 ? (
            <p className="empty-state">No parks yet. Add your first destination.</p>
          ) : (
            <div className="park-list">
              {parks.map((park) => (
                <article className="park-row" key={park.park_id}>
                  <div className="park-index">{String(park.park_id).padStart(2, '0')}</div>
                  <div className="park-details">
                    <h3>{park.name}</h3>
                    <p>{park.address}</p>
                  </div>
                  <div className="row-actions">
                    <button className="icon-button" type="button" onClick={() => startEditing(park)}>Edit</button>
                    <button className="icon-button delete-button" type="button" onClick={() => handleDelete(park)}>Delete</button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </section>
    </main>
  )
}

export default App
