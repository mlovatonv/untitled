import { useState, type ReactNode } from 'react'
import { Eye, EyeOff, Plus, X } from 'lucide-react'

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-label={title}>
        <div className="row" style={{ marginBottom: 10 }}>
          <h1 className="grow">{title}</h1>
          <button className="btn icon" onClick={onClose} aria-label="Cerrar">
            <X size={15} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export type FieldDef = {
  name: string
  label: string
  type?: 'text' | 'textarea' | 'int' | 'money' | 'select' | 'date' | 'checkbox'
  options?: { value: string; label: string }[]
  required?: boolean
  hint?: string
  nullable?: boolean
}

/** Small config-driven form. Empty strings become null; int -> number; money stays a decimal string. */
export function EntityForm({
  fields,
  initial = {},
  onSubmit,
  submitLabel = 'Guardar',
  onCancel,
}: {
  fields: FieldDef[]
  initial?: Record<string, any>
  onSubmit: (v: Record<string, any>) => void
  submitLabel?: string
  onCancel?: () => void
}) {
  const [v, setV] = useState<Record<string, any>>(() =>
    Object.fromEntries(fields.map((f) => [f.name, f.type === 'date' ? (initial[f.name] ?? '').slice(0, 10) : (initial[f.name] ?? (f.type === 'checkbox' ? false : ''))])),
  )
  const set = (k: string, val: any) => setV((s) => ({ ...s, [k]: val }))
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const out: Record<string, any> = {}
    for (const f of fields) {
      const x = v[f.name]
      out[f.name] = f.type === 'checkbox' ? !!x : x === '' ? null : f.type === 'int' ? Number(x) : x
    }
    onSubmit(out)
  }
  return (
    <form className="form" onSubmit={submit}>
      {fields.map((f) => (
        <div key={f.name} className={'field' + (f.type === 'checkbox' ? ' check' : '')}>
          {f.type === 'checkbox' ? (
            <>
              <input id={f.name} type="checkbox" checked={!!v[f.name]} onChange={(e) => set(f.name, e.target.checked)} />
              <label htmlFor={f.name}>{f.label}</label>
            </>
          ) : (
            <>
              <label htmlFor={f.name}>
                {f.label}
                {f.hint && <span className="muted"> · {f.hint}</span>}
              </label>
              {f.type === 'textarea' ? (
                <textarea id={f.name} value={v[f.name]} onChange={(e) => set(f.name, e.target.value)} />
              ) : f.type === 'select' ? (
                <select id={f.name} value={v[f.name]} required={f.required} onChange={(e) => set(f.name, e.target.value)}>
                  {!f.required && <option value="">—</option>}
                  {f.options!.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id={f.name}
                  type={f.type === 'date' ? 'date' : f.type === 'int' ? 'number' : 'text'}
                  inputMode={f.type === 'money' ? 'decimal' : undefined}
                  pattern={f.type === 'money' ? '-?[0-9]*[.]?[0-9]*' : undefined}
                  value={v[f.name]}
                  required={f.required}
                  onChange={(e) => set(f.name, e.target.value)}
                />
              )}
            </>
          )}
        </div>
      ))}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel}>
            Cancelar
          </button>
        )}
        <button className="btn primary" type="submit">
          {submitLabel}
        </button>
      </div>
    </form>
  )
}

/** Button that opens a modal form. */
export function AddButton({
  label,
  title,
  fields,
  initial,
  onSubmit,
  icon = true,
}: {
  label?: string
  title: string
  fields: FieldDef[]
  initial?: Record<string, any>
  onSubmit: (v: Record<string, any>) => void
  icon?: boolean
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className="btn" onClick={() => setOpen(true)}>
        {icon && <Plus size={13} />}
        {label}
      </button>
      {open && (
        <Modal title={title} onClose={() => setOpen(false)}>
          <EntityForm
            fields={fields}
            initial={initial}
            onCancel={() => setOpen(false)}
            onSubmit={(v) => {
              onSubmit(v)
              setOpen(false)
            }}
          />
        </Modal>
      )}
    </>
  )
}

export function Progress({ value, over }: { value: number; over?: boolean }) {
  return (
    <div className={'bar' + (over ? ' over' : '')}>
      <i style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  )
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string }[]; value: T; onChange: (t: T) => void }) {
  return (
    <div className="tabs">
      {tabs.map((t) => (
        <button key={t.id} className={'tab' + (t.id === value ? ' active' : '')} onClick={() => onChange(t.id)}>
          {t.label}
        </button>
      ))}
    </div>
  )
}

/** Value that can be hidden; preference persists locally (browser only). */
export function useHidden(key: string) {
  const read = () => {
    try {
      return localStorage.getItem(key) === '1'
    } catch {
      return false
    }
  }
  const [hidden, setHidden] = useState(read)
  const toggle = () =>
    setHidden((h) => {
      const n = !h
      try {
        localStorage.setItem(key, n ? '1' : '0')
      } catch {
        /* ignore */
      }
      return n
    })
  return { hidden, toggle }
}
export function EyeToggle({ hidden, toggle }: { hidden: boolean; toggle: () => void }) {
  return (
    <button className="btn icon" onClick={toggle} aria-label={hidden ? 'Mostrar' : 'Ocultar'}>
      {hidden ? <EyeOff size={14} /> : <Eye size={14} />}
    </button>
  )
}

export const Empty = ({ children }: { children: ReactNode }) => (
  <div className="muted small" style={{ padding: '6px 2px' }}>
    {children}
  </div>
)
