import { Router } from 'express'
import { Decimal } from 'decimal.js'
import { z } from 'zod'
import { prisma } from '../lib/db.js'
import { crud, currency, dateStr, HttpError, money, optNull, positiveMoney, wrap } from '../lib/http.js'
import { txDeltas } from '../lib/finance.js'
import { buildOverview, getRates, recordSnapshot } from '../lib/overview.js'
import { refreshRates } from '../lib/rates.js'
import { monthKey, monthRange, todayLima, toDate } from '../lib/time.js'

const r = Router()

// Keep the net-worth history current after any change.
r.use((req, res, next) => {
  if (req.method !== 'GET')
    res.on('finish', () => {
      if (res.statusCode < 300) recordSnapshot().catch(console.error)
    })
  next()
})

const accountSchema = z.object({
  name: z.string().min(1),
  institution: optNull(z.string()),
  type: z.enum(['CASH', 'BANK', 'EXCHANGE', 'WALLET', 'INVESTMENT', 'OTHER']),
  currency,
  balance: money.default('0'),
  yieldRate: optNull(
    z
      .union([z.string(), z.number()])
      .transform(String)
      .pipe(z.string().regex(/^\d+(\.\d+)?$/)),
  ),
  yieldType: optNull(z.enum(['APR', 'APY'])),
  archived: z.boolean().default(false),
  notes: optNull(z.string()),
})
r.use('/accounts', crud(prisma.account, accountSchema as any, { orderBy: [{ archived: 'asc' }, { createdAt: 'asc' }] }))

r.get(
  '/rates',
  wrap(async (_q, res) => res.json((await getRates()).rows)),
)
r.post(
  '/rates/refresh',
  wrap(async (_q, res) => res.json(await refreshRates())),
)
r.put(
  '/rates/:currency',
  wrap(async (q, res) => {
    const c = currency.refine((v) => v !== 'PEN', 'PEN is the base currency').parse(q.params.currency)
    const d = z.object({ penPerUnit: positiveMoney, updatedOn: dateStr.default(() => toDate(todayLima())), note: optNull(z.string()) }).parse(q.body)
    res.json(await prisma.exchangeRate.upsert({ where: { currency: c }, create: { currency: c, ...d }, update: d }))
  }),
)

r.use(
  '/income-sources',
  crud(
    prisma.incomeSource,
    z.object({ name: z.string().min(1), currency, grossAmount: positiveMoney, deductionAmount: money.default('0'), notes: optNull(z.string()), active: z.boolean().default(true) }) as any,
    { orderBy: { name: 'asc' } },
  ),
)
r.use('/budget-items', crud(prisma.budgetItem, z.object({ name: z.string().min(1), monthlyAmount: money, sortOrder: z.number().int().optional() }) as any, { orderBy: { sortOrder: 'asc' } }))

// Transactions: every write also updates account balances atomically.
const txSchema = z.object({
  type: z.enum(['INCOME', 'EXPENSE', 'FEE', 'TAX', 'YIELD', 'TRANSFER', 'CONVERSION', 'ADJUSTMENT']),
  date: dateStr.default(() => toDate(todayLima())),
  accountId: z.string(),
  amount: money,
  toAccountId: optNull(z.string()),
  toAmount: optNull(positiveMoney),
  description: optNull(z.string()),
  budgetItemId: optNull(z.string()),
  incomeSourceId: optNull(z.string()),
})

async function createTx(input: z.infer<typeof txSchema>) {
  const d = { ...input }
  if (d.type === 'ADJUSTMENT') {
    if (new Decimal(d.amount).isZero()) throw new HttpError(400, 'adjustment cannot be 0')
  } else if (new Decimal(d.amount).lte(0)) throw new HttpError(400, 'amount must be > 0')
  if (d.type === 'TRANSFER' || d.type === 'CONVERSION') {
    if (!d.toAccountId || d.toAccountId === d.accountId) throw new HttpError(400, 'destination account required and must differ')
    const [from, to] = await Promise.all([prisma.account.findUniqueOrThrow({ where: { id: d.accountId } }), prisma.account.findUniqueOrThrow({ where: { id: d.toAccountId } })])
    if (from.currency !== to.currency && !d.toAmount) throw new HttpError(400, 'toAmount required when currencies differ')
    if (d.type === 'CONVERSION' && !d.toAmount) throw new HttpError(400, 'toAmount required for conversions')
    d.toAmount ??= d.amount
    d.budgetItemId = null
    d.incomeSourceId = null
  } else {
    d.toAccountId = null
    d.toAmount = null
  }
  return prisma.$transaction(async (tx) => {
    const created = await tx.transaction.create({ data: d })
    for (const x of txDeltas(created)) await tx.account.update({ where: { id: x.accountId }, data: { balance: { increment: x.delta } } })
    return created
  })
}

r.get(
  '/transactions',
  wrap(async (q, res) => {
    const month = typeof q.query.month === 'string' ? q.query.month : undefined
    res.json(
      await prisma.transaction.findMany({
        where: month ? { date: monthRange(month) } : undefined,
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        take: 300,
        include: {
          account: { select: { name: true, currency: true } },
          toAccount: { select: { name: true, currency: true } },
          budgetItem: { select: { name: true } },
          incomeSource: { select: { name: true } },
        },
      }),
    )
  }),
)
r.post(
  '/transactions',
  wrap(async (q, res) => res.status(201).json(await createTx(txSchema.parse(q.body)))),
)
r.delete(
  '/transactions/:id',
  wrap(async (q, res) => {
    await prisma.$transaction(async (tx) => {
      const t = await tx.transaction.findUniqueOrThrow({ where: { id: q.params.id } })
      for (const x of txDeltas(t)) await tx.account.update({ where: { id: x.accountId }, data: { balance: { decrement: x.delta } } })
      await tx.transaction.delete({ where: { id: t.id } })
    })
    res.status(204).end()
  }),
)

r.get(
  '/overview',
  wrap(async (q, res) => res.json(await buildOverview(typeof q.query.month === 'string' ? q.query.month : monthKey()))),
)

export default r
