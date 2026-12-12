import './style.css'
import { useEffect, useMemo, useState } from 'react'

const kinds = [
  ['breastfeeding', 'Breastfeeding'],
  ['breast_milk_bottle', 'Breast milk bottle'],
  ['formula', 'Formula'],
  ['bottle', 'Bottle, contents unknown'],
  ['other', 'Other / not recorded'],
]
const diaperKinds = [['pee', 'Pee only'], ['poop', 'Poo only'], ['both', 'Pee and poo'], ['empty', 'Empty'], ['other', 'Not fully recorded']]
const localKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const addDays = (date, n) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n)
const addMonths = (date, n) => new Date(date.getFullYear(), date.getMonth() + n, 1)
const format = (date, options) => date.toLocaleDateString(undefined, options)

export function periodsFor(scale, offset, now = new Date()) {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const count = scale === 'day' ? 7 : scale === 'week' ? 8 : 6
  let last
  if (scale === 'day') last = addDays(day, offset * count)
  else if (scale === 'week') last = addDays(day, -day.getDay() + offset * count * 7)
  else last = addMonths(day, offset * count)
  return Array.from({ length: count }, (_, i) => {
    const delta = i - count + 1
    const start = scale === 'day' ? addDays(last, delta) : scale === 'week' ? addDays(last, delta * 7) : addMonths(last, delta)
    const end = scale === 'day' ? addDays(start, 1) : scale === 'week' ? addDays(start, 7) : addMonths(start, 1)
    const partial = start <= now && now < end
    const label = scale === 'month' ? format(start, { month: 'short', year: '2-digit' }) : format(start, { month: 'short', day: 'numeric' })
    return { start, end, label, partial }
  })
}

export function summarizePeriods(periods, rows, type = 'FEED') {
  const categories = type === 'FEED' ? kinds : diaperKinds
  return periods.map(period => {
    const counts = Object.fromEntries(categories.map(([id]) => [id, 0]))
    const days = new Set()
    for (const row of rows) {
      const date = new Date(row.occurred_at)
      if (date < period.start || date >= period.end) continue
      const payload = row.payload || {}
      let category = payload.method
      if (type === 'DIAPER') {
        const valid = ['none', 'little', 'medium', 'large']
        if (!valid.includes(payload.pee) || !valid.includes(payload.poop)) category = 'other'
        else if (payload.pee !== 'none' && payload.poop !== 'none') category = 'both'
        else if (payload.pee !== 'none') category = 'pee'
        else if (payload.poop !== 'none') category = 'poop'
        else category = 'empty'
      }
      counts[Object.hasOwn(counts, category) ? category : 'other']++
      days.add(localKey(date))
    }
    return { ...period, counts, days: days.size, total: Object.values(counts).reduce((a, b) => a + b, 0) }
  })
}

export default function FeedingTrends({ supabase, baby, onDay }) {
  const [type, setType] = useState('FEED')
  const categories = type === 'FEED' ? kinds : diaperKinds
  const noun = type === 'FEED' ? 'feeds' : 'diaper changes'
  const singular = type === 'FEED' ? 'feed' : 'diaper change'
  const [scale, setScale] = useState('day')
  const [offset, setOffset] = useState(0)
  const [metric, setMetric] = useState('total')
  const [selected, setSelected] = useState(null)
  const [rows, setRows] = useState([])
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  const periods = useMemo(() => periodsFor(scale, offset), [scale, offset])
  useEffect(() => {
    let active = true
    async function load() {
      setStatus('loading'); setError(''); setSelected(null)
      const all = []
      for (let index = 0; ; index += 500) {
        const { data, error: err } = await supabase.from('events').select('id, occurred_at, payload').eq('household_id', baby.household_id).eq('baby_id', baby.id).eq('event_type', type).gte('occurred_at', periods[0].start.toISOString()).lt('occurred_at', periods.at(-1).end.toISOString()).order('occurred_at', { ascending: true }).order('id', { ascending: true }).range(index, index + 499)
        if (!active) return
        if (err) { setError(err.message); setStatus('error'); return }
        all.push(...data)
        if (data.length < 500) break
      }
      setRows(all); setStatus('ready')
    }
    load()
    return () => { active = false }
  }, [supabase, baby.id, baby.household_id, periods, type])
  const summaries = useMemo(() => summarizePeriods(periods, rows, type), [periods, rows, type])
  const value = item => metric === 'average' ? (item.days ? item.total / item.days : 0) : item.total
  const max = Math.max(1, ...summaries.map(value))
  const chosen = selected == null ? null : summaries[selected]
  const number = n => metric === 'average' ? n.toFixed(1) : String(n)
  const switchScale = next => { setScale(next); setOffset(0); setSelected(null) }
  return <div className="trends">
    <div className="trend-controls" role="group" aria-label="Trend type"><button type="button" aria-pressed={type === 'FEED'} onClick={() => setType('FEED')}>Feeding</button><button type="button" aria-pressed={type === 'DIAPER'} onClick={() => setType('DIAPER')}>Diaper</button></div>
    <label className="trend-select">Time range <select value={scale} onChange={e => switchScale(e.target.value)}><option value="day">Last 7 days</option><option value="week">Last 8 weeks</option><option value="month">Last 6 months</option></select></label>
    <div className="trend-range"><button type="button" aria-label="Previous period" onClick={() => setOffset(n => n - 1)}>‹</button><span>{format(periods[0].start, { month: 'short', day: 'numeric', year: 'numeric' })} – {format(addDays(periods.at(-1).end, -1), { month: 'short', day: 'numeric', year: 'numeric' })}</span><button type="button" aria-label="Next period" disabled={offset === 0} onClick={() => setOffset(n => n + 1)}>›</button></div>
    <div className="trend-heading"><h2>{type === 'FEED' ? 'Feeding' : 'Diaper changes'} over time</h2><div className="trend-controls metric" aria-label="Measure"><button type="button" aria-pressed={metric === 'total'} onClick={() => setMetric('total')}>Total</button><button type="button" aria-pressed={metric === 'average'} onClick={() => setMetric('average')}>Daily average</button></div></div>
    <p>{metric === 'total' ? `${noun[0].toUpperCase() + noun.slice(1)} logged` : `Average ${noun} per day with a logged ${singular}`}</p>
    {status === 'loading' && <p role="status">Loading trends…</p>}
    {status === 'error' && <p className="error" role="alert">Couldn’t load trends: {error}</p>}
    {status === 'ready' && <>
      <div className="trend-legend">{categories.map(([id, label]) => <span key={id}><i className={`trend-${id}`} />{label}</span>)}</div>
      <div className="trend-chart" aria-label="Select a period to see its breakdown">{summaries.map((item, i) => <button className="trend-column" key={item.start.toISOString()} type="button" aria-pressed={selected === i} onClick={() => setSelected(i)} aria-label={`${item.label}${item.partial ? ', in progress' : ''}: ${item.total} ${noun} logged across ${item.days} days`}><span className="trend-number">{item.days ? number(value(item)) : '—'}</span><span className="trend-bar-area"><span className="trend-stack" style={{height: `${value(item) / max * 100}%`}}>{categories.slice().reverse().map(([id]) => item.counts[id] > 0 && <span key={id} className={`trend-${id}`} style={{flex: item.counts[id]}} />)}</span></span><span className="trend-label">{item.label}{item.partial ? '*' : ''}</span></button>)}</div>
      <p>* Current {scale === 'day' ? 'day is' : scale === 'week' ? 'week is' : 'month is'} in progress. A dash means no {noun} logged.</p>
      {chosen && <div className="trend-detail"><h3>{format(chosen.start, { month: 'long', day: 'numeric', year: 'numeric' })}{scale !== 'day' && ` – ${format(addDays(chosen.end, -1), { month: 'long', day: 'numeric', year: 'numeric' })}`}{chosen.partial && ' · In progress'}</h3><p>{chosen.total} {noun} logged · {chosen.days} {chosen.days === 1 ? 'day' : 'days'} with a logged {singular}</p><dl>{categories.filter(([id]) => chosen.counts[id] > 0).map(([id, label]) => <div key={id}><dt>{label}</dt><dd>{chosen.counts[id]}</dd></div>)}{type === 'FEED' && <div><dt>Bottles total</dt><dd>{chosen.counts.breast_milk_bottle + chosen.counts.formula + chosen.counts.bottle}</dd></div>}</dl>{scale === 'day' && <button type="button" className="trend-link" onClick={() => onDay(localKey(chosen.start), type)}>View day’s entries →</button>}</div>}
      <p>{type === 'FEED' ? 'Each logged entry counts once. Formula and breast milk bottles are included in bottle totals. Unspecified or mixed methods are shown as other when not classified.' : 'Each change counts once. Changes with both pee and poo are grouped together. Incomplete or unrecognized records are shown as not fully recorded.'}</p>
    </>}
  </div>
}
