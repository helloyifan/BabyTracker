import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { createClient } from '@supabase/supabase-js'
import './app.css'
import HouseholdOnboarding from './features/household/HouseholdOnboarding.jsx'
import HouseholdSettings from './features/household/HouseholdSettings.jsx'
import ManageBabies from './features/babies/ManageBabies.jsx'
import SaveCelebration from './features/celebration/SaveCelebration.jsx'
import RecentEvent from './features/recent-event/RecentEvent.jsx'
const Analytics = lazy(() => import('./Analytics.jsx'))

const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
const localDateTime = () => {
  const d = new Date()
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const methods = [
  { id: 'breastfeeding', title: 'Breastfeeding', description: 'Directly from the breast', icon: '♡' },
  { id: 'breast_milk_bottle', title: 'Bottle feeding', description: 'Breast milk in a bottle', icon: '◒' },
  { id: 'formula', title: 'Formula', description: 'Formula in a bottle', icon: '◒' },
]

export default function App() {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [babies, setBabies] = useState([])
  const [households, setHouseholds] = useState([])
  const [selected, setSelected] = useState('')
  const [page, setPage] = useState('home')
  const [celebration, setCelebration] = useState(null)
  const finishCelebration = useCallback(() => setCelebration(null), [])
  const [name, setName] = useState('')
  const [method, setMethod] = useState('')
  const [sides, setSides] = useState('')
  const [volume, setVolume] = useState(40)
  const [minutes, setMinutes] = useState('')
  const [pee, setPee] = useState('none')
  const [poo, setPoo] = useState('none')
  const [diaperNote, setDiaperNote] = useState('')
  const [emptyConfirmed, setEmptyConfirmed] = useState(false)
  const [eventKind, setEventKind] = useState('FEED')
  const [when, setWhen] = useState('now')
  const [earlier, setEarlier] = useState('')

  useEffect(() => {
    let mounted = true
    supabase.auth.getSession().then(({ data, error: err }) => {
      if (!mounted) return
      if (err) setError(err.message)
      setSession(data.session); setLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      if (mounted) { setSession(next); setLoading(false) }
    })
    return () => { mounted = false; data.subscription.unsubscribe() }
  }, [])

  const [refreshKey, setRefreshKey] = useState(0)
  useEffect(() => {
    if (!session) { setBabies([]); setHouseholds([]); setSelected(''); setPage('home'); return }
    let active = true
    async function load() {
      setLoading(true); setError('')
      const [householdResult, babyResult] = await Promise.all([
        supabase.from('households').select('id, name, join_code, created_at').order('created_at'),
        supabase.from('babies').select('id, name, household_id, created_at, archived_at').order('created_at'),
      ])
      if (!active) return
      const err = householdResult.error || babyResult.error
      if (err) { setError(err.message); setLoading(false); return }
      setHouseholds(householdResult.data); setBabies(babyResult.data)
      const saved = localStorage.getItem(`babytracker-selected-${session.user.id}`)
      const activeBabies = babyResult.data.filter(b => !b.archived_at)
      const initial = activeBabies.find(b => b.id === saved) || activeBabies[0]
      setSelected(initial?.id || '')
      setPage(householdResult.data.length ? (initial ? 'home' : 'create') : 'onboarding')
      setLoading(false)
    }
    load()
    return () => { active = false }
  }, [session?.user?.id, refreshKey])

  useEffect(() => {
    if (!session) return
    const checkMembership = async () => {
      const { data, error: err } = await supabase.from('household_members').select('household_id').eq('user_id', session.user.id)
      if (!err && !data.length && households.length) setRefreshKey(key => key + 1)
    }
    window.addEventListener('focus', checkMembership)
    const timer = setInterval(checkMembership, 15000)
    return () => { window.removeEventListener('focus', checkMembership); clearInterval(timer) }
  }, [session?.user?.id, households.length])
  const refreshHousehold = () => setRefreshKey(key => key + 1)

  const activeBabies = babies.filter(item => !item.archived_at)
  const baby = activeBabies.find(item => item.id === selected)
  function updateBaby(updated) {
    setBabies(items => items.map(item => item.id === updated.id ? updated : item))
    if (updated.archived_at && updated.id === selected) {
      const next = activeBabies.find(item => item.id !== updated.id)
      setSelected(next?.id || '')
      if (next) localStorage.setItem(`babytracker-selected-${session.user.id}`, next.id)
      else localStorage.removeItem(`babytracker-selected-${session.user.id}`)
    } else if (!updated.archived_at && !selected) {
      setSelected(updated.id)
      localStorage.setItem(`babytracker-selected-${session.user.id}`, updated.id)
    }
  }
  function chooseBaby(id) {
    setSelected(id); localStorage.setItem(`babytracker-selected-${session.user.id}`, id); setPage('home'); setError('')
  }
  async function createBaby(e) {
    e.preventDefault()
    if (!name.trim() || busy) return
    setBusy(true); setError('')
    const householdId = households[0]?.id
    if (!householdId) { setBusy(false); setPage('onboarding'); return }
    const { data, error: err } = await supabase.from('babies').insert({ household_id: householdId, name: name.trim() }).select('id, name, household_id').single()
    setBusy(false)
    if (err) { setError(err.message); return }
    setBabies(prev => [...prev, data]); setName(''); chooseBaby(data.id)
  }
  function beginEvent(kind) {
    setEventKind(kind); setWhen('now'); setEarlier(localDateTime()); setError(''); setPage('event-time')
    if (kind === 'DIAPER') { setPee('none'); setPoo('none'); setDiaperNote(''); setEmptyConfirmed(false) }
  }
  function eventTimestamp() {
    if (when === 'now') return new Date().toISOString()
    const chosen = new Date(earlier)
    if (!earlier || Number.isNaN(chosen.getTime()) || chosen.getTime() > Date.now()) {
      setError('Choose a valid date and time that is not in the future.'); setPage('event-time'); return null
    }
    return chosen.toISOString()
  }
  function startFeeding(id) {
    setMethod(id); setSides(''); setVolume(40); setMinutes(''); setError('')
    setPage(id === 'breastfeeding' ? 'sides' : 'volume')
  }
  async function saveFeed() {
    const time = Number(minutes)
    if (!minutes || !Number.isFinite(time) || time <= 0) { setError('Enter a duration greater than zero.'); return }
    if (!baby || busy) return
    const timestamp = eventTimestamp()
    if (!timestamp) return
    setBusy(true); setError('')
    const payload = { method, duration_minutes: time, ...(method === 'breastfeeding' ? { breasts: sides } : { amount_ml: volume }) }
    const { error: err } = await supabase.from('events').insert({ household_id: baby.household_id, baby_id: baby.id, event_type: 'FEED', occurred_at: timestamp, payload })
    setBusy(false)
    if (err) { setError(err.message); return }
    setCelebration('FEED'); setPage('saved')
  }
  async function saveDiaper() {
    if (!baby || busy) return
    if (!pee || !poo || (pee === 'none' && poo === 'none' && !emptyConfirmed)) { setError('Confirm the empty diaper change before saving.'); setPage('diaper'); return }
    const timestamp = eventTimestamp()
    if (!timestamp) return
    setBusy(true); setError('')
    const payload = { pee, poop: poo, ...(diaperNote.trim() ? { notes: diaperNote.trim() } : {}) }
    const { error: err } = await supabase.from('events').insert({ household_id: baby.household_id, baby_id: baby.id, event_type: 'DIAPER', occurred_at: timestamp, payload })
    setBusy(false)
    if (err) { setError(err.message); return }
    setCelebration('DIAPER'); setPage('diaper-saved')
  }
  const title = methods.find(m => m.id === method)?.title
  const back = (target) => <button className="back" type="button" onClick={() => { setError(''); setPage(target) }}>← Back</button>

  return <main className="app-shell"><div className="app-card">
    <header className="topbar"><span className="brand"><span className="brand-dot">●</span> babytracker</span>{session && baby && <button className="baby-picker" onClick={() => setPage('select')} aria-label={`Selected baby ${baby.name}. Change baby`}>{baby.name} <span>⌄</span></button>}</header>
    {loading ? <section className="center"><p>Getting things ready…</p></section> : !session ? <section className="center welcome">
      <div className="welcome-icon" aria-hidden="true">♡</div><div><span className="eyebrow">A little care, together</span><h1>Welcome to<br />BabyTracker</h1><p>From milk mustaches to diaper duty, keep track together.</p></div>
      <button className="primary google" onClick={async () => { setError(''); const { error: err } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: new URL(import.meta.env.BASE_URL, window.location.origin).href } }); if (err) setError(err.message) }}><span className="google-g">G</span> Continue with Google</button>
      <p className="privacy">A simple space for your family.</p>
    </section> : <>
      {page === 'onboarding' && <HouseholdOnboarding supabase={supabase} onChanged={refreshHousehold} />}
      {page === 'settings' && households[0] && <HouseholdSettings supabase={supabase} household={households[0]} userId={session.user.id} onChanged={refreshHousehold} onBack={() => setPage(baby ? 'home' : 'create')} onAddBaby={() => setPage('manage-babies')} />}
      {page === 'manage-babies' && <ManageBabies supabase={supabase} babies={babies} onChanged={updateBaby} onBack={() => setPage('settings')} onAdd={() => setPage('create')} />}
      {page === 'create' && <section className="content">{back('manage-babies')}<div><span className="eyebrow">Getting started</span><h1>Who are we caring for?</h1><p>Add a baby to start tracking feeds and diapers.</p></div><form onSubmit={createBaby} className="stack"><label htmlFor="baby-name">Baby’s name</label><input id="baby-name" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Riley" maxLength="100" required /><button className="primary" disabled={busy}>{busy ? 'Adding…' : 'Create baby'}</button></form></section>}
      {page === 'select' && <section className="content">{baby && back('home')}<div><span className="eyebrow">Your family</span><h1>Choose a baby</h1><p>Who are you tracking today?</p></div><div className="choices">{activeBabies.map(item => <button className="choice" key={item.id} onClick={() => chooseBaby(item.id)}><span className="choice-icon">♡</span><span><strong>{item.name}</strong><small>Household {households.findIndex(h => h.id === item.household_id) + 1}</small></span><span className="arrow">›</span></button>)}<button className="choice" onClick={() => setPage('create')}><span className="choice-icon">+</span><span><strong>Add a baby</strong></span><span className="arrow">›</span></button></div></section>}
      {page === 'home' && baby && <section className="content"><div><span className="eyebrow">A little moment to log</span><h1>What would you like to track?</h1><p>From feeds to changing-table feats, choose what happened.</p></div><div className="choices"><button className="choice" onClick={() => beginEvent('FEED')}><span className="choice-icon">◒</span><span><strong>Feeding</strong><small>Breast, breast milk, or formula</small></span><span className="arrow">›</span></button><button className="choice" onClick={() => beginEvent('DIAPER')}><span className="choice-icon">◡</span><span><strong>Diaper change</strong><small>Record what you saw</small></span><span className="arrow">›</span></button><button className="choice" onClick={() => setPage('analytics')}><span className="choice-icon">▤</span><span><strong>Analytics</strong><small>See feedings and diaper changes</small></span><span className="arrow">›</span></button></div></section>}
      {page === 'analytics' && baby && <Suspense fallback={<section className="center"><p>Loading analytics…</p></section>}><Analytics supabase={supabase} baby={baby} onBack={() => setPage('home')} /></Suspense>}
      {page === 'event-time' && <section className="content">{back('home')}<div><span className="eyebrow">{eventKind === 'FEED' ? 'Feeding' : 'Diaper change'} · {baby?.name}</span><h1>When did it happen?</h1><p>Choose now or an earlier time.</p></div>{baby && <RecentEvent supabase={supabase} babyId={baby.id} kind={eventKind} />}<fieldset className="when-options"><legend className="sr-label">When did it happen?</legend>{[['now', 'Now', 'Use the current time'], ['earlier', 'Earlier', 'Choose a date and time']].map(([value, label, description]) => <label className={`when-choice ${when === value ? 'is-selected' : ''}`} key={value}><input type="radio" name="event-time" value={value} checked={when === value} onChange={() => { setWhen(value); setError('') }} /><span><strong>{label}</strong><small>{description}</small></span></label>)}</fieldset>{when === 'earlier' && <label className="when-date">Date and time<input type="datetime-local" value={earlier} max={localDateTime()} onChange={e => { setEarlier(e.target.value); setError('') }} /></label>}<button className="primary" onClick={() => { if (!eventTimestamp()) return; setError(''); setPage(eventKind === 'FEED' ? 'method' : 'diaper') }}>Continue</button></section>}
      {page === 'method' && <section className="content">{back('event-time')}<div><span className="eyebrow">Feeding · {baby?.name}</span><h1>How did baby feed?</h1><p>Every milk delivery has a story. Choose how baby fed.</p></div>{baby && <RecentEvent supabase={supabase} babyId={baby.id} kind="FEED" />}<div className="choices">{methods.map(m => <button className="choice" key={m.id} onClick={() => startFeeding(m.id)}><span className="choice-icon">{m.icon}</span><span><strong>{m.title}</strong><small>{m.description}</small></span><span className="arrow">›</span></button>)}</div></section>}
      {page === 'sides' && <section className="content">{back('method')}<div><span className="eyebrow">Breastfeeding · {baby?.name}</span><h1>One breast or both?</h1><p>Choose what worked for this feed.</p></div><div className="choices">{[['one','One breast'],['both','Both breasts']].map(([id,label]) => <button className="choice" key={id} onClick={() => { setSides(id); setPage('duration') }}><span><strong>{label}</strong></span><span className="arrow">›</span></button>)}</div></section>}
      {page === 'volume' && <section className="content">{back('method')}<div><span className="eyebrow">{title} · {baby?.name}</span><h1>How much did baby drink?</h1><p>Slide to choose the amount.</p></div><div className="volume"><div className="volume-value">{volume} <span>mL</span></div><input aria-label="Feeding volume in millilitres" type="range" min="0" max="100" step="5" value={volume} onChange={e => setVolume(Number(e.target.value))} /><div className="range-labels"><span>0 mL</span><span>100 mL</span></div></div><button className="primary" onClick={() => { if (volume <= 0) return setError('Choose an amount greater than zero.'); setError(''); setPage('duration') }}>Continue</button></section>}
      {page === 'duration' && <section className="content">{back(method === 'breastfeeding' ? 'sides' : 'volume')}<div><span className="eyebrow">{title} · {baby?.name}</span><h1>How long was the feed?</h1><p>Pick a time or enter your own.</p></div><div className="time-grid">{[5,10,15,20,30].map(n => <button key={n} className={`time-option ${Number(minutes) === n ? 'selected' : ''}`} aria-pressed={Number(minutes) === n} onClick={() => { setMinutes(String(n)); setError('') }}>{n} min</button>)}</div><label className="manual-label" htmlFor="minutes">Or enter minutes</label><input id="minutes" type="number" min="1" step="1" inputMode="numeric" value={minutes} onChange={e => { setMinutes(e.target.value); setError('') }} placeholder="Minutes" /><button className="primary" onClick={saveFeed} disabled={busy}>{busy ? 'Saving…' : 'Save feeding'}</button></section>}
      {page === 'saved' && <section className="center"><div className="welcome-icon">✓</div><div><span className="eyebrow">Another feed in the books</span><h1 role="status">Feed logged</h1><p>{title}{method !== 'breastfeeding' ? ` · ${volume} mL` : ''} · {minutes} minutes</p></div><button className="primary" onClick={() => setPage('home')}>Back to home</button></section>}
      {page === 'diaper' && <section className="content">{back('event-time')}<div><span className="eyebrow">Diaper change · {baby?.name}</span><h1>How was the diaper?</h1><p>Time for the scoop: choose an amount for each.</p></div>{baby && <RecentEvent supabase={supabase} babyId={baby.id} kind="DIAPER" />}{[['Pee', pee, setPee], ['Poo', poo, setPoo]].map(([label, value, select]) => <fieldset className="diaper-group" key={label}><legend>{label}</legend><div className="diaper-grid">{['none', 'little', 'medium', 'large'].map(amount => <button type="button" key={amount} className={`time-option ${value === amount ? 'selected' : ''}`} aria-pressed={value === amount} onClick={() => { select(amount); setError('') }}>{amount[0].toUpperCase() + amount.slice(1)}</button>)}</div></fieldset>)}<button className="primary" onClick={() => { if (!pee || !poo) return setError('Choose an amount for pee and poo.'); setError(''); if (pee === 'none' && poo === 'none') { setPage('diaper-empty'); return } setEmptyConfirmed(false); setPage('diaper-note') }}>Continue</button></section>}
      {page === 'diaper-empty' && <section className="content">{back('diaper')}<div><span className="eyebrow">Diaper change · {baby?.name}</span><h1>Log an empty diaper?</h1><p>Both pee and poo are set to None. You can still record a diaper change if that’s what you saw.</p></div><button className="primary" onClick={() => { setEmptyConfirmed(true); setError(''); setPage('diaper-note') }}>Yes, log empty diaper</button><button className="back" onClick={() => { setEmptyConfirmed(false); setPage('diaper') }}>Go back and change amounts</button></section>}
      {page === 'diaper-note' && <section className="content">{back('diaper')}<div><span className="eyebrow">Diaper change · {baby?.name}</span><h1>Anything else to add?</h1><p>A short note is optional.</p></div><label className="manual-label" htmlFor="diaper-note">Comment</label><textarea id="diaper-note" value={diaperNote} onChange={e => setDiaperNote(e.target.value)} maxLength={500} placeholder="Add a note…" rows={4} /><button className="primary" onClick={saveDiaper} disabled={busy}>{busy ? 'Saving…' : 'Save diaper change'}</button></section>}
      {page === 'diaper-saved' && <section className="center"><div className="welcome-icon">✓</div><div><span className="eyebrow">Diaper duty, documented</span><h1 role="status">Diaper change logged</h1><p>Pee: {pee} · Poo: {poo}</p></div><button className="primary" onClick={() => setPage('home')}>Back to home</button></section>}
      <footer>{households.length > 0 && page !== 'settings' && <button className="signout settings-link" onClick={() => { setError(''); setPage('settings') }}>Household settings</button>}<button className="signout" onClick={async () => { const { error: err } = await supabase.auth.signOut(); if (err) setError(err.message) }}>Sign out</button></footer>
    </>}
    {error && <p className="error" role="alert">{error}</p>}
    {celebration && <SaveCelebration kind={celebration} onComplete={finishCelebration} />}
  </div></main>
}
