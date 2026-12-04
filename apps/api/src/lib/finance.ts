import { Decimal } from 'decimal.js'

export type Currency = 'PEN' | 'MXN' | 'USD' | 'USDC' | 'USDT'
export const CURRENCIES: Currency[] = ['PEN', 'MXN', 'USD', 'USDC', 'USDT']
export type Rates = Partial<Record<Currency, Decimal.Value>> // PEN per 1 unit

/** Convert to PEN using manual rates. Returns null when the rate is missing. */
export function toPen(amount: Decimal.Value, cur: Currency, rates: Rates): Decimal | null {
  if (cur === 'PEN') return new Decimal(amount)
  const r = rates[cur]
  return r == null ? null : new Decimal(amount).mul(r)
}

/** Estimated monthly yield: APR is simple (rate/12); APY compounds. */
export function monthlyYield(balance: Decimal.Value, rate: Decimal.Value | null, type: 'APR' | 'APY' | null): Decimal {
  if (rate == null) return new Decimal(0)
  const b = new Decimal(balance),
    r = new Decimal(rate)
  if (b.lte(0) || r.lte(0)) return new Decimal(0)
  return type === 'APY' ? b.mul(r.plus(1).pow(new Decimal(1).div(12)).minus(1)) : b.mul(r).div(12)
}
/** Estimated yearly yield over the current balance (APR and APY both quote an annual rate). */
export const yearlyYield = (balance: Decimal.Value, rate: Decimal.Value | null) => (rate == null || new Decimal(balance).lte(0) ? new Decimal(0) : new Decimal(balance).mul(rate))

/**
 * Months until `netWorth` runs out spending `monthlySpend`.
 * simple: ignores yield. withYield: balance grows by monthlyRate before each spend; null = never depletes.
 */
export function runway(netWorth: Decimal.Value, monthlySpend: Decimal.Value, monthlyRate: Decimal.Value = 0) {
  const nw = new Decimal(netWorth),
    s = new Decimal(monthlySpend),
    r = new Decimal(monthlyRate)
  if (s.lte(0)) return { simple: null, withYield: null }
  const simple = nw.lte(0) ? 0 : nw.div(s).toDecimalPlaces(1).toNumber()
  let b = nw,
    months = 0
  const cap = 1200
  while (b.gt(0) && months < cap) {
    b = b.mul(r.plus(1)).minus(s)
    months++
  }
  if (nw.lte(0)) return { simple, withYield: 0 }
  return { simple, withYield: months >= cap ? null : months }
}

export type TxLike = { type: string; accountId: string; amount: Decimal.Value; toAccountId?: string | null; toAmount?: Decimal.Value | null }

/** Balance deltas a transaction applies to accounts. */
export function txDeltas(tx: TxLike): { accountId: string; delta: Decimal }[] {
  const a = new Decimal(tx.amount)
  switch (tx.type) {
    case 'INCOME':
    case 'YIELD':
    case 'ADJUSTMENT':
      return [{ accountId: tx.accountId, delta: a }]
    case 'EXPENSE':
    case 'FEE':
    case 'TAX':
      return [{ accountId: tx.accountId, delta: a.neg() }]
    case 'TRANSFER':
    case 'CONVERSION':
      if (!tx.toAccountId) throw new Error('toAccountId required')
      return [
        { accountId: tx.accountId, delta: a.neg() },
        { accountId: tx.toAccountId, delta: new Decimal(tx.toAmount ?? a) },
      ]
    default:
      throw new Error('unknown type ' + tx.type)
  }
}
