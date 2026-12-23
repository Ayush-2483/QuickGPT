
import path from 'node:path'
import { createServer } from 'node:http'
import dotenv from 'dotenv'
import express from 'express'
import { connect } from './database.js'
import { createApp } from './app.js'

// Load environment variables
if (process.env.LOCALAPPDATA) {
  dotenv.config({
    path: path.join(process.env.LOCALAPPDATA, 'QuickGPT', '.env'),
    quiet: true
  })
}

dotenv.config({
  path: path.join(import.meta.dirname, '.env'),
  quiet: true
})

// Server configuration
const port = Number(process.env.PORT || 5173)
const uri = process.env.MONGODB_URI

// Check MongoDB URI
if (!uri) {
  console.error('ERROR: MONGODB_URI is missing from environment variables.')
  process.exit(1)
}

// Start application
try {
  console.log('Connecting to MongoDB...')

  const secret = await connect(uri)

  console.log('MongoDB connected successfully.')

  const app = createApp(secret)
  const server = createServer(app)

  if (process.argv.includes('--dev')) {
    const { viteMiddleware } = await import('../Client/dev.js')
    app.use(await viteMiddleware(server))
  } else {
    const dist = path.resolve(import.meta.dirname, '../Client/dist')

    app.use(express.static(dist))

    app.get('/{*path}', (req, res) => {
      res.sendFile(path.join(dist, 'index.html'))
    })
  }

  // Render server configuration
  server.on('error', async err => {
    if (err.code === 'EADDRINUSE') {
      console.error(`Port ${port} is already in use.`)
    } else {
      console.error('Server startup failed:', err)
    }

    process.exit(1)
  })

  server.listen(port, '0.0.0.0', () => {
    console.log(`QuickGPT server running on port ${port}`)
  })

} catch (error) {
  console.error('Application startup failed!')
  console.error('Error name:', error.name)
  console.error('Error message:', error.message)
  console.error('Error code:', error.code || 'Not provided')

  process.exit(1)
}
