import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { api, dateFmt, money, useApi, type Goal, type Task } from '../lib'
import { useCategories, TaskRow } from '../tasks'
import { AddButton, Empty, EntityForm, Modal, Progress } from '../ui'

const STATUS = [
  { value: 'ACTIVE', label: 'Activa' },
  { value: 'PAUSED', label: 'En pausa' },
  { value: 'DONE', label: 'Lograda' },
]
const goalFields = [
  { name: 'title', label: 'Meta', required: true },
  { name: 'status', label: 'Estado', type: 'select' as const, required: true, options: STATUS },
  { name: 'progress', label: 'Progreso (%)', type: 'int' as const },
  { name: 'deadline', label: 'Fecha límite', type: 'date' as const },
  { name: 'estimatedBudget', label: 'Presupuesto estimado (PEN)', type: 'money' as const },
  { name: 'notes', label: 'Notas', type: 'textarea' as const },
]

function GoalCard({ g }: { g: Goal }) {
  const m = useApi()
  const [edit, setEdit] = useState(false)
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const tasks = useQuery<Task[]>({ queryKey: ['tasks', 'goal', g.id], queryFn: () => api(`/tasks?goalId=${g.id}`), enabled: open })
  return (
    <div className="item" style={{ display: 'block' }}>
      <div className="row">
        <button className="btn icon" onClick={() => setOpen((o) => !o)} aria-label="Tareas">
          <Plus size={13} style={{ transform: open ? 'rotate(45deg)' : undefined }} />
        </button>
        <span className={'grow' + (g.status === 'DONE' ? ' muted' : '')} style={g.status === 'DONE' ? { textDecoration: 'line-through' } : undefined}>
          {g.title}
        </span>
        {g.status === 'PAUSED' && <span className="tag">pausa</span>}
        {g.deadline && <span className="tag">{dateFmt(g.deadline)}</span>}
        {g.estimatedBudget && <span className="tag">{money(g.estimatedBudget)}</span>}
        <span className="tag">
          {g.tasks.filter((t) => t.completedAt).length}/{g.tasks.length} tareas
        </span>
        <span style={{ width: 64 }}>
          <Progress value={g.progress} />
        </span>
        <span className="small muted" style={{ width: 28, textAlign: 'right' }}>
          {g.progress}%
        </span>
        <button className="btn icon" onClick={() => setEdit(true)}>
          <Pencil size={13} />
        </button>
        <button className="btn icon" onClick={() => confirm('¿Eliminar meta?') && m.mutate({ path: `/goals/${g.id}`, method: 'DELETE' })}>
          <Trash2 size={13} />
        </button>
      </div>
      {g.notes && (
        <div className="small muted" style={{ paddingLeft: 30 }}>
          {g.notes}
        </div>
      )}
      {open && (
        <div style={{ padding: '6px 0 2px 26px' }}>
          {(tasks.data ?? []).map((t) => (
            <TaskRow key={t.id} t={t} />
          ))}
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault()
              if (title.trim()) {
                m.mutate({ path: '/tasks', body: { title: title.trim(), goalId: g.id } })
                setTitle('')
              }
            }}
          >
            <input type="text" className="grow" placeholder="Nueva tarea para esta meta…" value={title} onChange={(e) => setTitle(e.target.value)} />
            <button className="btn">Añadir</button>
          </form>
        </div>
      )}
      {edit && (
        <Modal title="Editar meta" onClose={() => setEdit(false)}>
          <EntityForm
            fields={goalFields}
            initial={g}
            onCancel={() => setEdit(false)}
            onSubmit={(v) => {
              m.mutate({ path: `/goals/${g.id}`, method: 'PATCH', body: v })
              setEdit(false)
            }}
          />
        </Modal>
      )}
    </div>
  )
}

export default function Areas() {
  const m = useApi()
  const cats = useCategories().data ?? []
  const goals = useQuery<Goal[]>({ queryKey: ['goals'], queryFn: () => api('/goals') }).data ?? []
  const [renaming, setRenaming] = useState<string | null>(null)
  return (
    <div className="page">
      <div className="page-head">
        <h1>Áreas y metas</h1>
        <span className="spacer" />
        <AddButton
          label="Categoría"
          title="Nueva categoría"
          fields={[{ name: 'name', label: 'Nombre', required: true }]}
          onSubmit={(v) => m.mutate({ path: '/categories', body: { ...v, sortOrder: cats.length } })}
        />
      </div>
      <div className="grid g2" style={{ alignItems: 'start' }}>
        {cats.map((c) => {
          const mine = goals.filter((g) => g.categoryId === c.id)
          const active = mine.filter((g) => g.status === 'ACTIVE')
          return (
            <section key={c.id} className="panel">
              <header>
                <h2>{c.name}</h2>
                <span className="muted small">{active.length} activas</span>
                <AddButton
                  icon
                  label="Meta"
                  title={`Nueva meta · ${c.name}`}
                  fields={goalFields}
                  initial={{ status: 'ACTIVE', progress: 0 }}
                  onSubmit={(v) => m.mutate({ path: '/goals', body: { ...v, categoryId: c.id } })}
                />
                <button className="btn icon" onClick={() => setRenaming(c.id)}>
                  <Pencil size={13} />
                </button>
                <button className="btn icon" onClick={() => confirm(`¿Eliminar "${c.name}" y sus metas?`) && m.mutate({ path: `/categories/${c.id}`, method: 'DELETE' })}>
                  <Trash2 size={13} />
                </button>
              </header>
              {mine.length === 0 && <Empty>Sin metas.</Empty>}
              {mine.map((g) => (
                <GoalCard key={g.id} g={g} />
              ))}
              {renaming === c.id && (
                <Modal title="Renombrar categoría" onClose={() => setRenaming(null)}>
                  <EntityForm
                    fields={[{ name: 'name', label: 'Nombre', required: true }]}
                    initial={c}
                    onCancel={() => setRenaming(null)}
                    onSubmit={(v) => {
                      m.mutate({ path: `/categories/${c.id}`, method: 'PATCH', body: v })
                      setRenaming(null)
                    }}
                  />
                </Modal>
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}
