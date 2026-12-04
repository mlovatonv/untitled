import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/db.js'
import { dateStr, HttpError, money, optNull, wrap } from '../lib/http.js'

const r = Router()

export const DEFAULT_COLUMNS = [
  { name: 'Backlog', isDone: false },
  { name: 'To do', isDone: false },
  { name: 'In progress', isDone: false },
  { name: 'Blocked', isDone: false },
  { name: 'Done', isDone: true },
]

const taskBase = z.object({
  title: z.string().min(1),
  notes: optNull(z.string()),
  categoryId: optNull(z.string()),
  goalId: optNull(z.string()),
  projectId: optNull(z.string()),
  columnId: optNull(z.string()),
  parentId: optNull(z.string()),
  dueDate: optNull(dateStr),
  estimatedCost: optNull(money),
})
const taskCreate = taskBase.extend({ priority: z.boolean().default(false) })
const taskPatch = taskBase.partial().extend({ priority: z.boolean().optional(), done: z.boolean().optional() })

const taskInclude = { subtasks: { orderBy: { createdAt: 'asc' as const } }, category: { select: { name: true } }, project: { select: { name: true } }, goal: { select: { title: true } } }

async function nextPriority() {
  const m = await prisma.task.aggregate({ _max: { priorityOrder: true } })
  return (m._max.priorityOrder ?? 0) + 1
}

r.get(
  '/tasks',
  wrap(async (q, res) => {
    const where: any = { parentId: null }
    for (const k of ['goalId', 'categoryId', 'projectId'] as const) if (typeof q.query[k] === 'string') where[k] = q.query[k]
    if (q.query.open === '1') where.completedAt = null
    res.json(
      await prisma.task.findMany({ where, include: taskInclude, orderBy: [{ completedAt: { sort: 'asc', nulls: 'first' } }, { dueDate: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }] }),
    )
  }),
)

r.post(
  '/tasks',
  wrap(async (q, res) => {
    const { priority, ...d } = taskCreate.parse(q.body)
    if (d.goalId && !d.categoryId) d.categoryId = (await prisma.goal.findUnique({ where: { id: d.goalId } }))?.categoryId ?? null
    if (d.parentId) {
      // subtasks inherit context and never enter lists by themselves
      const p = await prisma.task.findUniqueOrThrow({ where: { id: d.parentId } })
      d.projectId = p.projectId
      d.categoryId ??= p.categoryId
      d.goalId ??= p.goalId
      d.columnId = null
    } else if (d.projectId && !d.columnId) {
      d.columnId = (await prisma.kanbanColumn.findFirst({ where: { projectId: d.projectId, isDone: false }, orderBy: { sortOrder: 'asc' } }))?.id ?? null
    }
    const colMax = d.columnId ? ((await prisma.task.aggregate({ where: { columnId: d.columnId }, _max: { columnOrder: true } }))._max.columnOrder ?? -1) : -1
    const t = await prisma.task.create({
      data: { ...d, columnOrder: colMax + 1, priorityOrder: priority && !d.parentId ? await nextPriority() : null },
      include: taskInclude,
    })
    res.status(201).json(t)
  }),
)

r.patch(
  '/tasks/:id',
  wrap(async (q, res) => {
    const { priority, done, ...d } = taskPatch.parse(q.body)
    const cur = await prisma.task.findUniqueOrThrow({ where: { id: q.params.id } })
    const data: any = { ...d }
    if (priority === true && cur.priorityOrder == null && !cur.completedAt) data.priorityOrder = await nextPriority()
    if (priority === false) data.priorityOrder = null
    if (done !== undefined) {
      data.completedAt = done ? new Date() : null
      if (done) data.priorityOrder = null
      if (cur.projectId && !cur.parentId) {
        // keep kanban consistent with done state
        const col = await prisma.kanbanColumn.findFirst({ where: { projectId: cur.projectId, isDone: done }, orderBy: { sortOrder: 'asc' } })
        if (col) data.columnId = col.id
      }
    }
    res.json(await prisma.task.update({ where: { id: cur.id }, data, include: taskInclude }))
  }),
)
r.delete(
  '/tasks/:id',
  wrap(async (q, res) => {
    await prisma.task.delete({ where: { id: q.params.id } })
    res.status(204).end()
  }),
)

// Global priority list: every prioritized open task once, across categories and projects.
r.get(
  '/priorities',
  wrap(async (_q, res) => {
    res.json(
      await prisma.task.findMany({
        where: { priorityOrder: { not: null }, completedAt: null },
        orderBy: { priorityOrder: 'asc' },
        include: { category: { select: { name: true } }, project: { select: { name: true } } },
      }),
    )
  }),
)
r.post(
  '/priorities/reorder',
  wrap(async (q, res) => {
    const { ids } = z.object({ ids: z.array(z.string()) }).parse(q.body)
    await prisma.$transaction(ids.map((id, i) => prisma.task.update({ where: { id }, data: { priorityOrder: i + 1 } })))
    res.status(204).end()
  }),
)

// Kanban: client sends the final order of every affected column.
r.post(
  '/kanban/reorder',
  wrap(async (q, res) => {
    const { columns } = z.object({ columns: z.array(z.object({ columnId: z.string(), taskIds: z.array(z.string()) })) }).parse(q.body)
    const cols = await prisma.kanbanColumn.findMany({ where: { id: { in: columns.map((c) => c.columnId) } } })
    const doneIds = new Set(cols.filter((c) => c.isDone).map((c) => c.id))
    await prisma.$transaction(
      columns.flatMap((c) =>
        c.taskIds.map((id, i) => {
          const done = doneIds.has(c.columnId)
          return prisma.task.update({ where: { id }, data: { columnId: c.columnId, columnOrder: i, ...(done ? { completedAt: new Date(), priorityOrder: null } : { completedAt: null }) } })
        }),
      ),
    )
    res.status(204).end()
  }),
)

// Projects
r.get(
  '/projects',
  wrap(async (_q, res) => {
    const ps = await prisma.project.findMany({ orderBy: { createdAt: 'asc' }, include: { _count: { select: { tasks: { where: { parentId: null } } } } } })
    res.json(ps)
  }),
)
r.get(
  '/projects/:id',
  wrap(async (q, res) => {
    const p = await prisma.project.findUnique({
      where: { id: q.params.id },
      include: { columns: { orderBy: { sortOrder: 'asc' }, include: { tasks: { where: { parentId: null }, orderBy: { columnOrder: 'asc' }, include: taskInclude } } } },
    })
    if (!p) throw new HttpError(404, 'not found')
    res.json(p)
  }),
)
const projectSchema = z.object({ name: z.string().min(1), description: optNull(z.string()), categoryId: optNull(z.string()), status: z.enum(['ACTIVE', 'DONE', 'ARCHIVED']).optional() })
r.post(
  '/projects',
  wrap(async (q, res) => {
    const d = projectSchema.parse(q.body)
    res.status(201).json(await prisma.project.create({ data: { ...d, columns: { create: DEFAULT_COLUMNS.map((c, i) => ({ ...c, sortOrder: i })) } } }))
  }),
)
r.patch(
  '/projects/:id',
  wrap(async (q, res) => res.json(await prisma.project.update({ where: { id: q.params.id }, data: projectSchema.partial().parse(q.body) }))),
)
r.delete(
  '/projects/:id',
  wrap(async (q, res) => {
    await prisma.project.delete({ where: { id: q.params.id } })
    res.status(204).end()
  }),
)

// Columns
r.post(
  '/projects/:id/columns',
  wrap(async (q, res) => {
    const d = z.object({ name: z.string().min(1), isDone: z.boolean().default(false) }).parse(q.body)
    const max = await prisma.kanbanColumn.aggregate({ where: { projectId: q.params.id }, _max: { sortOrder: true } })
    res.status(201).json(await prisma.kanbanColumn.create({ data: { ...d, projectId: q.params.id, sortOrder: (max._max.sortOrder ?? -1) + 1 } }))
  }),
)
r.post(
  '/projects/:id/columns/reorder',
  wrap(async (q, res) => {
    const { ids } = z.object({ ids: z.array(z.string()) }).parse(q.body)
    await prisma.$transaction(ids.map((id, i) => prisma.kanbanColumn.update({ where: { id }, data: { sortOrder: i } })))
    res.status(204).end()
  }),
)
r.patch(
  '/columns/:id',
  wrap(async (q, res) =>
    res.json(
      await prisma.kanbanColumn.update({
        where: { id: q.params.id },
        data: z
          .object({ name: z.string().min(1), isDone: z.boolean() })
          .partial()
          .parse(q.body),
      }),
    ),
  ),
)
r.delete(
  '/columns/:id',
  wrap(async (q, res) => {
    const col = await prisma.kanbanColumn.findUniqueOrThrow({ where: { id: q.params.id } })
    if (await prisma.task.count({ where: { columnId: col.id } })) throw new HttpError(409, 'Column has tasks; move them first')
    await prisma.kanbanColumn.delete({ where: { id: col.id } })
    res.status(204).end()
  }),
)

export default r
