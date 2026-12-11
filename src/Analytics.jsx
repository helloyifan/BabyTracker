import { useEffect, useMemo, useState } from 'react'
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

export default function Analytics({ supabase, baby, onBack }) {
  const [date, setDate] = useState(today)
  const [tab, setTab] = useState('FEED')
  const [rows, setRows] = useState([])
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!baby || !date) return
    let active = true
    async function load() {
      setRows([]); setStatus('loading'); setError('')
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

  const columns = tab === 'FEED' ? feedingColumns : diaperColumns
  const table = useReactTable({ data: rows, columns, getCoreRowModel: getCoreRowModel() })
  const totals = useMemo(() => rows.reduce((a, row) => {
    const p = row.payload || {}
    if (p.method === 'breastfeeding') a.breast++
    else if (p.method === 'breast_milk_bottle' || p.method === 'formula' || p.method === 'bottle') a.bottle++
    else a.other++
    if (typeof p.amount_ml === 'number' && Number.isFinite(p.amount_ml)) a.volume += p.amount_ml
    return a
  }, { volume: 0, breast: 0, bottle: 0, other: 0 }), [rows])

  return <section className="content analytics">
    <button className="back" type="button" onClick={onBack}>← Back</button>
    <div><span className="eyebrow">{baby.name} · Your records</span><h1>Analytics</h1><p>See the little moments, all together.</p></div>
    <div className="analytics-tabs" role="tablist" aria-label="Event type">
      <button role="tab" aria-selected={tab === 'FEED'} onClick={() => setTab('FEED')}>Feeding</button>
      <button role="tab" aria-selected={tab === 'DIAPER'} onClick={() => setTab('DIAPER')}>Pee / poo</button>
    </div>
    <label className="analytics-date">Day<input type="date" value={date} onChange={e => setDate(e.target.value || today())} /></label>
    {status === 'loading' && <p role="status">Loading entries…</p>}
    {status === 'error' && <p className="error" role="alert">Couldn’t load entries: {error}</p>}
    {status === 'ready' && <>
      <div className="table-scroll"><table className="analytics-table"><thead>{table.getHeaderGroups().map(group => <tr key={group.id}>{group.headers.map(header => <th key={header.id} scope="col">{flexRender(header.column.columnDef.header, header.getContext())}</th>)}</tr>)}</thead><tbody>{table.getRowModel().rows.map(row => <tr key={row.original.id}>{row.getVisibleCells().map(cell => <td key={cell.id}>{flexRender(cell.column.columnDef.cell ?? cell.column.columnDef.accessorFn, cell.getContext())}</td>)}</tr>)}</tbody></table></div>
      {!rows.length && <p className="analytics-empty">No {tab === 'FEED' ? 'feedings' : 'diaper changes'} recorded on this day.</p>}
      {tab === 'FEED' && <div className="analytics-summary"><h2>Day’s total</h2><dl><div><dt>Feeds</dt><dd>{rows.length}</dd></div><div><dt>Recorded volume</dt><dd>{totals.volume} mL</dd></div><div><dt>Breastfeeding</dt><dd>{totals.breast}</dd></div><div><dt>Bottle <span>(breast milk or formula)</span></dt><dd>{totals.bottle}</dd></div>{totals.other > 0 && <div><dt>Other / not recorded</dt><dd>{totals.other}</dd></div>}</dl><p>Volume includes recorded amounts only; direct breastfeeding volume isn’t measured here.</p></div>}
    </>}
  </section>
}
