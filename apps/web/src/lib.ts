import { useMutation, useQueryClient } from '@tanstack/react-query'

export async function api<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch('/api' + path, { method, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined })
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error === 'validation' ? data.issues.map((i: any) => `${i.path.join('.')}: ${i.message}`).join(', ') : (data.error ?? res.statusText))
  return data
}

/** Mutation that refetches everything afterwards (data volume is tiny, simplicity wins). */
export function useApi() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ path, method = 'POST', body }: { path: string; method?: string; body?: unknown }) => api(path, method, body),
    onSuccess: () => qc.invalidateQueries(),
    onError: (e: Error) => alert(e.message),
  })
}

const NUM = new Intl.NumberFormat('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const SYMBOL: Record<string, string> = { PEN: 'S/', USD: '$', MXN: 'MX$', USDC: 'USDC', USDT: 'USDT' }
/** Display-only formatting; arithmetic is always done server-side with decimals. */
export const money = (v: string | number | null | undefined, cur = 'PEN') => (v == null ? '—' : `${SYMBOL[cur] ?? cur} ${NUM.format(Number(v))}`)
export const dateFmt = (d?: string | null) => (d ? d.slice(0, 10) : '')
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date())
export const CURRENCIES = ['PEN', 'MXN', 'USD', 'USDC', 'USDT']

export interface Category {
  id: string
  name: string
}
export interface Task {
  id: string
  title: string
  notes: string | null
  categoryId: string | null
  goalId: string | null
  projectId: string | null
  columnId: string | null
  dueDate: string | null
  estimatedCost: string | null
  priorityOrder: number | null
  completedAt: string | null
  subtasks?: Task[]
  category?: { name: string } | null
  project?: { name: string } | null
  goal?: { title: string } | null
}
export interface Goal {
  id: string
  categoryId: string
  title: string
  status: 'ACTIVE' | 'PAUSED' | 'DONE'
  progress: number
  deadline: string | null
  estimatedBudget: string | null
  notes: string | null
  tasks: { id: string; title: string; completedAt: string | null }[]
}
