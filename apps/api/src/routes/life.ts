import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/db.js'
import { crud, dateStr, money, optNull, wrap } from '../lib/http.js'

const r = Router()

// Categories
r.use(
  '/categories',
  (() => {
    const c = crud(prisma.category, z.object({ name: z.string().min(1), sortOrder: z.number().int().optional() }), { orderBy: { sortOrder: 'asc' } })
    return c
  })(),
)

// Goals
const goalSchema = z.object({
  categoryId: z.string(),
  title: z.string().min(1),
  status: z.enum(['ACTIVE', 'PAUSED', 'DONE']).default('ACTIVE'),
  progress: z.number().int().min(0).max(100).default(0),
  deadline: optNull(dateStr),
  estimatedBudget: optNull(money),
  notes: optNull(z.string()),
})
r.use(
  '/goals',
  crud(prisma.goal, goalSchema as any, {
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    include: { tasks: { where: { parentId: null }, select: { id: true, title: true, completedAt: true } } },
  }),
)

// Simple inventories
r.use(
  '/inventory',
  crud(
    prisma.inventoryItem,
    z.object({
      name: z.string().min(1),
      categoryId: optNull(z.string()),
      purchaseDate: optNull(dateStr),
      notes: optNull(z.string()),
    }) as any,
    { orderBy: { name: 'asc' }, include: { maintenance: { orderBy: { date: 'desc' } } } },
  ),
)
r.use(
  '/maintenance',
  crud(
    prisma.maintenance,
    z.object({
      itemId: z.string(),
      date: dateStr,
      description: z.string().min(1),
      cost: optNull(money),
      nextDate: optNull(dateStr),
    }) as any,
    { orderBy: { date: 'desc' } },
  ),
)
r.use(
  '/digital-accounts',
  crud(
    prisma.digitalAccount,
    z.object({
      service: z.string().min(1),
      identifier: optNull(z.string()),
      uniquePassword: z.boolean().default(false),
      twoFactor: z.boolean().default(false),
      recoveryOk: z.boolean().default(false),
      sessionsReview: optNull(dateStr),
      notes: optNull(z.string()),
    }) as any,
    { orderBy: { service: 'asc' } },
  ),
)
r.use(
  '/health-items',
  crud(
    prisma.healthItem,
    z.object({
      name: z.string().min(1),
      kind: z.enum(['MEDICATION', 'SUPPLEMENT']),
      dose: optNull(z.string()),
      notes: optNull(z.string()),
      active: z.boolean().default(true),
    }) as any,
    { orderBy: { name: 'asc' } },
  ),
)

// Routines
r.get(
  '/routines',
  wrap(async (q, res) => {
    const keys = z
      .string()
      .transform((s) => s.split(','))
      .parse(q.query.keys ?? '')
    const routines = await prisma.routine.findMany({
      orderBy: { sortOrder: 'asc' },
      include: { items: { orderBy: { sortOrder: 'asc' }, include: { checks: { where: { periodKey: { in: keys } } } } } },
    })
    res.json(routines)
  }),
)
r.post(
  '/routines',
  wrap(async (q, res) => {
    const d = z.object({ name: z.string().min(1), frequency: z.enum(['DAILY', 'WEEKLY', 'MONTHLY']), essential: z.boolean().default(false) }).parse(q.body)
    res.status(201).json(await prisma.routine.create({ data: d }))
  }),
)
r.patch(
  '/routines/:id',
  wrap(async (q, res) => {
    const d = z
      .object({ name: z.string().min(1), frequency: z.enum(['DAILY', 'WEEKLY', 'MONTHLY']), essential: z.boolean() })
      .partial()
      .parse(q.body)
    res.json(await prisma.routine.update({ where: { id: q.params.id }, data: d }))
  }),
)
r.delete(
  '/routines/:id',
  wrap(async (q, res) => {
    await prisma.routine.delete({ where: { id: q.params.id } })
    res.status(204).end()
  }),
)
r.post(
  '/routines/:id/items',
  wrap(async (q, res) => {
    const { label } = z.object({ label: z.string().min(1) }).parse(q.body)
    const max = await prisma.routineItem.aggregate({ where: { routineId: q.params.id }, _max: { sortOrder: true } })
    res.status(201).json(await prisma.routineItem.create({ data: { routineId: q.params.id, label, sortOrder: (max._max.sortOrder ?? -1) + 1 } }))
  }),
)
r.delete(
  '/routine-items/:id',
  wrap(async (q, res) => {
    await prisma.routineItem.delete({ where: { id: q.params.id } })
    res.status(204).end()
  }),
)
r.post(
  '/routine-items/:id/toggle',
  wrap(async (q, res) => {
    const { periodKey } = z.object({ periodKey: z.string().min(4) }).parse(q.body)
    const where = { itemId_periodKey: { itemId: q.params.id, periodKey } }
    const existing = await prisma.routineCheck.findUnique({ where })
    if (existing) await prisma.routineCheck.delete({ where })
    else await prisma.routineCheck.create({ data: { itemId: q.params.id, periodKey } })
    res.json({ checked: !existing })
  }),
)

// Weekly review
const reviewSchema = z.object({ finance: optNull(z.string()), goals: optNull(z.string()), pending: optNull(z.string()), wellbeing: optNull(z.string()), nextPriorities: optNull(z.string()) })
r.get(
  '/reviews',
  wrap(async (_q, res) => res.json(await prisma.weeklyReview.findMany({ orderBy: { weekKey: 'desc' }, take: 20 }))),
)
r.get(
  '/reviews/:weekKey',
  wrap(async (q, res) => res.json((await prisma.weeklyReview.findUnique({ where: { weekKey: q.params.weekKey } })) ?? {})),
)
r.put(
  '/reviews/:weekKey',
  wrap(async (q, res) => {
    const data = reviewSchema.parse(q.body)
    res.json(await prisma.weeklyReview.upsert({ where: { weekKey: q.params.weekKey }, create: { weekKey: q.params.weekKey, ...data }, update: data }))
  }),
)

export default r
