import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import { api, dateFmt, money } from '../lib'
import { PriorityList } from '../tasks'
import { Empty, EyeToggle, Progress, useHidden } from '../ui'

export default function Dashboard() {
  const { data: d } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api('/dashboard'),
  })
  const nw = useHidden('hide-networth')
  if (!d) return <div className="muted">Cargando…</div>
  const f = d.finance
  const rw = f.runway
  const hasAccounts = Number(f.totals.pen) !== 0 || f.totals.usd != null
  const over = Number(f.budget.available) < 0
  return (
    <div className="page stack" style={{ gap: 12 }}>
      <div className="page-head">
        <h1>Resumen</h1>
        <span className="muted small">{d.today} · America/Lima</span>
      </div>

      <div className="grid g4">
        <div className="panel">
          <header>
            <h2>Patrimonio</h2>
            <EyeToggle {...nw} />
          </header>
          <div className={'stat' + (nw.hidden ? ' hide-val' : '')}>{money(f.totals.pen)}</div>
          <div className={'muted small' + (nw.hidden ? ' hide-val' : '')}>{f.totals.usd ? money(f.totals.usd, 'USD') : 'USD: falta tipo de cambio'}</div>
          <div className={'small' + (nw.hidden ? ' hide-val' : '')}>Rend. est.: {money(f.yields.estMonthlyPen)}/mes</div>
          {f.missingRates.length > 0 && (
            <div className="small warn row">
              <AlertTriangle size={12} /> Falta tipo de cambio: {f.missingRates.join(', ')}
            </div>
          )}
        </div>
        <div className="panel">
          <header>
            <h2>Años de autonomía</h2>
          </header>
          {!hasAccounts ? (
            <Empty>Añade cuentas en Finanzas.</Empty>
          ) : (
            <>
              <div className="stat">
                {rw.simple == null ? '—' : (Number(rw.simple) / 12).toFixed(1)} <span className="small muted">años</span>
              </div>
              <div className="muted small">{rw.simple ?? '—'} meses</div>
              <div className="small">{rw.withYield === null ? (rw.simple == null ? '' : 'Con rendimientos: el rendimiento cubre el presupuesto') : `Con rendimientos: ${rw.withYield} meses`}</div>
              <div className="muted small">Presupuesto: {money(f.budget.totalBudget)}/mes</div>
            </>
          )}
        </div>
        <div className="panel">
          <header>
            <h2>Ingresos del mes</h2>
          </header>
          <div className="stat sm">
            {money(f.income.projectedNetPen)} <span className="small muted">neto proy.</span>
          </div>
        </div>
        <div className="panel">
          <header>
            <h2>Presupuesto</h2>
          </header>
          <div className={'stat sm ' + (over ? 'neg' : '')}>
            {money(f.budget.available)} <span className="small muted">disponible</span>
          </div>
          <Progress value={Number(f.budget.totalBudget) ? (Number(f.budget.totalActual) / Number(f.budget.totalBudget)) * 100 : 0} over={over} />
          <div className="small">
            Gastado {money(f.budget.totalActual)} de {money(f.budget.totalBudget)}
          </div>
        </div>
      </div>

      <div className="grid g2">
        <div className="panel">
          <header>
            <h2>Prioridades</h2>
            <Link to="/priorities" className="small">
              Ver todas
            </Link>
          </header>
          <PriorityList limit={8} />
        </div>
        <div className="panel">
          <header>
            <h2>Próximas tareas</h2>
          </header>
          {d.upcoming.length === 0 && <Empty>Sin tareas con fecha límite.</Empty>}
          {d.upcoming.map((t: any) => (
            <div key={t.id} className="item">
              <span className="tag">{dateFmt(t.dueDate)}</span>
              <span className="grow ellipsis">{t.title}</span>
              {t.category && <span className="tag">{t.category.name}</span>}
            </div>
          ))}
        </div>
      </div>

      <div className="grid g3">
        <div className="panel">
          <header>
            <h2>Metas activas</h2>
            <Link to="/areas" className="small">
              Áreas
            </Link>
          </header>
          {d.goalsByCategory.map((c: any) => (
            <div key={c.id} style={{ marginBottom: 6 }}>
              <div className="row small">
                <span className="grow">{c.name}</span>
                <span className="muted">
                  {c.active} · {c.avgProgress}%
                </span>
              </div>
              <Progress value={c.avgProgress} />
            </div>
          ))}
        </div>
        <div className="panel">
          <header>
            <h2>Proyectos activos</h2>
            <Link to="/projects" className="small">
              Ver
            </Link>
          </header>
          {d.projects.length === 0 && <Empty>Sin proyectos activos.</Empty>}
          {d.projects.map((p: any) => (
            <Link key={p.id} to={`/projects/${p.id}`} className="item">
              <span className="grow">{p.name}</span>
              <span className="tag">{p.open} abiertas</span>
            </Link>
          ))}
        </div>
        <div className="panel">
          <header>
            <h2>Rutinas esenciales</h2>
            <Link to="/routines" className="small">
              Ver
            </Link>
          </header>
          {d.routines.length === 0 && <Empty>Sin rutinas esenciales.</Empty>}
          {d.routines.map((r: any) => (
            <div key={r.id} style={{ marginBottom: 6 }}>
              <div className="row small">
                <span className="grow">{r.name}</span>
                <span className="muted">
                  {r.done}/{r.total}
                </span>
              </div>
              <Progress value={r.total ? (r.done / r.total) * 100 : 0} />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
