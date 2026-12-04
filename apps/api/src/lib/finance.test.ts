import { describe, it, expect } from 'vitest'
import { Decimal } from 'decimal.js'
import { toPen, monthlyYield, runway, txDeltas } from './finance.js'
import { weekKey, todayLima } from './time.js'

describe('finance', () => {
  it('converts with manual rates and reports missing ones', () => {
    expect(toPen('10', 'USD', { USD: '3.75' })?.toString()).toBe('37.5')
    expect(toPen('10', 'MXN', {})).toBeNull()
    expect(toPen('10', 'PEN', {})?.toString()).toBe('10')
  })
  it('uses exact decimals', () => {
    expect(new Decimal('0.1').plus('0.2').toString()).toBe('0.3')
    expect(txDeltas({ type: 'EXPENSE', accountId: 'a', amount: '0.1' })[0].delta.toString()).toBe('-0.1')
  })
  it('yield: APR simple, APY compounding is lower per month', () => {
    expect(monthlyYield(1200, 0.12, 'APR').toString()).toBe('12')
    expect(monthlyYield(1200, 0.12, 'APY').lt(12)).toBe(true)
    expect(monthlyYield(1200, null, null).toString()).toBe('0')
  })
  it('runway', () => {
    expect(runway(23500, 2350).simple).toBe(10)
    expect(runway(23500, 2350, 0).withYield).toBe(10)
    expect(runway(10000, 100, 0.02).withYield).toBeNull()
    expect(runway(0, 100).simple).toBe(0)
  })
  it('transfers do not touch income/expense, conversions use toAmount', () => {
    const d = txDeltas({ type: 'CONVERSION', accountId: 'u', amount: '100', toAccountId: 'p', toAmount: '370' })
    expect(d.map((x) => x.delta.toString())).toEqual(['-100', '370'])
  })
  it('Lima dates', () => {
    expect(todayLima(new Date('2026-12-05T03:00:00Z'))).toBe('2026-12-04')
    expect(weekKey('2026-12-04')).toBe('2026-W49')
  })
})
