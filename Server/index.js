import path from 'node:path'
import { createServer } from 'node:http'
import dotenv from 'dotenv'
import express from 'express'
import { connect } from './database.js'
import { createApp } from './app.js'

if (process.env.LOCALAPPDATA) dotenv.config({ path: path.join(process.env.LOCALAPPDATA, 'QuickGPT', '.env'), quiet: true })
dotenv.config({ path: path.join(import.meta.dirname, '.env'), quiet: true })
const port = Number(process.env.PORT || 5173)
const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/quickgpt_local'
try {
  const secret = await connect(uri)
  const app = createApp(secret)
  const server = createServer(app)
  if (process.argv.includes('--dev')) {
    const { viteMiddleware } = await import('../Client/dev.js')
    app.use(await viteMiddleware(server))
  } else {
    const dist = path.resolve(import.meta.dirname, '../Client/dist')
    app.use(express.static(dist))
    app.get('/{*path}', (req, res) => res.sendFile(path.join(dist, 'index.html')))
  }
  server.on('error', async err => {
    if (err.code === 'EADDRINUSE') {
      const existing = await fetch('http://127.0.0.1:' + port + '/', {
        signal: AbortSignal.timeout(2500), redirect: 'error',
      }).then(response => response.ok ? response.text() : '').catch(() => '')
      if (existing.includes('<title>QuickGPT - AI Assistant</title>')) {
        console.log('QuickGPT is already running at http://localhost:' + port)
        console.log('To restart, press Ctrl+C in the original server terminal first.')
        process.exit(0)
      }
      console.error('Port ' + port + ' is busy. Set PORT in Server/.env to a free port and retry.')
      process.exit(1)
    }
    console.error('Server startup failed:', err.code, 'on port', port)
    process.exit(1)
  })
  server.listen(port, '127.0.0.1', () => console.log('QuickGPT ready at http://localhost:' + port))
} catch (error) {
  console.error(error.name.includes('Mongo') ? 'Check that the local MongoDB service is running and MONGODB_URI is correct.' : error.message)
  process.exit(1)
}
