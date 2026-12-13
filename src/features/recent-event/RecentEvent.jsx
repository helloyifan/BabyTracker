import { useEffect, useState } from 'react'

function describe(event, kind) {
  const payload = event.payload || {}
  const date = new Date(event.occurred_at)
  const when = Number.isNaN(date.getTime()) ? 'Time unknown' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
  if (kind === 'DIAPER') {
    const amount = value => typeof value === 'string' && value.trim() ? value : 'Not recorded'
    return [when, `Pee: ${amount(payload.pee)}`, `Poo: ${amount(payload.poop)}`].join(' · ')
  }
  const names = { breastfeeding: 'Breastfeeding', breast_milk_bottle: 'Breast milk', formula: 'Formula', bottle: 'Bottle' }
  const parts = [when, names[payload.method] || 'Feeding']
  if (payload.amount_ml != null) parts.push(`${payload.amount_ml} mL`)
  if (payload.method === 'breastfeeding') {
    if (payload.duration_minutes != null) parts.push(`${payload.duration_minutes} min`)
    if (payload.breasts === 'one') parts.push('One breast')
    if (payload.breasts === 'both') parts.push('Both breasts')
  }
  return parts.join(' · ')
}

export default function RecentEvent({ supabase, babyId, kind }) {
  const [result, setResult] = useState({ status: 'loading' })
  useEffect(() => {
    let active = true
    setResult({ status: 'loading' })
    async function load() {
      const { data, error } = await supabase.from('events').select('occurred_at, payload').eq('baby_id', babyId).eq('event_type', kind).order('occurred_at', { ascending: false }).limit(1)
      if (active) setResult(error ? { status: 'error' } : { status: 'ready', event: data?.[0] })
    }
    load()
    return () => { active = false }
  }, [supabase, babyId, kind])
  const label = kind === 'FEED' ? 'Last feeding' : 'Last diaper change'
  const message = result.status === 'loading' ? 'Loading last entry…' : result.status === 'error' ? 'Could not load the last entry.' : result.event ? describe(result.event, kind) : 'No previous entries yet.'
  return <aside className="recent-event" aria-live="polite"><strong>{label}</strong><span>{message}</span></aside>
}
