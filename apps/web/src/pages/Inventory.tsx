import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Pencil, Trash2 } from 'lucide-react'
import { api, dateFmt, money, useApi } from '../lib'
import { useCategories } from '../tasks'
import { AddButton, Empty, EntityForm, Modal, Tabs, type FieldDef } from '../ui'

function Item({ it, cats }: { it: any; cats: { id: string; name: string }[] }) {
  const m = useApi()
  const [edit, setEdit] = useState(false)
  const maintFields: FieldDef[] = [
    { name: 'date', label: 'Fecha', type: 'date', required: true },
    { name: 'description', label: 'Descripción', required: true },
    { name: 'cost', label: 'Costo (PEN)', type: 'money' },
    { name: 'nextDate', label: 'Próxima fecha', type: 'date' },
  ]
  const fields: FieldDef[] = [
    { name: 'name', label: 'Nombre', required: true },
    { name: 'categoryId', label: 'Categoría', type: 'select', options: cats.map((c) => ({ value: c.id, label: c.name })) },
    { name: 'purchaseDate', label: 'Fecha de compra', type: 'date' },
    { name: 'notes', label: 'Notas', type: 'textarea' },
  ]
  return (
    <div className="panel">
      <header>
        <h3>{it.name}</h3>
        <AddButton label="Mantenimiento" title={`Mantenimiento · ${it.name}`} fields={maintFields} onSubmit={(v) => m.mutate({ path: '/maintenance', body: { ...v, itemId: it.id } })} />
        <button className="btn icon" onClick={() => setEdit(true)}>
          <Pencil size={13} />
        </button>
        <button className="btn icon" onClick={() => confirm('¿Eliminar?') && m.mutate({ path: `/inventory/${it.id}`, method: 'DELETE' })}>
          <Trash2 size={13} />
        </button>
      </header>
      {(it.notes || it.purchaseDate) && (
        <div className="muted small">
          {dateFmt(it.purchaseDate)} {it.notes}
        </div>
      )}
      {it.maintenance.length === 0 ? (
        <Empty>Sin mantenimientos registrados.</Empty>
      ) : (
        <table>
          <tbody>
            {it.maintenance.map((x: any) => (
              <tr key={x.id}>
                <td>{dateFmt(x.date)}</td>
                <td>
                  {x.description}
                  {x.nextDate && <span className="tag">próx. {dateFmt(x.nextDate)}</span>}
                </td>
                <td className="num">{x.cost ? money(x.cost) : ''}</td>
                <td>
                  <button className="btn icon" onClick={() => m.mutate({ path: `/maintenance/${x.id}`, method: 'DELETE' })}>
                    <Trash2 size={12} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {edit && (
        <Modal title="Editar" onClose={() => setEdit(false)}>
          <EntityForm
            fields={fields}
            initial={it}
            onCancel={() => setEdit(false)}
            onSubmit={(v) => {
              m.mutate({ path: `/inventory/${it.id}`, method: 'PATCH', body: v })
              setEdit(false)
            }}
          />
        </Modal>
      )}
    </div>
  )
}

function Generic({ path, title, fields, initial, cols, banner }: { path: string; title: string; fields: FieldDef[]; initial?: any; cols: (r: any) => React.ReactNode[]; banner?: string }) {
  const m = useApi()
  const rows = useQuery<any[]>({ queryKey: [path], queryFn: () => api(path) }).data ?? []
  const [edit, setEdit] = useState<any>(null)
  return (
    <div className="panel">
      <header>
        <h2>{title}</h2>
        <AddButton label="Añadir" title={title} fields={fields} initial={initial} onSubmit={(v) => m.mutate({ path, body: v })} />
      </header>
      {banner && (
        <p className="warn small" style={{ marginTop: 0 }}>
          {banner}
        </p>
      )}
      {rows.length === 0 && <Empty>Vacío.</Empty>}
      <div className="table-wrap">
        <table>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                {cols(r).map((c, i) => (
                  <td key={i}>{c}</td>
                ))}
                <td className="num">
                  <button className="btn icon" onClick={() => setEdit(r)}>
                    <Pencil size={13} />
                  </button>
                  <button className="btn icon" onClick={() => confirm('¿Eliminar?') && m.mutate({ path: `${path}/${r.id}`, method: 'DELETE' })}>
                    <Trash2 size={13} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {edit && (
        <Modal title="Editar" onClose={() => setEdit(null)}>
          <EntityForm
            fields={fields}
            initial={edit}
            onCancel={() => setEdit(null)}
            onSubmit={(v) => {
              m.mutate({ path: `${path}/${edit.id}`, method: 'PATCH', body: v })
              setEdit(null)
            }}
          />
        </Modal>
      )}
    </div>
  )
}

const yes = (b: boolean) => <span className={b ? 'pos' : 'warn'}>{b ? 'sí' : 'no'}</span>

export default function Inventory() {
  const [tab, setTab] = useState<'items' | 'digital' | 'health'>('items')
  const cats = useCategories().data ?? []
  const m = useApi()
  const items = useQuery<any[]>({ queryKey: ['/inventory'], queryFn: () => api('/inventory') }).data ?? []
  return (
    <div className="page">
      <div className="page-head">
        <h1>Inventario</h1>
      </div>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'items', label: 'Pertenencias y mantenimiento' },
          { id: 'digital', label: 'Cuentas digitales' },
          { id: 'health', label: 'Medicamentos y suplementos' },
        ]}
      />
      {tab === 'items' && (
        <div className="stack">
          <div>
            <AddButton
              label="Pertenencia"
              title="Nueva pertenencia"
              fields={[
                { name: 'name', label: 'Nombre', required: true },
                { name: 'categoryId', label: 'Categoría', type: 'select', options: cats.map((c) => ({ value: c.id, label: c.name })) },
                { name: 'purchaseDate', label: 'Fecha de compra', type: 'date' },
                { name: 'notes', label: 'Notas', type: 'textarea' },
              ]}
              onSubmit={(v) => m.mutate({ path: '/inventory', body: v })}
            />
          </div>
          <div className="grid g2" style={{ alignItems: 'start' }}>
            {items.map((it) => (
              <Item key={it.id} it={it} cats={cats} />
            ))}
          </div>
        </div>
      )}
      {tab === 'digital' && (
        <Generic
          path="/digital-accounts"
          title="Cuentas digitales"
          banner="Solo inventario. Nunca guardes contraseñas, códigos de recuperación ni secretos aquí."
          fields={[
            { name: 'service', label: 'Servicio', required: true },
            { name: 'identifier', label: 'Usuario / correo (no secreto)' },
            { name: 'uniquePassword', label: 'Contraseña única y en gestor', type: 'checkbox' },
            { name: 'twoFactor', label: '2FA activado', type: 'checkbox' },
            { name: 'recoveryOk', label: 'Recuperación organizada', type: 'checkbox' },
            { name: 'sessionsReview', label: 'Última revisión de sesiones', type: 'date' },
            { name: 'notes', label: 'Notas', type: 'textarea' },
          ]}
          cols={(r) => [
            <b>{r.service}</b>,
            <span className="muted">{r.identifier}</span>,
            <>Única: {yes(r.uniquePassword)}</>,
            <>2FA: {yes(r.twoFactor)}</>,
            <>Recup.: {yes(r.recoveryOk)}</>,
            <span className="small muted">{r.sessionsReview ? `sesiones ${dateFmt(r.sessionsReview)}` : ''}</span>,
          ]}
        />
      )}
      {tab === 'health' && (
        <Generic
          path="/health-items"
          title="Medicamentos y suplementos actuales"
          initial={{ kind: 'SUPPLEMENT', active: true }}
          banner="Registro informativo. Esta app no sugiere cambios de dosis."
          fields={[
            { name: 'name', label: 'Nombre', required: true },
            {
              name: 'kind',
              label: 'Tipo',
              type: 'select',
              required: true,
              options: [
                { value: 'MEDICATION', label: 'Medicamento' },
                { value: 'SUPPLEMENT', label: 'Suplemento' },
              ],
            },
            { name: 'dose', label: 'Dosis (según indicación)' },
            { name: 'notes', label: 'Notas', type: 'textarea' },
            { name: 'active', label: 'Actual', type: 'checkbox' },
          ]}
          cols={(r) => [
            <b>{r.name}</b>,
            r.kind === 'MEDICATION' ? 'Medicamento' : 'Suplemento',
            r.dose,
            <span className="muted small">{r.notes}</span>,
            r.active ? '' : <span className="tag">inactivo</span>,
          ]}
        />
      )}
    </div>
  )
}
