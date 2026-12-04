import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Archive, Trash2 } from 'lucide-react'
import { api, useApi } from '../lib'
import { useCategories } from '../tasks'
import { AddButton, Empty } from '../ui'

export default function Projects() {
  const m = useApi()
  const cats = useCategories().data ?? []
  const projects = useQuery<any[]>({ queryKey: ['projects'], queryFn: () => api('/projects') }).data ?? []
  return (
    <div className="page" style={{ maxWidth: 760 }}>
      <div className="page-head">
        <h1>Proyectos</h1>
        <span className="spacer" />
        <AddButton
          label="Proyecto"
          title="Nuevo proyecto"
          fields={[
            { name: 'name', label: 'Nombre', required: true },
            { name: 'description', label: 'Descripción', type: 'textarea' },
            { name: 'categoryId', label: 'Categoría', type: 'select', options: cats.map((c) => ({ value: c.id, label: c.name })) },
          ]}
          onSubmit={(v) => m.mutate({ path: '/projects', body: v })}
        />
      </div>
      <div className="panel">
        {projects.length === 0 && <Empty>Sin proyectos. Cada proyecto tiene su propio tablero Kanban.</Empty>}
        {projects.map((p) => (
          <div key={p.id} className="item" style={p.status !== 'ACTIVE' ? { opacity: 0.55 } : undefined}>
            <Link to={`/projects/${p.id}`} className="grow">
              {p.name}
            </Link>
            <span className="tag">{p._count.tasks} tareas</span>
            {p.status !== 'ACTIVE' && <span className="tag">{p.status === 'DONE' ? 'terminado' : 'archivado'}</span>}
            <button
              className="btn icon"
              title={p.status === 'ACTIVE' ? 'Archivar' : 'Reactivar'}
              onClick={() => m.mutate({ path: `/projects/${p.id}`, method: 'PATCH', body: { status: p.status === 'ACTIVE' ? 'ARCHIVED' : 'ACTIVE' } })}
            >
              <Archive size={13} />
            </button>
            <button className="btn icon" onClick={() => confirm(`¿Eliminar "${p.name}" y todas sus tareas?`) && m.mutate({ path: `/projects/${p.id}`, method: 'DELETE' })}>
              <Trash2 size={13} />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
