import { Router } from 'express'
import { wrap } from '../lib/http.js'
import { buildOverview } from '../lib/overview.js'
import { monthKey, todayLima } from '../lib/time.js'

const r = Router()

r.get(
  '/dashboard',
  wrap(async (_q, res) => {
    const fin = await buildOverview(monthKey())
    res.json({
      finance: {
        totals: fin.totals,
        missingRates: fin.missingRates,
        runway: fin.runway,
        yields: fin.yields,
        income: fin.income,
        budget: { totalBudget: fin.budget.totalBudget, totalActual: fin.budget.totalActual, available: fin.budget.available },
      },
      today: todayLima(),
    })
  }),
)

export default r
