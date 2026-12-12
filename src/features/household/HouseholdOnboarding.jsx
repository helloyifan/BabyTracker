import { useState } from 'react'
import { callHousehold, joinMessages } from './api'

export default function HouseholdOnboarding({ supabase, onChanged }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(action) {
    setBusy(true); setError('')
    try {
      const result = await callHousehold(supabase, action, action === 'join_household' ? { code } : {})
      if (action === 'join_household' && result !== 'joined') setError(joinMessages[result] || 'Unable to join household.')
      else await onChanged()
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  return <section className="content"><div><span className="eyebrow">Getting started</span><h1>Your household</h1><p>Create a household or join one with a code. You can add a baby whenever you’re ready.</p></div>
    <button className="primary" disabled={busy} onClick={() => run('create_household')}>Create household</button>
    <form className="stack" onSubmit={e => { e.preventDefault(); run('join_household') }}><label htmlFor="join-code">Join code</label><input id="join-code" autoComplete="off" maxLength={4} value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="4-character code" required pattern="[A-Za-z0-9]{4}" /><button className="choice" disabled={busy}>Join household <span className="arrow">›</span></button></form>
    {error && <p className="error" role="alert">{error}</p>}
  </section>
}
