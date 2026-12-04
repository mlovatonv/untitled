import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { DndContext, DragOverlay, PointerSensor, closestCorners, useDroppable, useSensor, useSensors, type DragEndEvent, type DragOverEvent, type DragStartEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ArrowLeft, ArrowRight, Check, Flag, Pencil, Plus, Trash2 } from 'lucide-react'
import { api, dateFmt, money, useApi, type Task } from '../lib'
import { TaskModal } from '../tasks'

function Card({ t, onOpen }: { t: Task; onOpen?: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: t.id })
  const subs = t.subtasks ?? []
  return (
    <div
      ref={setNodeRef}
      className={'card' + (t.dueDate ? ' has-due' : '')}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 }}
      {...attributes}
      {...listeners}
      onClick={onOpen}
    >
      <div className="title">{t.title}</div>
      <div className="row wrap" style={{ marginTop: 2 }}>
        {t.priorityOrder != null && <Flag size={11} color="var(--orange)" />}
        {t.dueDate && <span className="tag">{dateFmt(t.dueDate)}</span>}
        {t.estimatedCost && <span className="tag">{money(t.estimatedCost)}</span>}
        {subs.length > 0 && (
          <span className="tag">
            {subs.filter((s) => s.completedAt).length}/{subs.length}
          </span>
        )}
        {t.goal && (
          <span className="tag ellipsis" style={{ maxWidth: 120 }}>
            {t.goal.title}
          </span>
        )}
      </div>
    </div>
  )
}

function Column({ col, ids, byId, n, total, onOpen, projectId }: any) {
  const m = useApi()
  const { setNodeRef } = useDroppable({ id: col.id })
  const [title, setTitle] = useState('')
  return (
    <div className="col">
      <header>
        <h3>
          {col.name} <span className="muted small">{ids.length}</span>
        </h3>
        {col.isDone && <Check size={12} color="var(--green)" />}
        <button
          className="btn icon"
          title="Renombrar"
          onClick={() => {
            const name = prompt('Nombre de la columna', col.name)
            if (name?.trim()) m.mutate({ path: `/columns/${col.id}`, method: 'PATCH', body: { name: name.trim() } })
          }}
        >
          <Pencil size={12} />
        </button>
        <button
          className="btn icon"
          title={col.isDone ? 'Ya no es columna "hecho"' : 'Marcar como columna "hecho"'}
          onClick={() => m.mutate({ path: `/columns/${col.id}`, method: 'PATCH', body: { isDone: !col.isDone } })}
        >
          <Check size={12} />
        </button>
        <button className="btn icon" title="Mover a la izquierda" disabled={n === 0} onClick={() => onOpen('left', col.id)}>
          <ArrowLeft size={12} />
        </button>
        <button className="btn icon" title="Mover a la derecha" disabled={n === total - 1} onClick={() => onOpen('right', col.id)}>
          <ArrowRight size={12} />
        </button>
        <button className="btn icon" title="Eliminar columna" onClick={() => confirm('¿Eliminar columna vacía?') && m.mutate({ path: `/columns/${col.id}`, method: 'DELETE' })}>
          <Trash2 size={12} />
        </button>
      </header>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <div ref={setNodeRef} style={{ minHeight: 24 }}>
          {ids.map((id: string) => byId[id] && <Card key={id} t={byId[id]} onOpen={() => onOpen('task', id)} />)}
        </div>
      </SortableContext>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (title.trim()) {
            m.mutate({ path: '/tasks', body: { title: title.trim(), projectId, columnId: col.id } })
            setTitle('')
          }
        }}
      >
        <input type="text" style={{ width: '100%' }} placeholder="+ Tarea" value={title} onChange={(e) => setTitle(e.target.value)} />
      </form>
    </div>
  )
}

export default function Board() {
  const { id } = useParams()
  const qc = useQueryClient()
  const m = useApi()
  const { data: project } = useQuery({ queryKey: ['project', id], queryFn: () => api(`/projects/${id}`) })
  const [cols, setCols] = useState<Record<string, string[]>>({})
  const [active, setActive] = useState<string | null>(null)
  const [openTask, setOpenTask] = useState<Task | null>(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  const byId: Record<string, Task> = {}
  project?.columns.forEach((c: any) => c.tasks.forEach((t: Task) => (byId[t.id] = t)))
  useEffect(() => {
    if (project) setCols(Object.fromEntries(project.columns.map((c: any) => [c.id, c.tasks.map((t: Task) => t.id)])))
  }, [project])
  if (!project) return <div className="muted">Cargando…</div>

  const findCol = (x: string) => (x in cols ? x : Object.keys(cols).find((k) => cols[k].includes(x)))
  const onOver = (e: DragOverEvent) => {
    const from = findCol(String(e.active.id)),
      to = e.over && findCol(String(e.over.id))
    if (!from || !to || from === to) return
    setCols((s) => {
      const overIdx = s[to].indexOf(String(e.over!.id))
      const at = overIdx >= 0 ? overIdx : s[to].length
      return { ...s, [from]: s[from].filter((i) => i !== e.active.id), [to]: [...s[to].slice(0, at), String(e.active.id), ...s[to].slice(at)] }
    })
  }
  const onEnd = (e: DragEndEvent) => {
    setActive(null)
    const from = findCol(String(e.active.id))
    const to = e.over && findCol(String(e.over.id))
    let next = cols
    if (from && to && from === to) {
      const a = cols[from].indexOf(String(e.active.id)),
        b = cols[to].indexOf(String(e.over!.id))
      if (a !== b && b >= 0) next = { ...cols, [from]: arrayMove(cols[from], a, b) }
    }
    setCols(next)
    api('/kanban/reorder', 'POST', { columns: Object.entries(next).map(([columnId, taskIds]) => ({ columnId, taskIds })) }).then(() => qc.invalidateQueries())
  }
  const order: string[] = project.columns.map((c: any) => c.id)
  const act = (kind: string, cid: string) => {
    if (kind === 'task') return setOpenTask(byId[cid])
    const i = order.indexOf(cid),
      j = kind === 'left' ? i - 1 : i + 1
    const ids = arrayMove(order, i, j)
    m.mutate({ path: `/projects/${id}/columns/reorder`, body: { ids } })
  }
  return (
    <div className="page" style={{ maxWidth: 'none' }}>
      <div className="page-head">
        <Link to="/projects" className="btn icon">
          <ArrowLeft size={15} />
        </Link>
        <h1>{project.name}</h1>
        <span className="muted small grow">{project.description}</span>
        <button
          className="btn"
          onClick={() => {
            const name = prompt('Nombre de la nueva columna')
            if (name?.trim()) m.mutate({ path: `/projects/${id}/columns`, body: { name: name.trim() } })
          }}
        >
          <Plus size={13} />
          Columna
        </button>
      </div>
      <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={(e: DragStartEvent) => setActive(String(e.active.id))} onDragOver={onOver} onDragEnd={onEnd}>
        <div className="board">
          {project.columns.map((c: any, i: number) => (
            <Column key={c.id} col={c} ids={cols[c.id] ?? []} byId={byId} n={i} total={project.columns.length} onOpen={act} projectId={id} />
          ))}
        </div>
        <DragOverlay>{active && byId[active] ? <Card t={byId[active]} /> : null}</DragOverlay>
      </DndContext>
      {openTask && <TaskModal task={openTask} onClose={() => setOpenTask(null)} />}
    </div>
  )
}
