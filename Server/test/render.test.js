import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import { connect, User, LegacyUser } from '../database.js'
import bcrypt from 'bcryptjs'
import { fulfill } from '../credits.js'
import { createApp } from '../app.js'

test('hosted session and sketch work through a trusted HTTPS origin', async t => {
  const dbName = 'quickgpt_test_' + randomUUID().replaceAll('-', '')
  const secret = await connect('mongodb://127.0.0.1:27017/' + dbName)
  const host = 'demo.onrender.com'
  process.env.RENDER_EXTERNAL_URL = 'https://' + host
  process.env.PAYMENT_GATEWAY = 'disabled'
  const app = createApp(secret, { imageSettings: () => ({ enabled: false }) })
  const server = app.listen(0, '127.0.0.1')
  await new Promise(resolve => server.once('listening', resolve))
  t.after(async () => {
    server.close()
    if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase()
    await mongoose.disconnect()
  })
  const { request } = await import('node:http')
  let cookie = ''
  function call(path, data, origin = process.env.RENDER_EXTERNAL_URL) {
    return new Promise((resolve, reject) => {
      const req = request({
        hostname: '127.0.0.1', port: server.address().port, path: '/api/' + path,
        method: data ? 'POST' : 'GET',
        headers: { host, origin, cookie, 'x-forwarded-proto': 'https', 'content-type': 'application/json' },
      }, res => {
        let raw = ''
        res.on('data', chunk => { raw += chunk })
        res.on('end', () => {
          const header = res.headers['set-cookie']?.[0]
          if (header) cookie = header.split(';')[0]
          resolve({ status: res.statusCode, data: JSON.parse(raw), header })
        })
      })
      req.on('error', reject)
      req.end(data ? JSON.stringify(data) : undefined)
    })
  }
  // Reproduce an old collection with an unrelated unique index and a missing field.
  await LegacyUser.collection.createIndex({ username: 1 }, { unique: true })
  const password = randomUUID()
  const previous = await LegacyUser.create({
    email: 'existing@example.test', name: 'Existing', password: await bcrypt.hash(password, 4), credits: 9,
  })
  const credentials = { name: 'Demo', email: 'demo@example.test', password: randomUUID() }
  assert.equal((await call('auth/register', credentials, 'https://other.invalid')).status, 403)
  const registered = await call('auth/register', credentials)
  assert.equal(registered.status, 200)
  assert.match(registered.header, /HttpOnly/)
  assert.match(registered.header, /Secure/)
  const session = (await call('session')).data
  assert.equal(session.billing, 'disabled')
  assert.equal((await call('credits/checkout', { planId: 'basic' })).status, 503)
  const reply = await call('chats/' + session.chats[0]._id + '/messages', { mode: 'sketch', prompt: 'Ocean' })
  assert.equal(reply.data.credits, 18)
  await call('auth/logout', {})
  assert.equal((await call('session')).data.user, null)
  assert.equal((await call('auth/login', credentials)).status, 200)
  assert.equal((await call('session')).data.chats[0].messages.length, 2)
  assert.equal(await User.countDocuments(), 1)
  await call('auth/logout', {})
  const old = { email: previous.email, password, name: previous.name }
  assert.equal((await call('auth/register', old)).status, 409)
  assert.equal((await call('auth/login', old)).status, 200)
  const chat = (await call('chats', {})).data.chat
  const sketch = await call('chats/' + chat._id + '/messages', { mode: 'sketch', prompt: 'Sunset' })
  assert.equal(sketch.data.credits, 7)
  await fulfill({
    id: 'cs_test_legacy', metadata: { app: 'quickgpt', planId: 'basic', userId: previous.id },
    mode: 'payment', livemode: false, currency: 'usd', amount_total: 1000, payment_status: 'paid',
  })
  assert.equal((await call('credits/balance')).data.credits, 107)
  assert.equal((await User.findOne({ email: credentials.email })).credits, 18)
  assert.equal(await LegacyUser.countDocuments(), 1)
})
