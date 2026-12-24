import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac, randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import { createApp } from '../app.js'
import { connect, User } from '../database.js'
import { billing } from '../razorpay.js'

const config = {
  PAYMENT_GATEWAY: ' Razorpay ', RAZORPAY_MODE: 'test', RAZORPAY_KEY_ID: 'rzp_test_example',
  RAZORPAY_KEY_SECRET: randomUUID(), RAZORPAY_WEBHOOK_SECRET: randomUUID(),
}
const sign = (body, key) => createHmac('sha256', key).update(body).digest('hex')

test('payment configuration is evaluated after startup, with no free packs on Render', () => {
  assert.equal(billing({ RENDER_EXTERNAL_URL: 'https://example.test' }).mode, 'disabled')
  assert.equal(billing({ ...config, RAZORPAY_KEY_SECRET: '' }).mode, 'disabled')
  assert.equal(billing({ ...config, RAZORPAY_MODE: 'live' }).mode, 'disabled')
  assert.equal(billing({ ...config, RAZORPAY_WEBHOOK_SECRET: '' }).mode, 'razorpay-test')
  assert.equal(billing(config).plans[0].price, 99)
})

test('Razorpay checkout and raw webhook share one idempotent credit update', async t => {
  delete process.env.RENDER_EXTERNAL_URL
  const db = 'quickgpt_test_' + randomUUID().replaceAll('-', '')
  const secret = await connect('mongodb://127.0.0.1:27017/' + db)
  t.after(async () => {
    if (mongoose.connection.name === db) await mongoose.connection.dropDatabase()
    await mongoose.disconnect()
  })
  const order = { id: 'order_Demo1', amount: 9900, currency: 'INR' }
  const payment = { id: 'pay_Demo1', order_id: order.id, amount: order.amount, currency: 'INR',
    amount_refunded: 0, captured: false, status: 'authorized' }
  let success = false
  const gateway = billing(config, async (url, opts) => {
    if (url.endsWith('/orders')) {
      const body = JSON.parse(opts.body)
      assert.equal(body.amount, 9900)
      assert.equal(body.currency, 'INR')
      if (!success) return Response.json({ error: { code: 'BAD_REQUEST_ERROR' } }, { status: 401 })
      return Response.json(order)
    }
    assert.ok(url.endsWith('/payments/' + payment.id))
    return Response.json(payment)
  })
  const app = createApp(secret, { imageSettings: () => ({}) }, gateway)
  const server = app.listen(0, '127.0.0.1')
  await new Promise(resolve => server.once('listening', resolve))
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port
  const send = async (path, cookie, body, headers = {}) => {
    const r = await fetch(base + '/api/' + path, {
      method: body ? 'POST' : 'GET', headers: { cookie, 'Content-Type': 'application/json', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
    return { code: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], data: await r.json().catch(() => null) }
  }
  const signup = async name => (await send('auth/register', '', {
    name, email: name + '@example.test', password: randomUUID(),
  })).cookie
  const owner = await signup('owner')
  const other = await signup('other')
  const session = (await send('session', owner)).data
  assert.equal(session.billing, 'razorpay-test')
  assert.equal(session.plans[0].price, 99)
  const buy = () => send('credits/checkout', owner, { planId: 'basic', amount: 1, credits: 999 })
  assert.equal((await buy()).code, 502)
  success = true
  const result = await buy()
  assert.equal(result.code, 200)
  assert.equal(result.data.amount, 9900)
  assert.ok(!JSON.stringify(result.data).includes(config.RAZORPAY_KEY_SECRET))

  const receipt = { razorpay_order_id: order.id, razorpay_payment_id: payment.id,
    razorpay_signature: sign(order.id + '|' + payment.id, config.RAZORPAY_KEY_SECRET) }
  const verify = (cookie = owner, body = receipt) => send('credits/verify', cookie, body)
  assert.equal((await verify(other)).code, 403)
  assert.equal((await verify(owner, { ...receipt, razorpay_signature: 'incorrect' })).code, 403)
  assert.equal((await verify()).code, 202)
  assert.equal((await send('credits/balance', owner)).data.credits, 20)
  payment.captured = true
  payment.status = 'captured'
  payment.amount_refunded = 500
  assert.equal((await verify()).code, 409)
  payment.amount_refunded = 0
  payment.amount = 100
  assert.equal((await verify()).code, 409)
  payment.amount = 9900

  const payload = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: payment } } }, null, 2)
  const webhook = (body = payload) => send('razorpay/webhook', '', body, {
    'x-razorpay-signature': sign(payload, config.RAZORPAY_WEBHOOK_SECRET),
  })
  assert.equal((await webhook(payload + ' ')).code, 400)
  const payments = await Promise.all([webhook(), verify(), verify(), webhook()])
  assert.deepEqual(payments.map(p => p.code), [200, 200, 200, 200])
  assert.equal((await send('credits/balance', owner)).data.credits, 120)
  assert.equal((await send('credits/balance', other)).data.credits, 20)
  assert.equal((await User.findById(session.user._id).select('+redeemed')).redeemed.length, 1)
  assert.equal((await fetch(base + '/healthz')).status, 200)
})
