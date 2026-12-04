import { Router } from 'express'
import { prisma } from '../lib/db.js'
import { wrap } from '../lib/http.js'
import { buildOverview } from '../lib/overview.js'
import { monthKey, todayLima, weekKey } from '../lib/time.js'

const r = Router()

export const periodKeys = () => ({ DAILY: todayLima(), WEEKLY: weekKey(), MONTHLY: monthKey() })

r.get(
  '/dashboard',
  wrap(async (_q, res) => {
    const keys = periodKeys()
    const [fin, categories, priorities, upcoming, projects, routines] = await Promise.all([
      buildOverview(monthKey()),
      prisma.category.findMany({ orderBy: { sortOrder: 'asc' }, include: { goals: { where: { status: 'ACTIVE' }, select: { progress: true } } } }),
      prisma.task.findMany({
        where: { priorityOrder: { not: null }, completedAt: null },
        orderBy: { priorityOrder: 'asc' },
        take: 10,
        include: { category: { select: { name: true } }, project: { select: { name: true } } },
      }),
      prisma.task.findMany({ where: { dueDate: { not: null }, completedAt: null, parentId: null }, orderBy: { dueDate: 'asc' }, take: 8, include: { category: { select: { name: true } } } }),
      prisma.project.findMany({ where: { status: 'ACTIVE' }, include: { tasks: { where: { parentId: null }, select: { completedAt: true } } } }),
      prisma.routine.findMany({ where: { essential: true }, orderBy: { sortOrder: 'asc' }, include: { items: { include: { checks: { where: { periodKey: { in: Object.values(keys) } } } } } } }),
    ])
    res.json({
      finance: {
        totals: fin.totals,
        missingRates: fin.missingRates,
        runway: fin.runway,
        yields: fin.yields,
        income: fin.income,
        budget: { totalBudget: fin.budget.totalBudget, totalActual: fin.budget.totalActual, available: fin.budget.available },
      },
      goalsByCategory: categories
        .filter((c) => c.goals.length)
        .map((c) => ({ id: c.id, name: c.name, active: c.goals.length, avgProgress: Math.round(c.goals.reduce((s, g) => s + g.progress, 0) / c.goals.length) })),
      priorities,
      upcoming,
      projects: projects.map((p) => ({ id: p.id, name: p.name, open: p.tasks.filter((t) => !t.completedAt).length, total: p.tasks.length })),
      routines: routines.map((rt) => {
        const key = keys[rt.frequency]
        return { id: rt.id, name: rt.name, frequency: rt.frequency, done: rt.items.filter((i) => i.checks.some((c) => c.periodKey === key)).length, total: rt.items.length }
      }),
      today: todayLima(),
    })
  }),
)

export default r
