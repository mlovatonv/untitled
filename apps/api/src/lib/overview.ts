import { Decimal } from 'decimal.js'
import { prisma } from './db.js'
import { Currency, CURRENCIES, monthlyYield, runway, toPen, yearlyYield, type Rates } from './finance.js'
import { monthRange, todayLima, toDate } from './time.js'

const n = (d: Decimal | null) => (d ? d.toDecimalPlaces(2).toString() : null)

export async function getRates(): Promise<{ rates: Rates; rows: { currency: Currency; penPerUnit: string | null; updatedOn: string | null; note: string | null }[] }> {
  const rows = await prisma.exchangeRate.findMany()
  const rates: Rates = {}
  for (const r of rows) rates[r.currency] = r.penPerUnit.toString()
  return {
    rates,
    rows: CURRENCIES.filter((c) => c !== 'PEN').map((c) => {
      const r = rows.find((x) => x.currency === c)
      return { currency: c, penPerUnit: r?.penPerUnit.toString() ?? null, updatedOn: r?.updatedOn.toISOString().slice(0, 10) ?? null, note: r?.note ?? null }
    }),
  }
}

export async function holdings() {
  const { rates } = await getRates()
  const accounts = await prisma.account.findMany({ where: { archived: false }, orderBy: { createdAt: 'asc' } })
  let totalPen = new Decimal(0)
  const missing = new Set<Currency>()
  let mYield = new Decimal(0),
    yYield = new Decimal(0)
  const rows = accounts.map((a) => {
    const pen = toPen(a.balance, a.currency, rates)
    if (!pen) missing.add(a.currency)
    else totalPen = totalPen.plus(pen)
    const my = monthlyYield(a.balance, a.yieldRate, a.yieldType)
    const yy = yearlyYield(a.balance, a.yieldRate)
    const myPen = toPen(my, a.currency, rates),
      yyPen = toPen(yy, a.currency, rates)
    if (myPen) mYield = mYield.plus(myPen)
    if (yyPen) yYield = yYield.plus(yyPen)
    return {
      ...a,
      balance: a.balance.toString(),
      yieldRate: a.yieldRate?.toString() ?? null,
      penValue: n(pen),
      estMonthlyYield: my.toDecimalPlaces(2).toString(),
      estYearlyYield: yy.toDecimalPlaces(2).toString(),
    }
  })
  const usdRate = rates.USD
  const totalUsd = usdRate ? totalPen.div(usdRate) : null
  return { rates, rows, totalPen, totalUsd, missing: [...missing], monthlyYieldPen: mYield, yearlyYieldPen: yYield }
}

export async function recordSnapshot() {
  const h = await holdings()
  if (!h.rows.length) return
  const date = toDate(todayLima())
  const data = { totalPen: h.totalPen.toDecimalPlaces(2), totalUsd: (h.totalUsd ?? new Decimal(0)).toDecimalPlaces(2) }
  await prisma.netWorthSnapshot.upsert({ where: { date }, create: { date, ...data }, update: data })
}

export async function buildOverview(month: string) {
  const h = await holdings()
  const range = monthRange(month)
  const year = month.slice(0, 4)
  const missing = new Set<Currency>(h.missing)
  const pen = (amount: Decimal.Value, cur: Currency) => {
    const v = toPen(amount, cur, h.rates)
    if (!v) {
      missing.add(cur)
      return new Decimal(0)
    }
    return v
  }
  const [txs, yearYields, sources, items, snapshots] = await Promise.all([
    prisma.transaction.findMany({ where: { date: range }, include: { account: { select: { currency: true } } } }),
    prisma.transaction.findMany({
      where: { type: 'YIELD', date: { gte: new Date(`${year}-01-01`), lt: new Date(`${Number(year) + 1}-01-01`) } },
      include: { account: { select: { currency: true } } },
    }),
    prisma.incomeSource.findMany({ where: { active: true }, orderBy: { name: 'asc' } }),
    prisma.budgetItem.findMany({ orderBy: { sortOrder: 'asc' } }),
    prisma.netWorthSnapshot.findMany({ orderBy: { date: 'asc' }, take: 730 }),
  ])
  const sum = (list: typeof txs) => list.reduce((s, t) => s.plus(pen(t.amount, t.account.currency)), new Decimal(0))

  const incomeSources = sources.map((s) => {
    const mine = txs.filter((t) => t.incomeSourceId === s.id)
    const gross = sum(mine.filter((t) => t.type === 'INCOME'))
    const deductions = sum(mine.filter((t) => ['FEE', 'TAX', 'EXPENSE'].includes(t.type)))
    return {
      id: s.id,
      name: s.name,
      currency: s.currency,
      projectedGross: s.grossAmount.toString(),
      projectedDeduction: s.deductionAmount.toString(),
      projectedNet: s.grossAmount.minus(s.deductionAmount).toString(),
      projectedGrossPen: n(pen(s.grossAmount, s.currency)),
      projectedNetPen: n(pen(s.grossAmount.minus(s.deductionAmount), s.currency)),
      receivedGrossPen: n(gross),
      deductionsPen: n(deductions),
      receivedNetPen: n(gross.minus(deductions)),
    }
  })
  const projectedGrossPen = incomeSources.reduce((s, i) => s.plus(i.projectedGrossPen!), new Decimal(0))
  const projectedNetPen = incomeSources.reduce((s, i) => s.plus(i.projectedNetPen!), new Decimal(0))
  const receivedGrossPen = incomeSources.reduce((s, i) => s.plus(i.receivedGrossPen!), new Decimal(0))
  const receivedNetPen = incomeSources.reduce((s, i) => s.plus(i.receivedNetPen!), new Decimal(0))

  const spendTxs = txs.filter((t) => ['EXPENSE', 'FEE', 'TAX'].includes(t.type) && !t.incomeSourceId)
  const budgetRows = items.map((i) => ({ id: i.id, name: i.name, budget: i.monthlyAmount.toString(), actual: n(sum(spendTxs.filter((t) => t.budgetItemId === i.id)))! }))
  const unbudgeted = sum(spendTxs.filter((t) => !t.budgetItemId))
  const totalBudget = items.reduce((s, i) => s.plus(i.monthlyAmount), new Decimal(0))
  const totalActual = sum(spendTxs)
  const yieldsReceived = sum(txs.filter((t) => t.type === 'YIELD'))

  const rw = runway(h.totalPen, totalBudget, h.totalPen.gt(0) ? h.monthlyYieldPen.div(h.totalPen) : 0)

  return {
    month,
    rates: await getRates().then((r) => r.rows),
    accounts: h.rows,
    totals: { pen: n(h.totalPen)!, usd: n(h.totalUsd) },
    missingRates: [...missing],
    yields: { estMonthlyPen: n(h.monthlyYieldPen)!, estYearlyPen: n(h.yearlyYieldPen)!, receivedMonthPen: n(yieldsReceived)!, receivedYearPen: n(sum(yearYields))! },
    income: { sources: incomeSources, projectedGrossPen: n(projectedGrossPen)!, projectedNetPen: n(projectedNetPen)!, receivedGrossPen: n(receivedGrossPen)!, receivedNetPen: n(receivedNetPen)! },
    budget: { items: budgetRows, unbudgetedActual: n(unbudgeted)!, totalBudget: n(totalBudget)!, totalActual: n(totalActual)!, available: n(totalBudget.minus(totalActual))! },
    cashflow: { netIncomePen: n(receivedNetPen)!, yieldsPen: n(yieldsReceived)!, spendingPen: n(totalActual)!, netPen: n(receivedNetPen.plus(yieldsReceived).minus(totalActual))! },
    savingsCapacity: { projectedGrossIncomePen: n(projectedGrossPen)!, projectedNetIncomePen: n(projectedNetPen)!, budgetPen: n(totalBudget)!, capacityPen: n(projectedNetPen.minus(totalBudget))! },
    runway: rw,
    history: snapshots.map((s) => ({ date: s.date.toISOString().slice(0, 10), pen: s.totalPen.toString(), usd: s.totalUsd.toString() })),
  }
}
