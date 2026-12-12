import { useState } from 'react'

export default function ManageBabies({ supabase, babies, onChanged, onBack, onAdd }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function setArchived(baby, archived) {
    if (archived && !window.confirm(`Archive ${baby.name}? Their history will be kept, and you can restore them later.`)) return
    setBusy(true); setError('')
    const { data, error: err } = await supabase.from('babies').update({ archived_at: archived ? new Date().toISOString() : null }).eq('id', baby.id).select('id, name, household_id, created_at, archived_at').maybeSingle()
    setBusy(false)
    if (err || !data) { setError(err?.message || 'Baby is no longer available.'); return }
    onChanged(data)
  }
  const active = babies.filter(b => !b.archived_at)
  const archived = babies.filter(b => b.archived_at)
  return <section className="content household-settings"><button className="back" onClick={onBack}>← Back</button><div><span className="eyebrow">Your family</span><h1>Manage babies</h1><p>Archived babies are hidden from the picker. Their history stays safe.</p></div>
    <div className="stack"><strong>Active</strong>{active.length ? active.map(b => <div className="member-row" key={b.id}><span>{b.name}</span><button className="back" disabled={busy} onClick={() => setArchived(b, true)}>Archive</button></div>) : <p>No active babies.</p>}</div>
    {archived.length > 0 && <div className="stack"><strong>Archived</strong>{archived.map(b => <div className="member-row" key={b.id}><span>{b.name}</span><button className="back" disabled={busy} onClick={() => setArchived(b, false)}>Restore</button></div>)}</div>}
    <button className="choice" onClick={onAdd}>Add a baby <span className="arrow">›</span></button>{error && <p className="error" role="alert">{error}</p>}
  </section>
}
