import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { prisma } from './lib/db.js'
import { errorHandler, wrap } from './lib/http.js'
import { todayLima } from './lib/time.js'
import life from './routes/life.js'
import work from './routes/work.js'
import finance from './routes/finance.js'
import dashboard from './routes/dashboard.js'

export function createApp() {
  const app = express()
  app.disable('x-powered-by')
  app.use(helmet({ contentSecurityPolicy: false }))

  // Local-only hardening: reject foreign Host headers (DNS rebinding) and restrict CORS.
  const allowedHost = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/
  app.use((req, res, next) => (allowedHost.test(req.headers.host ?? '') ? next() : void res.status(403).end()))
  app.use(cors({ origin: process.env.WEB_ORIGIN ?? 'http://localhost:5173' }))

  const pw = process.env.APP_PASSWORD
  if (pw) {
    app.use((req, res, next) => {
      const given = Buffer.from((req.headers.authorization ?? '').replace(/^Basic /, ''), 'base64')
        .toString()
        .split(':')
        .slice(1)
        .join(':')
      if (given === pw) return next()
      res.setHeader('WWW-Authenticate', 'Basic realm="untitled"').status(401).end()
    })
  }
  app.use(express.json({ limit: '1mb' }))

  app.get('/api/health', (_q, res) => res.json({ ok: true, today: todayLima() }))
  app.use('/api', dashboard, work, finance, life)

  // Full JSON export of every table (backup / portability).
  app.get(
    '/api/export',
    wrap(async (_q, res) => {
      const tables = [
        'category',
        'goal',
        'project',
        'kanbanColumn',
        'task',
        'account',
        'exchangeRate',
        'incomeSource',
        'budgetItem',
        'transaction',
        'netWorthSnapshot',
        'routine',
        'routineItem',
        'routineCheck',
        'weeklyReview',
        'inventoryItem',
        'maintenance',
        'digitalAccount',
        'healthItem',
      ] as const
      const out: Record<string, unknown> = { exportedAt: new Date().toISOString() }
      for (const t of tables) out[t] = await (prisma[t] as any).findMany()
      res.setHeader('Content-Disposition', `attachment; filename="untitled-export-${todayLima()}.json"`)
      res.json(out)
    }),
  )

  const webDist = resolve(dirname(fileURLToPath(import.meta.url)), '../../web/dist')
  if (existsSync(webDist)) {
    app.use(express.static(webDist))
    app.get(/^\/(?!api).*/, (_q, res) => res.sendFile(resolve(webDist, 'index.html')))
  }
  app.use(errorHandler)
  return app
}
