import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Archive, Pencil, Trash2 } from 'lucide-react'
import { CURRENCIES, api, dateFmt, money, today, useApi } from '../lib'
import { AddButton, Empty, EntityForm, EyeToggle, Modal, Progress, Tabs, useHidden, type FieldDef } from '../ui'

const TYPES = [
  ['CASH', 'Efectivo'],
  ['BANK', 'Cuenta bancaria'],
  ['EXCHANGE', 'Exchange'],
  ['WALLET', 'Wallet'],
  ['INVESTMENT', 'Inversión'],
  ['OTHER', 'Otro'],
]
const TYPE_LABEL = Object.fromEntries(TYPES)
const cur = CURRENCIES.map((c) => ({ value: c, label: c }))
const TX_LABEL: Record<string, string> = {
  INCOME: 'Ingreso',
  EXPENSE: 'Gasto',
  FEE: 'Comisión',
  TAX: 'Impuesto',
  YIELD: 'Rendimiento',
  TRANSFER: 'Transferencia',
  CONVERSION: 'Conversión',
  ADJUSTMENT: 'Ajuste de saldo',
}

const accountFields = (withBalance: boolean): FieldDef[] => [
  { name: 'name', label: 'Nombre', required: true },
  { name: 'institution', label: 'Institución / plataforma' },
  { name: 'type', label: 'Tipo', type: 'select', required: true, options: TYPES.map(([value, label]) => ({ value, label })) },
  { name: 'currency', label: 'Moneda', type: 'select', required: true, options: cur },
  ...(withBalance ? [{ name: 'balance', label: 'Saldo inicial', type: 'money' as const, hint: 'saldo real actual' }] : []),
  { name: 'yieldRate', label: 'Tasa anual (decimal)', type: 'money', hint: '0.05 = 5%' },
  {
    name: 'yieldType',
    label: 'Tipo de rendimiento',
    type: 'select',
    options: [
      { value: 'APR', label: 'APR' },
      { value: 'APY', label: 'APY' },
    ],
  },
  { name: 'notes', label: 'Notas', type: 'textarea' },
]

function TxForm({ accounts, budget, sources, onDone }: { accounts: any[]; budget: any[]; sources: any[]; onDone: () => void }) {
  const m = useApi()
  const [type, setType] = useState('EXPENSE')
  const [v, setV] = useState<Record<string, string>>({ date: today(), accountId: '', amount: '', toAccountId: '', toAmount: '', description: '', budgetItemId: '', incomeSourceId: '' })
  const set = (k: string, x: string) => setV((s) => ({ ...s, [k]: x }))
  const two = type === 'TRANSFER' || type === 'CONVERSION'
  const acc = (id: string) => accounts.find((a) => a.id === id)
  const fx = two && v.accountId && v.toAccountId && acc(v.accountId)?.currency !== acc(v.toAccountId)?.currency
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const body: any = { type, date: v.date, accountId: v.accountId, amount: v.amount, description: v.description || null }
    if (two) {
      body.toAccountId = v.toAccountId
      body.toAmount = v.toAmount || null
    }
    if (['EXPENSE', 'FEE', 'TAX'].includes(type)) body.budgetItemId = v.budgetItemId || null
    if (['INCOME', 'EXPENSE', 'FEE', 'TAX'].includes(type)) body.incomeSourceId = v.incomeSourceId || null
    m.mutate({ path: '/transactions', body }, { onSuccess: onDone })
  }
  const accOpts = accounts.map((a) => (
    <option key={a.id} value={a.id}>
      {a.name} ({a.currency})
    </option>
  ))
  return (
    <form className="form" onSubmit={submit}>
      <div className="field">
        <label>Tipo</label>
        <select value={type} onChange={(e) => setType(e.target.value)}>
          {Object.entries(TX_LABEL).map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label>Fecha</label>
        <input type="date" value={v.date} onChange={(e) => set('date', e.target.value)} required />
      </div>
      <div className="field">
        <label>{two ? 'Cuenta origen' : 'Cuenta'}</label>
        <select value={v.accountId} onChange={(e) => set('accountId', e.target.value)} required>
          <option value="">—</option>
          {accOpts}
        </select>
      </div>
      <div className="field">
        <label>
          Monto {acc(v.accountId) ? `(${acc(v.accountId).currency})` : ''}
          {type === 'ADJUSTMENT' && ' · con signo (+/−)'}
        </label>
        <input type="text" inputMode="decimal" value={v.amount} onChange={(e) => set('amount', e.target.value)} required />
      </div>
      {two && (
        <div className="field">
          <label>Cuenta destino</label>
          <select value={v.toAccountId} onChange={(e) => set('toAccountId', e.target.value)} required>
            <option value="">—</option>
            {accOpts}
          </select>
        </div>
      )}
      {(fx || type === 'CONVERSION') && (
        <div className="field">
          <label>Monto recibido {acc(v.toAccountId) ? `(${acc(v.toAccountId).currency})` : ''}</label>
          <input type="text" inputMode="decimal" value={v.toAmount} onChange={(e) => set('toAmount', e.target.value)} required />
        </div>
      )}
      {two && (
        <p className="muted small" style={{ margin: 0 }}>
          Las transferencias entre tus cuentas no cuentan como ingreso ni gasto. Registra la comisión aparte como "Comisión".
        </p>
      )}
      {['EXPENSE', 'FEE', 'TAX'].includes(type) && (
        <div className="field">
          <label>Partida de presupuesto</label>
          <select value={v.budgetItemId} onChange={(e) => set('budgetItemId', e.target.value)}>
            <option value="">—</option>
            {budget.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      )}
      {['INCOME', 'EXPENSE', 'FEE', 'TAX'].includes(type) && (
        <div className="field">
          <label>Fuente de ingreso {type !== 'INCOME' && <span className="muted">· si es deducción de un ingreso (comisión, impuesto, mantenimiento)</span>}</label>
          <select value={v.incomeSourceId} onChange={(e) => set('incomeSourceId', e.target.value)}>
            <option value="">—</option>
            {sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="field">
        <label>Descripción</label>
        <input type="text" value={v.description} onChange={(e) => set('description', e.target.value)} />
      </div>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn primary">Registrar</button>
      </div>
    </form>
  )
}

function Sparkline({ points }: { points: number[] }) {
  if (points.length < 2) return <Empty>El historial aparece al registrar cambios en distintos días.</Empty>
  const min = Math.min(...points),
    max = Math.max(...points),
    w = 300,
    h = 60
  const xy = points.map((p, i) => `${(i / (points.length - 1)) * w},${h - 4 - ((p - min) / (max - min || 1)) * (h - 8)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} preserveAspectRatio="none">
      <polyline points={xy} fill="none" stroke="var(--blue)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

export default function Finance() {
  type TabId = 'overview' | 'accounts' | 'tx' | 'plan' | 'rates'
  const TAB_IDS: TabId[] = ['overview', 'accounts', 'tx', 'plan', 'rates']
  const { tab: tabParam } = useParams()
  const navigate = useNavigate()
  const tab: TabId = TAB_IDS.find((t) => t === tabParam) ?? 'overview'
  const setTab = (t: TabId) => navigate(t === 'overview' ? '/finance' : `/finance/${t}`)
  const [month, setMonth] = useState(today().slice(0, 7))
  const m = useApi()
  const hide = useHidden('hide-networth')
  const ov = useQuery({ queryKey: ['overview', month], queryFn: () => api(`/overview?month=${month}`) }).data
  const accounts = useQuery<any[]>({ queryKey: ['accounts'], queryFn: () => api('/accounts') }).data ?? []
  const txs = useQuery<any[]>({ queryKey: ['txs', month], queryFn: () => api(`/transactions?month=${month}`) }).data ?? []
  const budget = useQuery<any[]>({ queryKey: ['budget-items'], queryFn: () => api('/budget-items') }).data ?? []
  const sources = useQuery<any[]>({ queryKey: ['income-sources'], queryFn: () => api('/income-sources') }).data ?? []
  const [txOpen, setTxOpen] = useState(false)
  const [editAcc, setEditAcc] = useState<any>(null)
  const [editItem, setEditItem] = useState<{ path: string; fields: FieldDef[]; data: any } | null>(null)
  const active = accounts.filter((a) => !a.archived)
  const hv = hide.hidden ? ' hide-val' : ''

  const budgetFields: FieldDef[] = [
    { name: 'name', label: 'Nombre', required: true },
    { name: 'monthlyAmount', label: 'Presupuesto mensual (PEN)', type: 'money', required: true },
  ]
  const sourceFields: FieldDef[] = [
    { name: 'name', label: 'Nombre', required: true },
    { name: 'currency', label: 'Moneda', type: 'select', required: true, options: cur },
    { name: 'grossAmount', label: 'Monto bruto mensual proyectado', type: 'money', required: true },
    { name: 'deductionAmount', label: 'Deducción mensual proyectada (comisiones, impuestos)', type: 'money' },
    { name: 'notes', label: 'Notas', type: 'textarea' },
    { name: 'active', label: 'Activo', type: 'checkbox' },
  ]

  return (
    <div className="page">
      <div className="page-head">
        <h1>Finanzas</h1>
        <input
          type="month"
          value={month}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
          style={{ background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 4, padding: '2px 6px' }}
        />
        <span className="spacer" />
        <button className="btn primary" onClick={() => setTxOpen(true)}>
          Registrar movimiento
        </button>
      </div>
      {txOpen && (
        <Modal title="Registrar movimiento" onClose={() => setTxOpen(false)}>
          <TxForm accounts={active} budget={budget} sources={sources} onDone={() => setTxOpen(false)} />
        </Modal>
      )}
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'overview', label: 'Resumen' },
          { id: 'accounts', label: 'Cuentas' },
          { id: 'tx', label: 'Movimientos' },
          { id: 'plan', label: 'Presupuesto e ingresos' },
          { id: 'rates', label: 'Tipos de cambio' },
        ]}
      />

      {tab === 'overview' && ov && (
        <div className="stack" style={{ gap: 12 }}>
          {ov.missingRates.length > 0 && (
            <div className="panel warn small">Falta tipo de cambio para {ov.missingRates.join(', ')}: esos saldos no se incluyen en los totales. Configúralos en "Tipos de cambio".</div>
          )}
          <div className="grid g4">
            <div className="panel">
              <header>
                <h2>Patrimonio</h2>
                <EyeToggle {...hide} />
              </header>
              <div className={'stat' + hv}>{money(ov.totals.pen)}</div>
              <div className={'muted small' + hv}>{ov.totals.usd ? money(ov.totals.usd, 'USD') : 'USD: sin tipo de cambio'}</div>
            </div>
            <div className="panel">
              <header>
                <h2>Rendimientos (estimado)</h2>
              </header>
              <div className={'stat sm' + hv}>{money(ov.yields.estMonthlyPen)}/mes</div>
              <div className={'small' + hv}>{money(ov.yields.estYearlyPen)}/año</div>
              <div className="small muted">
                Recibido: {money(ov.yields.receivedMonthPen)} mes · {money(ov.yields.receivedYearPen)} año
              </div>
            </div>
            <div className="panel">
              <header>
                <h2>Flujo de caja</h2>
              </header>
              <div className={'stat sm ' + (Number(ov.cashflow.netPen) < 0 ? 'neg' : '')}>{money(ov.cashflow.netPen)}</div>
              <div className="small muted">
                Ingreso neto {money(ov.cashflow.netIncomePen)} + rend. {money(ov.cashflow.yieldsPen)} − gasto {money(ov.cashflow.spendingPen)}
              </div>
            </div>
            <div className="panel">
              <header>
                <h2>Capacidad de ahorro</h2>
              </header>
              <div className="stat sm">{money(ov.savingsCapacity.capacityPen)}</div>
              <div className="small muted">
                Ingreso neto proyectado {money(ov.savingsCapacity.projectedNetIncomePen)} − presupuesto {money(ov.savingsCapacity.budgetPen)}.
              </div>
            </div>
          </div>
          <div className="grid g2">
            <div className="panel">
              <header>
                <h2>Presupuesto vs gasto real</h2>
              </header>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Partida</th>
                      <th className="num">Presupuesto</th>
                      <th className="num">Real</th>
                      <th className="num">Dif.</th>
                      <th style={{ width: 70 }} />
                    </tr>
                  </thead>
                  <tbody>
                    {ov.budget.items.map((b: any) => {
                      const diff = Number(b.budget) - Number(b.actual)
                      return (
                        <tr key={b.id}>
                          <td>{b.name}</td>
                          <td className="num">{money(b.budget)}</td>
                          <td className="num">{money(b.actual)}</td>
                          <td className={'num ' + (diff < 0 ? 'neg' : 'pos')}>{money(diff)}</td>
                          <td>
                            <Progress value={Number(b.budget) ? (Number(b.actual) / Number(b.budget)) * 100 : 0} over={diff < 0} />
                          </td>
                        </tr>
                      )
                    })}
                    {Number(ov.budget.unbudgetedActual) > 0 && (
                      <tr>
                        <td>Sin partida</td>
                        <td className="num">—</td>
                        <td className="num">{money(ov.budget.unbudgetedActual)}</td>
                        <td />
                        <td />
                      </tr>
                    )}
                    <tr>
                      <td>
                        <b>Total</b>
                      </td>
                      <td className="num">
                        <b>{money(ov.budget.totalBudget)}</b>
                      </td>
                      <td className="num">
                        <b>{money(ov.budget.totalActual)}</b>
                      </td>
                      <td className="num">
                        <b>{money(ov.budget.available)}</b>
                      </td>
                      <td />
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
            <div className="panel">
              <header>
                <h2>Ingresos del mes</h2>
              </header>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Fuente</th>
                      <th className="num">Neto proy.</th>
                      <th className="num">Bruto rec.</th>
                      <th className="num">Deducciones</th>
                      <th className="num">Neto rec.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ov.income.sources.map((s: any) => (
                      <tr key={s.id}>
                        <td>{s.name}</td>
                        <td className="num">{money(s.projectedNet, s.currency)}</td>
                        <td className="num">{money(s.receivedGrossPen)}</td>
                        <td className="num">{money(s.deductionsPen)}</td>
                        <td className="num">{money(s.receivedNetPen)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="muted small">Montos recibidos convertidos a PEN con los tipos de cambio actuales. Deducciones = comisiones, impuestos y mantenimiento ligados a la fuente.</p>
              <header style={{ marginTop: 10 }}>
                <h2>Patrimonio histórico</h2>
              </header>
              <div className={hv}>
                <Sparkline points={ov.history.map((h: any) => Number(h.pen))} />
              </div>
            </div>
          </div>
          <div className="panel">
            <header>
              <h2>Distribución de gastos</h2>
            </header>
            {Number(ov.budget.totalActual) === 0 ? (
              <Empty>Sin gastos registrados este mes.</Empty>
            ) : (
              ov.budget.items
                .filter((b: any) => Number(b.actual) > 0)
                .map((b: any) => (
                  <div key={b.id} className="row small" style={{ marginBottom: 3 }}>
                    <span style={{ width: 200 }} className="ellipsis">
                      {b.name}
                    </span>
                    <span className="grow">
                      <Progress value={(Number(b.actual) / Number(ov.budget.totalActual)) * 100} />
                    </span>
                    <span className="num" style={{ width: 90, textAlign: 'right' }}>
                      {money(b.actual)}
                    </span>
                  </div>
                ))
            )}
          </div>
        </div>
      )}

      {tab === 'accounts' && (
        <div className="panel">
          <header>
            <h2>Cuentas</h2>
            <AddButton
              label="Cuenta"
              title="Nueva cuenta"
              fields={accountFields(true)}
              initial={{ type: 'BANK', currency: 'PEN' }}
              onSubmit={(v) => m.mutate({ path: '/accounts', body: { ...v, balance: v.balance ?? '0' } })}
            />
          </header>
          {accounts.length === 0 && <Empty>Sin cuentas. Añade tus cuentas con su saldo real; no se inventan saldos.</Empty>}
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Cuenta</th>
                  <th>Tipo</th>
                  <th className="num">Saldo</th>
                  <th className="num">En PEN</th>
                  <th>Rend.</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {accounts.map((a) => {
                  const o = ov?.accounts.find((x: any) => x.id === a.id)
                  return (
                    <tr key={a.id} style={a.archived ? { opacity: 0.5 } : undefined}>
                      <td>
                        <b>{a.name}</b> <span className="muted">{a.institution}</span>
                      </td>
                      <td>{TYPE_LABEL[a.type]}</td>
                      <td className={'num' + hv}>{money(a.balance, a.currency)}</td>
                      <td className={'num' + hv}>{o ? money(o.penValue) : '—'}</td>
                      <td className="small">{a.yieldRate ? `${(Number(a.yieldRate) * 100).toFixed(2)}% ${a.yieldType ?? ''}` : '—'}</td>
                      <td className="num">
                        <button className="btn icon" title="Editar" onClick={() => setEditAcc(a)}>
                          <Pencil size={13} />
                        </button>
                        <button
                          className="btn icon"
                          title={a.archived ? 'Reactivar' : 'Archivar'}
                          onClick={() => m.mutate({ path: `/accounts/${a.id}`, method: 'PATCH', body: { archived: !a.archived } })}
                        >
                          <Archive size={13} />
                        </button>
                        <button className="btn icon" title="Eliminar (solo sin movimientos)" onClick={() => confirm('¿Eliminar cuenta?') && m.mutate({ path: `/accounts/${a.id}`, method: 'DELETE' })}>
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="muted small">Para corregir un saldo usa un movimiento "Ajuste de saldo". Editar la cuenta no cambia el saldo.</p>
          {editAcc && (
            <Modal title="Editar cuenta" onClose={() => setEditAcc(null)}>
              <EntityForm
                fields={accountFields(false)}
                initial={editAcc}
                onCancel={() => setEditAcc(null)}
                onSubmit={(v) => {
                  m.mutate({ path: `/accounts/${editAcc.id}`, method: 'PATCH', body: v })
                  setEditAcc(null)
                }}
              />
            </Modal>
          )}
        </div>
      )}

      {tab === 'tx' && (
        <div className="panel">
          <header>
            <h2>Movimientos de {month}</h2>
          </header>
          {txs.length === 0 && <Empty>Sin movimientos este mes. Los gastos en efectivo se registran como retiros por partida, no uno por uno.</Empty>}
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Tipo</th>
                  <th>Cuenta</th>
                  <th className="num">Monto</th>
                  <th>Detalle</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {txs.map((t) => (
                  <tr key={t.id}>
                    <td>{dateFmt(t.date)}</td>
                    <td>{TX_LABEL[t.type]}</td>
                    <td>
                      {t.account.name}
                      {t.toAccount && ` → ${t.toAccount.name}`}
                    </td>
                    <td className="num">
                      {money(t.amount, t.account.currency)}
                      {t.toAccount && ` → ${money(t.toAmount, t.toAccount.currency)}`}
                    </td>
                    <td className="small muted">{[t.description, t.budgetItem?.name, t.incomeSource?.name].filter(Boolean).join(' · ')}</td>
                    <td>
                      <button className="btn icon" onClick={() => confirm('¿Eliminar? Se revertirá el saldo.') && m.mutate({ path: `/transactions/${t.id}`, method: 'DELETE' })}>
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'plan' && (
        <div className="grid g2" style={{ alignItems: 'start' }}>
          <div className="panel">
            <header>
              <h2>Presupuesto mensual (PEN)</h2>
              <AddButton label="Partida" title="Nueva partida" fields={budgetFields} onSubmit={(v) => m.mutate({ path: '/budget-items', body: { ...v, sortOrder: budget.length } })} />
            </header>
            <table>
              <tbody>
                {budget.map((b) => (
                  <tr key={b.id}>
                    <td>{b.name}</td>
                    <td className="num">{money(b.monthlyAmount)}</td>
                    <td className="num">
                      <button className="btn icon" onClick={() => setEditItem({ path: `/budget-items/${b.id}`, fields: budgetFields, data: b })}>
                        <Pencil size={13} />
                      </button>
                      <button className="btn icon" onClick={() => confirm('¿Eliminar partida?') && m.mutate({ path: `/budget-items/${b.id}`, method: 'DELETE' })}>
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
                <tr>
                  <td>
                    <b>Total</b>
                  </td>
                  <td className="num">
                    <b>{money(budget.reduce((s, b) => s + Number(b.monthlyAmount), 0))}</b>
                  </td>
                  <td />
                </tr>
              </tbody>
            </table>
            <p className="muted small">Son presupuestos, no gastos realizados.</p>
          </div>
          <div className="stack">
            <div className="panel">
              <header>
                <h2>Ingresos proyectados</h2>
                <AddButton
                  label="Fuente"
                  title="Nueva fuente de ingreso"
                  fields={sourceFields}
                  initial={{ currency: 'PEN', active: true }}
                  onSubmit={(v) => m.mutate({ path: '/income-sources', body: v })}
                />
              </header>
              <table>
                <tbody>
                  {sources.map((s) => (
                    <tr key={s.id}>
                      <td>
                        {s.name}
                        {!s.active && <span className="tag">inactivo</span>}
                        <div className="muted small">{s.notes}</div>
                      </td>
                      <td className="num">
                        {money(s.grossAmount, s.currency)} bruto
                        {Number(s.deductionAmount) > 0 && (
                          <div className="muted small">
                            − {money(s.deductionAmount, s.currency)} = {money(Number(s.grossAmount) - Number(s.deductionAmount), s.currency)} neto
                          </div>
                        )}
                      </td>
                      <td className="num">
                        <button className="btn icon" onClick={() => setEditItem({ path: `/income-sources/${s.id}`, fields: sourceFields, data: s })}>
                          <Pencil size={13} />
                        </button>
                        <button className="btn icon" onClick={() => confirm('¿Eliminar fuente?') && m.mutate({ path: `/income-sources/${s.id}`, method: 'DELETE' })}>
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      {editItem && (
        <Modal title="Editar" onClose={() => setEditItem(null)}>
          <EntityForm
            fields={editItem.fields}
            initial={editItem.data}
            onCancel={() => setEditItem(null)}
            onSubmit={(v) => {
              m.mutate({ path: editItem.path, method: 'PATCH', body: v })
              setEditItem(null)
            }}
          />
        </Modal>
      )}

      {tab === 'rates' && <Rates rows={ov?.rates ?? []} />}
    </div>
  )
}

function Rates({ rows }: { rows: { currency: string; penPerUnit: string | null; updatedOn: string | null; note: string | null }[] }) {
  const m = useApi()
  const [edit, setEdit] = useState<string | null>(null)
  return (
    <div className="panel" style={{ maxWidth: 640 }}>
      <header>
        <h2>Tipos de cambio</h2>
        <button className="btn" disabled={m.isPending} onClick={() => m.mutate({ path: '/rates/refresh' })}>
          Actualizar ahora
        </button>
      </header>
      <table>
        <thead>
          <tr>
            <th>Moneda</th>
            <th className="num">1 unidad = PEN</th>
            <th>Actualizado</th>
            <th />
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>PEN</td>
            <td className="num">1.00</td>
            <td className="muted">base</td>
            <td />
          </tr>
          {rows.map((r) => (
            <tr key={r.currency}>
              <td>{r.currency}</td>
              <td className="num">{r.penPerUnit ?? <span className="warn">sin definir</span>}</td>
              <td>
                {r.updatedOn ?? '—'} <span className="muted small">{r.note}</span>
              </td>
              <td className="num">
                <button className="btn icon" onClick={() => setEdit(r.currency)}>
                  <Pencil size={13} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">Se actualizan solos cada día desde Yahoo Finance; también puedes editarlos a mano. USDC y USDT usan su propio par: no se asume paridad con USD.</p>
      {edit && (
        <Modal title={`Tipo de cambio ${edit}`} onClose={() => setEdit(null)}>
          <EntityForm
            fields={[
              { name: 'penPerUnit', label: `1 ${edit} = ? PEN`, type: 'money', required: true },
              { name: 'updatedOn', label: 'Fecha de actualización', type: 'date', required: true },
              { name: 'note', label: 'Fuente / nota' },
            ]}
            initial={{ ...(rows.find((r) => r.currency === edit) ?? {}), updatedOn: today() }}
            onCancel={() => setEdit(null)}
            onSubmit={(v) => {
              m.mutate({ path: `/rates/${edit}`, method: 'PUT', body: v })
              setEdit(null)
            }}
          />
        </Modal>
      )}
    </div>
  )
}
