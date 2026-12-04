import type { NextFunction, Request, RequestHandler, Response } from 'express'
import { Router } from 'express'
import { z, ZodError } from 'zod'
import { Prisma } from '@prisma/client'
import { toDate } from './time.js'

export const wrap =
  (fn: (req: Request, res: Response) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res).catch(next)
  }

export const errorHandler = (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ZodError) return res.status(400).json({ error: 'validation', issues: err.issues })
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'not found' })
    if (err.code === 'P2002') return res.status(409).json({ error: 'already exists' })
    if (err.code === 'P2003') return res.status(409).json({ error: 'in use / invalid reference' })
  }
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message })
  console.error(err)
  res.status(500).json({ error: 'internal error' })
}
export class HttpError extends Error {
  constructor(
    public status: number,
    msg: string,
  ) {
    super(msg)
  }
}

// Schema helpers. Money is accepted as string|number but validated as a decimal literal; never parsed to float.
export const money = z
  .union([z.string(), z.number()])
  .transform(String)
  .pipe(z.string().regex(/^-?\d+(\.\d+)?$/, 'invalid amount'))
export const positiveMoney = money.refine((v) => Number(v) > 0, 'must be > 0')
export const dateStr = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .transform(toDate)
export const optNull = <T extends z.ZodType>(s: T) => s.nullish().transform((v) => v ?? null)
export const currency = z.enum(['PEN', 'MXN', 'USD', 'USDC', 'USDT'])

/** Generic CRUD router for simple entities. */
export function crud(delegate: any, create: z.ZodObject<any>, opts: { orderBy?: any; include?: any } = {}) {
  const r = Router()
  const patch = create.partial()
  r.get(
    '/',
    wrap(async (_q, res) => res.json(await delegate.findMany({ orderBy: opts.orderBy, include: opts.include }))),
  )
  r.post(
    '/',
    wrap(async (q, res) => res.status(201).json(await delegate.create({ data: create.parse(q.body) }))),
  )
  r.patch(
    '/:id',
    wrap(async (q, res) => res.json(await delegate.update({ where: { id: q.params.id }, data: patch.parse(q.body) }))),
  )
  r.delete(
    '/:id',
    wrap(async (q, res) => {
      await delegate.delete({ where: { id: q.params.id } })
      res.status(204).end()
    }),
  )
  return r
}
