export const TIME_ZONE = 'America/Lima'

/** Today's date in Lima as YYYY-MM-DD. */
export function todayLima(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(now)
}
export const monthKey = (d = todayLima()) => d.slice(0, 7)

/** ISO week key like 2026-W49 for a YYYY-MM-DD date. */
export function weekKey(d = todayLima()): string {
  const t = new Date(d + 'T00:00:00Z')
  const day = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - day)
  const y = t.getUTCFullYear()
  const w = Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7)
  return `${y}-W${String(w).padStart(2, '0')}`
}
export const toDate = (s: string) => new Date(s + 'T00:00:00Z')
export function monthRange(key: string): { gte: Date; lt: Date } {
  const [y, m] = key.split('-').map(Number)
  return { gte: new Date(Date.UTC(y, m - 1, 1)), lt: new Date(Date.UTC(y, m, 1)) }
}
