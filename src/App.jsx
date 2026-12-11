import { useEffect, useState } from 'react'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)

export default function App() {
  const [session, setSession] = useState(null)
  const [households, setHouseholds] = useState([])
  const [household, setHousehold] = useState('')
  const [babies, setBabies] = useState([])
  const [baby, setBaby] = useState('')
  const [babyName, setBabyName] = useState('')
  const [amount, setAmount] = useState('')
  const [events, setEvents] = useState([])
  const [message, setMessage] = useState('')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [])

  async function loadHouseholds() {
    const { data, error } = await supabase.from('households').select('id, created_at').order('created_at')
    if (error) return setMessage(error.message)
    setHouseholds(data)
    setHousehold(current => data.some(item => item.id === current) ? current : (data[0]?.id || ''))
  }

  useEffect(() => {
    if (session) loadHouseholds()
    else { setHouseholds([]); setHousehold(''); setEvents([]) }
  }, [session?.user?.id])

  useEffect(() => {
    setBabies([]); setBaby(''); setEvents([])
    if (!household) return
    let active = true
    supabase.from('babies').select('id, name').eq('household_id', household).order('created_at').then(({ data, error }) => {
      if (!active) return
      if (error) return setMessage(error.message)
      setBabies(data); setBaby(data[0]?.id || '')
    })
    return () => { active = false }
  }, [household])

  async function createHousehold() {
    const { error } = await supabase.rpc('create_household')
    if (error) return setMessage(error.message)
    setMessage('Household created.'); await loadHouseholds()
  }

  async function createBaby(event) {
    event.preventDefault()
    const name = babyName.trim()
    if (!name) return
    const { data, error } = await supabase.from('babies').insert({ household_id: household, name: name.trim() }).select('id, name').single()
    if (error) return setMessage(error.message)
    setBabies(current => [...current, data]); setBaby(data.id); setBabyName(''); setMessage('Test baby created.')
  }

  async function loadEvents() {
    const { data, error } = await supabase.from('events').select('id, baby_id, occurred_at, payload').eq('household_id', household).order('occurred_at', { ascending: false }).limit(20)
    if (error) return setMessage(error.message)
    setEvents(data); setMessage(`Fetched ${data.length} event(s).`)
  }

  async function addEvent(event) {
    event.preventDefault()
    const ml = Number(amount)
    if (!amount || !Number.isFinite(ml) || ml <= 0) return setMessage('Enter an amount greater than zero.')
    const { error } = await supabase.from('events').insert({ household_id: household, baby_id: baby, event_type: 'FEED', occurred_at: new Date().toISOString(), payload: { amount_ml: ml, test: true } })
    if (error) return setMessage(error.message)
    setAmount(''); await loadEvents(); setMessage('Test feeding saved and results refreshed.')
  }

  return <main>
    <h1>BabyTracker</h1>
    <h2>Supabase test</h2>
    <p>This test writes to the live BabyTracker database. Use test data only.</p>
    {session ? <>
      <p>Signed in as {session.user.email} <button onClick={() => supabase.auth.signOut()}>Sign out</button></p>
      <div>
        <label>Household: <select value={household} onChange={e => setHousehold(e.target.value)}>
          {!households.length && <option value="">No household yet</option>}
          {households.map((h, i) => <option key={h.id} value={h.id}>Household {i + 1} ({h.id.slice(0, 8)})</option>)}
        </select></label>{' '}
        <button onClick={createHousehold}>Create test household</button>
      </div>
      {household && <>
        <p><label>Baby: <select value={baby} onChange={e => setBaby(e.target.value)}>
          {!babies.length && <option value="">No baby yet</option>}
          {babies.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select></label></p>
        <form onSubmit={createBaby}>
          <label>Test baby name: <input value={babyName} onChange={e => setBabyName(e.target.value)} required /></label>{' '}
          <button type="submit">Add test baby</button>
        </form>
        <form onSubmit={addEvent}>
          <label>Test feed amount (mL): <input type="number" min="1" value={amount} onChange={e => setAmount(e.target.value)} required /></label>{' '}
          <button disabled={!baby}>Save test feeding</button>
        </form>
        <h3>Events from Supabase</h3>
        <button onClick={loadEvents}>Fetch events</button>
        <ul>{events.map(item => <li key={item.id}>{new Date(item.occurred_at).toLocaleString()} — {item.payload.amount_ml ?? '—'} mL {item.payload.test ? '(test)' : ''}</li>)}</ul>
      </>}
    </> : <button onClick={async () => {
      const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: new URL(import.meta.env.BASE_URL, window.location.origin).href } })
      if (error) setMessage(error.message)
    }}>Sign in with Google</button>}
    {message && <p role="status">{message}</p>}
  </main>
}
