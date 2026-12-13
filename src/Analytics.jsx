import { useEffect, useMemo, useState } from 'react'
import FeedingTrends from './FeedingTrends.jsx'
import { flexRender, getCoreRowModel, useReactTable } from '@tanstack/react-table'

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const methodLabel = { breastfeeding: 'Breastfeeding', breast_milk_bottle: 'Breast milk bottle', formula: 'Formula', bottle: 'Bottle' }
const display = value => value == null || value === '' ? '—' : String(value)
const time = value => new Date(value).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const feedingColumns = [
  { header: 'Time', accessorKey: 'occurred_at', cell: info => time(info.getValue()) },
  { header: 'Method', accessorFn: row => methodLabel[row.payload?.method] || row.payload?.method || 'Not recorded' },
  { header: 'Volume', accessorFn: row => row.payload?.amount_ml, cell: info => info.getValue() == null ? '—' : `${info.getValue()} mL` },
  { header: 'Duration', accessorFn: row => row.payload?.duration_minutes, cell: info => info.getValue() == null ? '—' : `${info.getValue()} min` },
]
const diaperColumns = [
  { header: 'Time', accessorKey: 'occurred_at', cell: info => time(info.getValue()) },
  { header: 'Pee', accessorFn: row => row.payload?.pee, cell: info => display(info.getValue()) },
  { header: 'Poo', accessorFn: row => row.payload?.poop, cell: info => display(info.getValue()) },
  { header: 'Note', accessorFn: row => row.payload?.notes, cell: info => display(info.getValue()) },
]

function DayRecords({ supabase, baby, date, tab }) {
  const [rows, setRows] = useState([])
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [working, setWorking] = useState(false)
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    if (!baby || !date) return
    let active = true
    async function load() {
      setRows([]); setStatus('loading'); setError(''); setEditing(null); setDeleting(null); setActionError('')
      const [year, month, day] = date.split('-').map(Number)
      const start = new Date(year, month - 1, day)
      const end = new Date(year, month - 1, day + 1)
      const all = []
      const size = 500
      for (let offset = 0; ; offset += size) {
        const { data, error: err } = await supabase.from('events').select('id, occurred_at, payload').eq('household_id', baby.household_id).eq('baby_id', baby.id).eq('event_type', tab).gte('occurred_at', start.toISOString()).lt('occurred_at', end.toISOString()).order('occurred_at', { ascending: false }).order('id', { ascending: false }).range(offset, offset + size - 1)
        if (!active) return
        if (err) { setError(err.message); setStatus('error'); return }
        all.push(...data)
        if (data.length < size) break
      }
      setRows(all); setStatus('ready')
    }
    load()
    return () => { active = false }
  }, [supabase, baby?.id, baby?.household_id, date, tab])

  function beginEdit(row) {
    const p = row.payload || {}
    const d = new Date(row.occurred_at)
    setDeleting(null); setActionError('')
    setEditing({ row, time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, method: p.method || '', amount: p.amount_ml == null ? '' : String(p.amount_ml), duration: p.duration_minutes == null ? '' : String(p.duration_minutes), pee: p.pee || '', poop: p.poop || '', notes: p.notes || '' })
  }
  function editField(key, value) { setEditing(current => ({ ...current, [key]: value })); setActionError('') }
  async function saveEdit(e) {
    e.preventDefault()
    if (!editing || working) return
    const { row, method, amount, duration, pee, poop, notes } = editing
    const validInteger = value => value === '' || (/^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) > 0)
    if (!validInteger(amount) || !validInteger(duration)) return setActionError('Volume and duration must be positive whole numbers, or left blank.')
    if (tab === 'DIAPER' && (!pee || !poop || (pee === 'none' && poop === 'none' && !(row.payload?.pee === 'none' && row.payload?.poop === 'none')))) return setActionError('To log an empty diaper, create a new diaper change and confirm it.')
    if (!/^\d{2}:\d{2}$/.test(editing.time)) return setActionError('Enter a valid time.')
    const [hours, minutes] = editing.time.split(':').map(Number)
    const occurred = new Date(row.occurred_at)
    occurred.setHours(hours, minutes)
    const payload = { ...row.payload }
    if (tab === 'FEED') {
      if (method) payload.method = method; else delete payload.method
      if (amount) payload.amount_ml = Number(amount); else delete payload.amount_ml
      if (duration) payload.duration_minutes = Number(duration); else delete payload.duration_minutes
    } else {
      payload.pee = pee; payload.poop = poop
      if (notes.trim()) payload.notes = notes.trim(); else delete payload.notes
    }
    setWorking(true); setActionError('')
    const { data, error: err } = await supabase.from('events').update({ occurred_at: occurred.toISOString(), payload }).eq('id', row.id).eq('household_id', baby.household_id).eq('baby_id', baby.id).select('id, occurred_at, payload').maybeSingle()
    setWorking(false)
    if (err || !data) return setActionError(err?.message || 'This entry could not be updated. It may have been removed.')
    setRows(current => current.map(item => item.id === row.id ? data : item).sort((a, b) => b.occurred_at.localeCompare(a.occurred_at) || b.id.localeCompare(a.id)))
    setEditing(null)
  }
  async function deleteEntry() {
    if (!deleting || working) return
    setWorking(true); setActionError('')
    const { data, error: err } = await supabase.from('events').delete().eq('id', deleting.id).eq('household_id', baby.household_id).eq('baby_id', baby.id).select('id').maybeSingle()
    setWorking(false)
    if (err || !data) return setActionError(err?.message || 'This entry could not be deleted. It may have already been removed.')
    setRows(current => current.filter(row => row.id !== deleting.id)); setDeleting(null)
  }
  const columns = [...(tab === 'FEED' ? feedingColumns : diaperColumns), { id: 'actions', header: 'Actions', cell: ({ row }) => <div className="row-actions"><button type="button" disabled={working} aria-label="Edit entry" onClick={() => beginEdit(row.original)}>✎</button><button type="button" disabled={working} aria-label="Delete entry" onClick={() => { setEditing(null); setActionError(''); setDeleting(row.original) }}>🗑</button></div> }]
  const table = useReactTable({ data: rows, columns, getCoreRowModel: getCoreRowModel() })
  const totals = useMemo(() => rows.reduce((a, row) => {
    const p = row.payload || {}
    if (p.method === 'breastfeeding') a.breast++
    else if (p.method === 'breast_milk_bottle' || p.method === 'formula' || p.method === 'bottle') a.bottle++
    else a.other++
    if (typeof p.amount_ml === 'number' && Number.isFinite(p.amount_ml)) a.volume += p.amount_ml
    return a
  }, { volume: 0, breast: 0, bottle: 0, other: 0 }), [rows])

  const diaperTotals = useMemo(() => rows.reduce((counts, row) => {
    const { pee, poop } = row.payload || {}
    const valid = ['none', 'little', 'medium', 'large']
    if (!valid.includes(pee) || !valid.includes(poop)) counts.other++
    else if (pee !== 'none' && poop !== 'none') counts.both++
    else if (pee !== 'none') counts.pee++
    else if (poop !== 'none') counts.poop++
    else counts.empty++
    return counts
  }, { pee: 0, poop: 0, both: 0, empty: 0, other: 0 }), [rows])

  return <section className="daily-section">
    <h2>{tab === 'FEED' ? 'Feeding' : 'Diaper changes'}</h2>
    {status === 'loading' && <p role="status">Loading entries…</p>}
    {status === 'error' && <p className="error" role="alert">Couldn’t load entries: {error}</p>}
    {status === 'ready' && <>
      {editing && <form className="edit-entry" onSubmit={saveEdit}>
        <h2>Edit {tab === 'FEED' ? 'feeding' : 'diaper change'}</h2>
        <label>Time<input type="time" required value={editing.time} onChange={e => editField('time', e.target.value)} /></label>
        {tab === 'FEED' ? <>
          <label>Method<select value={editing.method} onChange={e => editField('method', e.target.value)}><option value="">Not recorded</option>{editing.method && !methodLabel[editing.method] && <option value={editing.method}>{editing.method}</option>}{Object.entries(methodLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label>Volume (mL)<input type="number" min="1" step="1" inputMode="numeric" value={editing.amount} onChange={e => editField('amount', e.target.value)} placeholder="Not recorded" /></label>
          <label>Duration (minutes)<input type="number" min="1" step="1" inputMode="numeric" value={editing.duration} onChange={e => editField('duration', e.target.value)} placeholder="Not recorded" /></label>
        </> : <>
          {[['Pee','pee'],['Poo','poop']].map(([label, key]) => <label key={key}>{label}<select value={editing[key]} onChange={e => editField(key, e.target.value)}><option value="">Not recorded</option>{['none','little','medium','large'].map(value => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}</select></label>)}
          <label>Comment<textarea maxLength={500} value={editing.notes} onChange={e => editField('notes', e.target.value)} /></label>
        </>}
        {actionError && <p className="error" role="alert">{actionError}</p>}
        <div className="edit-actions"><button type="button" onClick={() => { setEditing(null); setActionError('') }} disabled={working}>Cancel</button><button className="primary" disabled={working}>{working ? 'Saving…' : 'Save changes'}</button></div>
      </form>}
      {deleting && <div className="edit-entry" role="alertdialog" aria-labelledby="delete-title"><h2 id="delete-title">Delete this entry?</h2><p>This permanently removes the entry from the database.</p>{actionError && <p className="error" role="alert">{actionError}</p>}<div className="edit-actions"><button type="button" disabled={working} onClick={() => { setDeleting(null); setActionError('') }}>Cancel</button><button type="button" className="delete-confirm" disabled={working} onClick={deleteEntry}>{working ? 'Deleting…' : 'Delete entry'}</button></div></div>}
      <div className="table-scroll"><table className="analytics-table"><thead>{table.getHeaderGroups().map(group => <tr key={group.id}>{group.headers.map(header => <th key={header.id} scope="col">{flexRender(header.column.columnDef.header, header.getContext())}</th>)}</tr>)}</thead><tbody>{table.getRowModel().rows.map(row => <tr key={row.original.id}>{row.getVisibleCells().map(cell => <td key={cell.id}>{flexRender(cell.column.columnDef.cell ?? cell.column.columnDef.accessorFn, cell.getContext())}</td>)}</tr>)}</tbody></table></div>
      {!rows.length && <p className="analytics-empty">{tab === 'FEED' ? 'No feedings recorded on this day. No milk mustaches in the log yet.' : 'No diaper changes recorded on this day. A clean slate in the log.'}</p>}
      {tab === 'DIAPER' && <div className="analytics-summary"><h2>Day’s total</h2><dl><div><dt>Diaper changes</dt><dd>{rows.length}</dd></div><div><dt>Pee only</dt><dd>{diaperTotals.pee}</dd></div><div><dt>Poo only</dt><dd>{diaperTotals.poop}</dd></div><div><dt>Pee and poo</dt><dd>{diaperTotals.both}</dd></div><div><dt>Empty</dt><dd>{diaperTotals.empty}</dd></div>{diaperTotals.other > 0 && <div><dt>Not fully recorded</dt><dd>{diaperTotals.other}</dd></div>}</dl><p>Each diaper change counts once. Incomplete or unrecognized records are shown as not fully recorded.</p></div>}
      {tab === 'FEED' && <div className="analytics-summary"><h2>Day’s total</h2><dl><div><dt>Feeds</dt><dd>{rows.length}</dd></div><div><dt>Recorded volume</dt><dd>{totals.volume} mL</dd></div><div><dt>Breastfeeding</dt><dd>{totals.breast}</dd></div><div><dt>Bottle <span>(breast milk or formula)</span></dt><dd>{totals.bottle}</dd></div>{totals.other > 0 && <div><dt>Other / not recorded</dt><dd>{totals.other}</dd></div>}</dl><p>Volume includes recorded amounts only; direct breastfeeding volume isn’t measured here.</p></div>}
    </>}
  </section>
}

export default function Analytics({ supabase, baby, onBack }) {
  const [date, setDate] = useState(today)
  const [view, setView] = useState('day')
  const [tab, setTab] = useState('FEED')
  if (view === 'trends') return <section className="content analytics">
    <button className="back" type="button" onClick={() => setView('day')}>← Analytics</button>
    <div><span className="eyebrow">{baby.name} · Your records</span><h1>Trends</h1><p>See how feeding and diaper changes vary over time.</p></div>
    <FeedingTrends supabase={supabase} baby={baby} onDay={(day, type) => { setDate(day); setTab(type); setView('day') }} />
  </section>
  return <section className="content analytics">
    <button className="back" type="button" onClick={onBack}>← Back</button>
    <div><span className="eyebrow">{baby.name} · Your records</span><h1>Analytics</h1><p>See and explore your records.</p></div>
    <button className="trends-feature" type="button" onClick={() => setView('trends')}><span><strong>Trends</strong><small>See feeding and diaper changes over time</small></span><span>Explore →</span></button>
    <h2 className="daily-heading">Daily activity</h2>
    <label className="analytics-date">Day<input type="date" value={date} onChange={e => setDate(e.target.value || today())} /></label>
    <div className="analytics-tabs" role="group" aria-label="Daily activity type"><button type="button" aria-pressed={tab === 'FEED'} onClick={() => setTab('FEED')}>Feeding</button><button type="button" aria-pressed={tab === 'DIAPER'} onClick={() => setTab('DIAPER')}>Diaper changes</button></div>
    <DayRecords key={tab} supabase={supabase} baby={baby} date={date} tab={tab} />
  </section>
}
