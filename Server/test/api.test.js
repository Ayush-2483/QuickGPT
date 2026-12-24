import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import { createApp } from '../app.js'
import { connect, User } from '../database.js'
import { fulfill } from '../credits.js'
import { providers } from '../providers.js'
import { imagekitProvider } from '../imagekit.js'
import { illustration } from '../local-art.js'

test('QuickGPT on an isolated temporary local database', async t => {
  delete process.env.PAYMENT_GATEWAY
  delete process.env.RENDER_EXTERNAL_URL
  delete process.env.RAZORPAY_KEY_ID
  delete process.env.STRIPE_SECRET_KEY
  delete process.env.IMAGEKIT_URL_ENDPOINT
  const dbName = 'quickgpt_test_' + randomUUID().replaceAll('-', '')
  const secret = await connect('mongodb://127.0.0.1:27017/' + dbName)
  const calls = []
  const app = createApp(secret, {
    ...providers(),
    ...imagekitProvider({
      pause: async () => {},
      async download(url) {
        calls.push(url)
        if (url.includes('reject')) return new Response('Forbidden', { status: 403 })
        if (calls.length === 1) return new Response('Preparing', { headers: { 'is-intermediate-response': 'true' } })
        return new Response(await illustration('skyline'), { headers: { 'content-type': 'image/webp' } })
      },
    }),
    async text(prompt) {
      if (prompt === 'fail') throw Error('Simulated offline provider')
      return 'Sample **response**'
    },
  })
  const server = app.listen(0, '127.0.0.1')
  await new Promise(resolve => server.once('listening', resolve))
  t.after(async () => {
    server.close()
    if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase()
    await mongoose.disconnect()
  })
  const base = 'http://127.0.0.1:' + server.address().port + '/api'
  function browser() {
    let cookie = ''
    return async (path, data, status = 200, method = data ? 'POST' : 'GET') => {
      const response = await fetch(base + path, {
        method, headers: { cookie, 'Content-Type': 'application/json' }, body: data && JSON.stringify(data),
      })
      if (response.headers.has('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0]
      assert.equal(response.status, status, path)
      if (response.headers.get('content-type').startsWith('image/')) return response.arrayBuffer()
      return response.json()
    }
  }
  const a = browser(), b = browser()
  const first = { name: 'Test', email: 'alpha@example.test', password: randomUUID() }
  const second = { ...first, email: 'beta@example.test' }
  await a('/chats', {}, 401)
  const { user } = await a('/auth/register', first)
  assert.equal(user.credits, 20)
  assert(!user.password)
  await b('/auth/register', first, 409)
  await b('/auth/register', second)
  const { chats } = await a('/session')
  assert.equal(chats.length, 1)
  const thread = '/chats/' + chats[0]._id
  const send = thread + '/messages'
  const text = { mode: 'text', prompt: 'hello' }
  await b(send, text, 404)
  await b(thread, {}, 404, 'DELETE')
  await a(send, { mode: 'text', prompt: 'fail' }, 502)
  assert.equal((await a('/session')).user.credits, 20)
  assert.equal((await a(send, text)).credits, 19)
  const image = { mode: 'text', prompt: 'Create an image a boy playing a cricket' }
  await a(send, image, 409)
  assert.equal((await a('/session')).user.credits, 19)
  assert.equal(calls.length, 0)
  await a('/imagekit', { endpoint: 'https://example.test' }, 400)
  await a('/imagekit', { endpoint: 'https://ik.imagekit.io/example_test/' })
  assert.equal((await a('/session')).imagekit.enabled, true)
  assert.equal((await b('/session')).imagekit.enabled, false)
  const privateResult = await a(send, image)
  assert.equal(privateResult.chat.messages.at(-1).provider, 'ImageKit')
  assert.equal(calls.length, 2)
  assert.equal(calls[0], calls[1])
  assert(calls[0].startsWith('https://ik.imagekit.io/example_test/ik-genimg-prompt-a%20boy%20playing%20a%20cricket/quickgpt/'))
  await a(send, { mode: 'image', prompt: 'reject' }, 502)
  assert.equal((await a('/session')).user.credits, 17)
  assert.equal(privateResult.credits, 17)
  const src = privateResult.chat.messages.at(-1).content.slice(4)
  assert((await a(src)).byteLength > 500)
  await b(src, undefined, 404)
  assert.deepEqual((await b('/community')).images, [])
  await a(send, { ...image, mode: 'image', publish: true })
  const community = (await b('/community')).images
  assert.equal(community.length, 1)
  assert((await b(community[0].imageUrl.slice(4))).byteLength > 500)
  await a('/auth/logout', {})
  assert.equal((await a('/session')).user, null)
  await a('/auth/login', { ...first, password: 'wrongpass' }, 401)
  await a('/auth/login', first)
  assert.equal((await a('/session')).chats[0].messages.length, 6)
  await a('/credits/checkout', { planId: 'fake' }, 400)
  assert.equal((await a('/credits/checkout', { planId: 'basic', credits: 900 })).credits, 115)
  const receipt = {
    id: 'cs_test_unique', metadata: { app: 'quickgpt', planId: 'basic', userId: user._id },
    mode: 'payment', livemode: false, currency: 'usd', amount_total: 1000, payment_status: 'paid',
  }
  await assert.rejects(fulfill({ ...receipt, payment_status: 'unpaid' }))
  await assert.rejects(fulfill(receipt, 'another-user'))
  await Promise.all([fulfill(receipt), fulfill(receipt)])
  assert.equal((await a('/session')).user.credits, 215)
  await User.updateOne({ _id: user._id }, { credits: 1 })
  await a(send, image, 402)
  await a(thread, {}, 200, 'DELETE')
  assert.equal((await b('/community')).images.length, 0)
  await a('/chats', {}, 201)
})
