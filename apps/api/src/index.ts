import { createApp } from './app.js'
import { startRateScheduler } from './lib/rates.js'

process.env.TZ ||= 'America/Lima'
const port = Number(process.env.PORT ?? 3001)
const host = process.env.HOST ?? '127.0.0.1'
createApp().listen(port, host, () => {
  console.log(`untitled api on http://${host}:${port}`)
  startRateScheduler()
})
