import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Flag, GripVertical, Pencil, Trash2 } from 'lucide-react'
import { api, dateFmt, money, useApi, type Category, type Goal, type Task } from './lib'
import { Empty, EntityForm, Modal } from './ui'

export const useCategories = () => useQuery<Category[]>({ queryKey: ['categories'], queryFn: () => api('/categories') })

export function TaskModal({ task, onClose }: { task: Task; onClose: () => void }) {
  const m = useApi()
  const cats = useCategories().data ?? []
  const goals = useQuery<Goal[]>({ queryKey: ['goals'], queryFn: () => api('/goals') }).data ?? []
  const projects = useQuery<{ id: string; name: string }[]>({ queryKey: ['projects'], queryFn: () => api('/projects') }).data ?? []
  const [sub, setSub] = useState('')
  return (
    <Modal title="Tarea" onClose={onClose} wide>
      <EntityForm
        initial={{ ...task }}
        fields={[
          { name: 'title', label: 'Título', required: true },
          { name: 'notes', label: 'Notas', type: 'textarea' },
          { name: 'categoryId', label: 'Categoría', type: 'select', options: cats.map((c) => ({ value: c.id, label: c.name })) },
          { name: 'goalId', label: 'Meta', type: 'select', options: goals.map((g) => ({ value: g.id, label: g.title })) },
          { name: 'projectId', label: 'Proyecto', type: 'select', options: projects.map((p) => ({ value: p.id, label: p.name })) },
          { name: 'dueDate', label: 'Fecha límite', type: 'date' },
          { name: 'estimatedCost', label: 'Costo estimado (PEN)', type: 'money' },
        ]}
        onCancel={onClose}
        onSubmit={(v) => {
          m.mutate({ path: `/tasks/${task.id}`, method: 'PATCH', body: v })
          onClose()
        }}
      />
      <h2 style={{ margin: '12px 0 6px' }}>Subtareas</h2>
      {(task.subtasks ?? []).map((s) => (
        <div key={s.id} className={'item' + (s.completedAt ? ' done' : '')}>
          <input type="checkbox" checked={!!s.completedAt} onChange={(e) => m.mutate({ path: `/tasks/${s.id}`, method: 'PATCH', body: { done: e.target.checked } }, { onSuccess: onClose })} />
          <span className="title grow">{s.title}</span>
          <button className="btn icon" onClick={() => m.mutate({ path: `/tasks/${s.id}`, method: 'DELETE' }, { onSuccess: onClose })}>
            <Trash2 size={13} />
          </button>
        </div>
      ))}
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          if (sub.trim()) m.mutate({ path: '/tasks', body: { title: sub.trim(), parentId: task.id } }, { onSuccess: onClose })
        }}
      >
        <input type="text" className="grow" placeholder="Nueva subtarea…" value={sub} onChange={(e) => setSub(e.target.value)} />
        <button className="btn">Añadir</button>
      </form>
      <p className="muted small">Cerrar y reabrir para ver cambios en subtareas.</p>
    </Modal>
  )
}

/** One row used for goal tasks and lists. */
export function TaskRow({ t, showCategory }: { t: Task; showCategory?: boolean }) {
  const m = useApi()
  const [edit, setEdit] = useState(false)
  const subs = t.subtasks ?? []
  return (
    <>
      <div className={'item' + (t.completedAt ? ' done' : '')}>
        <input type="checkbox" checked={!!t.completedAt} onChange={(e) => m.mutate({ path: `/tasks/${t.id}`, method: 'PATCH', body: { done: e.target.checked } })} />
        <span className="title grow ellipsis">{t.title}</span>
        {subs.length > 0 && (
          <span className="tag">
            {subs.filter((s) => s.completedAt).length}/{subs.length}
          </span>
        )}
        {showCategory && t.category && <span className="tag">{t.category.name}</span>}
        {t.dueDate && <span className="tag">{dateFmt(t.dueDate)}</span>}
        {t.estimatedCost && <span className="tag">{money(t.estimatedCost)}</span>}
        {!t.completedAt && (
          <button
            className={'btn icon' + (t.priorityOrder != null ? ' on' : '')}
            title="Prioridad global"
            onClick={() => m.mutate({ path: `/tasks/${t.id}`, method: 'PATCH', body: { priority: t.priorityOrder == null } })}
          >
            <Flag size={13} />
          </button>
        )}
        <button className="btn icon" onClick={() => setEdit(true)}>
          <Pencil size={13} />
        </button>
        <button className="btn icon" onClick={() => confirm('¿Eliminar tarea?') && m.mutate({ path: `/tasks/${t.id}`, method: 'DELETE' })}>
          <Trash2 size={13} />
        </button>
      </div>
      {edit && <TaskModal task={t} onClose={() => setEdit(false)} />}
    </>
  )
}

function SortableRow({ t }: { t: Task }) {
  const m = useApi()
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: t.id })
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 }} className="item">
      <span className="handle" {...attributes} {...listeners} aria-label="Reordenar">
        <GripVertical size={14} />
      </span>
      <input type="checkbox" onChange={() => m.mutate({ path: `/tasks/${t.id}`, method: 'PATCH', body: { done: true } })} />
      <span className="title grow ellipsis">{t.title}</span>
      {t.project && <span className="tag">{t.project.name}</span>}
      {t.category && <span className="tag">{t.category.name}</span>}
      {t.dueDate && <span className="tag">{dateFmt(t.dueDate)}</span>}
      <button className="btn icon" title="Quitar de prioridades" onClick={() => m.mutate({ path: `/tasks/${t.id}`, method: 'PATCH', body: { priority: false } })}>
        <Flag size={13} />
      </button>
    </div>
  )
}

/** Global priority list: drag to reorder, order persisted server-side. */
export function PriorityList({ limit }: { limit?: number }) {
  const qc = useQueryClient()
  const m = useApi()
  const { data = [] } = useQuery<Task[]>({ queryKey: ['priorities'], queryFn: () => api('/priorities') })
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const cats = useCategories().data ?? []
  const [title, setTitle] = useState('')
  const [cat, setCat] = useState('')
  const onEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return
    const from = data.findIndex((t) => t.id === e.active.id),
      to = data.findIndex((t) => t.id === e.over!.id)
    const next = arrayMove(data, from, to)
    qc.setQueryData(['priorities'], next) // optimistic
    api('/priorities/reorder', 'POST', { ids: next.map((t) => t.id) }).catch(() => qc.invalidateQueries({ queryKey: ['priorities'] }))
  }
  const shown = limit ? data.slice(0, limit) : data
  return (
    <div>
      {data.length === 0 && <Empty>Sin prioridades. Marca tareas con la bandera o añade una abajo.</Empty>}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onEnd}>
        <SortableContext items={data.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          {shown.map((t) => (
            <SortableRow key={t.id} t={t} />
          ))}
        </SortableContext>
      </DndContext>
      {limit && data.length > limit && <div className="muted small">+{data.length - limit} más en Prioridades</div>}
      <form
        className="row"
        style={{ marginTop: 6 }}
        onSubmit={(e) => {
          e.preventDefault()
          if (title.trim()) {
            m.mutate({ path: '/tasks', body: { title: title.trim(), categoryId: cat || null, priority: true } })
            setTitle('')
          }
        }}
      >
        <input type="text" className="grow" placeholder="Nueva prioridad…" value={title} onChange={(e) => setTitle(e.target.value)} />
        <select value={cat} onChange={(e) => setCat(e.target.value)} style={{ maxWidth: 130 }}>
          <option value="">Sin categoría</option>
          {cats.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <button className="btn">Añadir</button>
      </form>
    </div>
  )
}
