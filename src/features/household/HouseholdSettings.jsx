import { useEffect, useState } from 'react'
import { callHousehold } from './api'

export default function HouseholdSettings({ supabase, household, userId, onChanged, onBack, onAddBaby }) {
  const [name, setName] = useState(household.name)
  const [members, setMembers] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  async function loadMembers() { setMembers(await callHousehold(supabase, 'list_household_members')) }
  useEffect(() => { loadMembers().catch(err => setError(err.message)) }, [household.id])
  async function run(action, args = {}, refresh = true) {
    setBusy(true); setError(''); setNotice('')
    try { await callHousehold(supabase, action, args); if (refresh) await onChanged(); else await loadMembers() }
    catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  return <section className="content household-settings"><button className="back" onClick={onBack}>← Back</button><div><span className="eyebrow">Your family</span><h1>Household settings</h1></div>
    <form className="stack" onSubmit={e => { e.preventDefault(); run('rename_household', { new_name: name }) }}><label htmlFor="household-name">Household name</label><input id="household-name" value={name} maxLength={100} required onChange={e => setName(e.target.value)} /><button className="choice" disabled={busy}>Save name</button></form>
    <div className="stack"><strong>Join code</strong><p>Share this code with someone you want to join your household.</p><div className="code-row"><strong>{household.join_code}</strong><button className="back" onClick={async () => { try { await navigator.clipboard.writeText(household.join_code); setNotice('Code copied.') } catch { setError('Could not copy the code. Please copy it manually.') } }}>Copy</button></div><button className="choice" disabled={busy} onClick={() => { if (window.confirm('Generate a new code? The old code will stop working immediately.')) run('rotate_household_code') }}>Regenerate code</button></div>
    <div className="stack"><strong>Members</strong>{members.map(member => <div className="member-row" key={member.user_id}><span>{member.display_name}{member.user_id === userId ? ' (you)' : ''}</span>{member.user_id !== userId && <button className="back" disabled={busy} onClick={() => { if (window.confirm(`Remove ${member.display_name} from this household? They can rejoin with a valid code.`)) run('remove_household_member', { member_id: member.user_id }, false) }}>Remove</button>}</div>)}</div>
    <button className="choice" onClick={onAddBaby}>Manage babies <span className="arrow">›</span></button><button className="choice" disabled={busy} onClick={() => { if (window.confirm('Leave this household? Your existing data will stay in the household.')) run('remove_household_member', { member_id: userId }) }}>Leave household</button>
    {notice && <p role="status">{notice}</p>}{error && <p className="error" role="alert">{error}</p>}
  </section>
}
