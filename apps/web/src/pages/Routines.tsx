import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { api, money, today, useApi } from '../lib'
import { AddButton, Empty, Progress, Tabs } from '../ui'

function isoWeek(d: string) {
  const t = new Date(d + 'T00:00:00Z')
  const day = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - day)
  const y = t.getUTCFullYear()
  return `${y}-W${String(Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7)).padStart(2, '0')}`
}
const T = today()
const KEYS = { DAILY: T, WEEKLY: isoWeek(T), MONTHLY: T.slice(0, 7) } as const
const FREQ = { DAILY: 'Diarias', WEEKLY: 'Semanales', MONTHLY: 'Mensuales' }

function RoutinesTab() {
  const m = useApi()
  const routines = useQuery<any[]>({ queryKey: ['routines'], queryFn: () => api(`/routines?keys=${Object.values(KEYS).join(',')}`) }).data ?? []
  const [adding, setAdding] = useState<Record<string, string>>({})
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="row">
        <span className="muted small grow">Sin rachas ni puntajes: solo listas para reducir carga mental.</span>
        <AddButton
          label="Rutina"
          title="Nueva rutina"
          fields={[
            { name: 'name', label: 'Nombre', required: true },
            { name: 'frequency', label: 'Frecuencia', type: 'select', required: true, options: Object.entries(FREQ).map(([value, label]) => ({ value, label })) },
            { name: 'essential', label: 'Esencial (aparece en el resumen)', type: 'checkbox' },
          ]}
          initial={{ frequency: 'DAILY' }}
          onSubmit={(v) => m.mutate({ path: '/routines', body: v })}
        />
      </div>
      {(['DAILY', 'WEEKLY', 'MONTHLY'] as const).map((f) => (
        <div key={f}>
          <h2 style={{ marginBottom: 6 }}>{FREQ[f]}</h2>
          <div className="grid g3" style={{ alignItems: 'start' }}>
            {routines
              .filter((r) => r.frequency === f)
              .map((r) => {
                const done = r.items.filter((i: any) => i.checks.some((c: any) => c.periodKey === KEYS[f])).length
                return (
                  <div key={r.id} className="panel">
                    <header>
                      <h3>{r.name}</h3>
                      <span className="muted small">
                        {done}/{r.items.length}
                      </span>
                      <button
                        className={'btn icon' + (r.essential ? ' on' : '')}
                        title="Esencial"
                        onClick={() => m.mutate({ path: `/routines/${r.id}`, method: 'PATCH', body: { essential: !r.essential } })}
                      >
                        ★
                      </button>
                      <button className="btn icon" onClick={() => confirm('¿Eliminar rutina?') && m.mutate({ path: `/routines/${r.id}`, method: 'DELETE' })}>
                        <Trash2 size={13} />
                      </button>
                    </header>
                    <Progress value={r.items.length ? (done / r.items.length) * 100 : 0} />
                    <div style={{ marginTop: 6 }}>
                      {r.items.map((i: any) => {
                        const on = i.checks.some((c: any) => c.periodKey === KEYS[f])
                        return (
                          <div key={i.id} className={'item' + (on ? ' done' : '')}>
                            <input type="checkbox" checked={on} onChange={() => m.mutate({ path: `/routine-items/${i.id}/toggle`, body: { periodKey: KEYS[f] } })} />
                            <span className="title grow">{i.label}</span>
                            <button className="btn icon" onClick={() => m.mutate({ path: `/routine-items/${i.id}`, method: 'DELETE' })}>
                              <Trash2 size={12} />
                            </button>
                          </div>
                        )
                      })}
                    </div>
                    <form
                      className="row"
                      onSubmit={(e) => {
                        e.preventDefault()
                        const l = adding[r.id]?.trim()
                        if (l) {
                          m.mutate({ path: `/routines/${r.id}/items`, body: { label: l } })
                          setAdding((a) => ({ ...a, [r.id]: '' }))
                        }
                      }}
                    >
                      <input type="text" className="grow" placeholder="Nuevo ítem" value={adding[r.id] ?? ''} onChange={(e) => setAdding((a) => ({ ...a, [r.id]: e.target.value }))} />
                      <button className="btn icon">
                        <Plus size={13} />
                      </button>
                    </form>
                  </div>
                )
              })}
            {routines.filter((r) => r.frequency === f).length === 0 && <Empty>Ninguna.</Empty>}
          </div>
        </div>
      ))}
    </div>
  )
}

const SECTIONS = [
  ['finance', 'Finanzas', '¿Cómo van saldos, presupuesto y rendimientos?'],
  ['goals', 'Metas', '¿Qué avanzó? ¿Qué se pausa?'],
  ['pending', 'Pendientes', 'Lo que quedó abierto o bloqueado'],
  ['wellbeing', 'Bienestar', 'Energía, sueño, ánimo, movimiento'],
  ['nextPriorities', 'Prioridades de la próxima semana', 'Máximo unas pocas'],
] as const

function ReviewTab() {
  const m = useApi()
  const [week, setWeek] = useState(KEYS.WEEKLY)
  const review = useQuery<any>({ queryKey: ['review', week], queryFn: () => api(`/reviews/${week}`) })
  const dash = useQuery({ queryKey: ['dashboard'], queryFn: () => api('/dashboard') }).data
  return review.data ? (
    <ReviewForm key={week + review.dataUpdatedAt} week={week} setWeek={setWeek} data={review.data} dash={dash} save={(body: any) => m.mutate({ path: `/reviews/${week}`, method: 'PUT', body })} />
  ) : (
    <div className="muted">Cargando…</div>
  )
}
function ReviewForm({ week, setWeek, data, dash, save }: any) {
  const [v, setV] = useState<Record<string, string>>(Object.fromEntries(SECTIONS.map(([k]) => [k, data[k] ?? ''])))
  return (
    <div className="grid g2" style={{ alignItems: 'start' }}>
      <div className="stack">
        <div className="row">
          <label className="muted small">Semana</label>
          <input type="text" value={week} onChange={(e) => setWeek(e.target.value)} style={{ width: 100 }} />
        </div>
        {SECTIONS.map(([k, label, ph]) => (
          <div key={k} className="field">
            <label>{label}</label>
            <textarea placeholder={ph} value={v[k]} onChange={(e) => setV((s) => ({ ...s, [k]: e.target.value }))} />
          </div>
        ))}
        <div>
          <button className="btn primary" onClick={() => save(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x || null])))}>
            Guardar revisión
          </button>
        </div>
      </div>
      {dash && (
        <div className="panel">
          <header>
            <h2>Contexto</h2>
          </header>
          <div className="small stack">
            <div>
              Presupuesto disponible: <b>{money(dash.finance.budget.available)}</b> de {money(dash.finance.budget.totalBudget)}
            </div>
            <div>Metas activas: {dash.goalsByCategory.map((c: any) => `${c.name} (${c.active})`).join(' · ') || '—'}</div>
            <div>Prioridades abiertas:</div>
            {dash.priorities.map((p: any) => (
              <div key={p.id} className="item">
                {p.title}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export default function Routines() {
  const [tab, setTab] = useState<'routines' | 'review'>('routines')
  return (
    <div className="page">
      <div className="page-head">
        <h1>Rutinas y revisión</h1>
      </div>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'routines', label: 'Rutinas' },
          { id: 'review', label: 'Revisión semanal' },
        ]}
      />
      {tab === 'routines' ? <RoutinesTab /> : <ReviewTab />}
    </div>
  )
}
