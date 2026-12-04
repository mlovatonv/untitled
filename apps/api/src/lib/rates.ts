import { Decimal } from 'decimal.js'
import { prisma } from './db.js'
import { todayLima, toDate } from './time.js'

const SOURCE = 'Yahoo Finance'
const SYMBOLS = ['USDPEN=X', 'MXN=X', 'USDC-USD', 'USDT-USD'] as const

async function quote(symbol: string, retries = 2): Promise<Decimal> {
  try {
    return await quoteOnce(symbol)
  } catch (e) {
    if (retries <= 0) throw e
    return quote(symbol, retries - 1)
  }
}

async function quoteOnce(symbol: string): Promise<Decimal> {
  const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1d`, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw new Error(`Yahoo ${symbol}: HTTP ${res.status}`)
  const price = ((await res.json()) as any)?.chart?.result?.[0]?.meta?.regularMarketPrice
  if (typeof price !== 'number' || !(price > 0)) throw new Error(`Yahoo ${symbol}: invalid price`)
  return new Decimal(price)
}

/** Fetches PEN-per-unit rates from Yahoo Finance and upserts them. Stablecoins are priced via their own USD pair, not assumed 1:1. */
export async function refreshRates(): Promise<{ updated: string[]; errors: string[] }> {
  const q: Record<string, Decimal> = {}
  const errors: string[] = []
  await Promise.all(
    SYMBOLS.map(async (s) => {
      try {
        q[s] = await quote(s)
      } catch (e) {
        errors.push((e as Error).message)
      }
    }),
  )
  const usd = q['USDPEN=X']
  const rates: Record<string, Decimal | undefined> = {
    USD: usd,
    MXN: usd && q['MXN=X'] ? usd.div(q['MXN=X']) : undefined, // MXN=X is MXN per 1 USD
    USDC: usd && q['USDC-USD'] ? usd.mul(q['USDC-USD']) : undefined,
    USDT: usd && q['USDT-USD'] ? usd.mul(q['USDT-USD']) : undefined,
  }
  const updatedOn = toDate(todayLima())
  const updated: string[] = []
  for (const [currency, v] of Object.entries(rates)) {
    if (!v) continue
    const penPerUnit = v.toDecimalPlaces(8).toString()
    await prisma.exchangeRate.upsert({
      where: { currency: currency as any },
      create: { currency: currency as any, penPerUnit, updatedOn, note: SOURCE },
      update: { penPerUnit, updatedOn, note: SOURCE },
    })
    updated.push(currency)
  }
  return { updated, errors }
}

/** Refresh at startup if any rate is older than today (Lima), then re-check hourly. Failures keep the previous rates. */
export function startRateScheduler() {
  const tick = async () => {
    try {
      const today = todayLima()
      const rows = await prisma.exchangeRate.findMany()
      const stale = rows.length < 4 || rows.some((r) => r.updatedOn.toISOString().slice(0, 10) < today)
      if (!stale) return
      const { updated, errors } = await refreshRates()
      console.log(`rates refreshed: ${updated.join(', ') || 'none'}${errors.length ? ` | errors: ${errors.join('; ')}` : ''}`)
    } catch (e) {
      console.error('rate refresh failed', e)
    }
  }
  void tick()
  setInterval(tick, 60 * 60 * 1000).unref()
}
