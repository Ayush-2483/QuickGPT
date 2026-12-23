import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import mongoose from 'mongoose'
import { User } from './database.js'
import { check } from './errors.js'
import { billing as stripeBilling, plans as stripePlans } from './credits.js'

const packs = [
  { id: 'basic', name: 'Basic', credits: 100, price: 99 },
  { id: 'pro', name: 'Pro', credits: 500, price: 399 },
  { id: 'premium', name: 'Premium', credits: 1000, price: 699 },
]
const env = process.env
const selected = env.PAYMENT_GATEWAY
const enabled = selected === 'razorpay'
export const plans = enabled ? packs : stripePlans
const Order = mongoose.models.QuickGPTOrder || mongoose.model('QuickGPTOrder', new mongoose.Schema({
  _id: String, owner: { type: mongoose.Schema.Types.ObjectId, required: true },
  amount: Number, credits: Number, mode: String, plan: String
}, { timestamps: true }))

function valid(data, signature, secret) {
  if (typeof signature !== 'string' || !/^[a-f0-9]{64}$/i.test(signature)) return false
  const digest = createHmac('sha256', secret).update(data).digest()
  return timingSafeEqual(digest, Buffer.from(signature, 'hex'))
}

export function billing() {
  const off = (_req, res) => res.status(503).json({ error: 'Checkout is unavailable.' })
  const disabled = { mode: 'disabled', checkout: off, verify: off, webhook: off, razorWebhook: off }
  if (!enabled) {
    if ((selected && selected !== 'stripe') || (env.RENDER_EXTERNAL_URL && !env.STRIPE_SECRET_KEY)) return disabled
    return { ...stripeBilling(), razorWebhook: off }
  }
  const key = env.RAZORPAY_KEY_ID
  const secret = env.RAZORPAY_KEY_SECRET
  const hook = env.RAZORPAY_WEBHOOK_SECRET
  const mode = env.RAZORPAY_MODE || 'test'
  if (!['test','live'].includes(mode) || !key?.startsWith('rzp_' + mode + '_') ||
      !secret || !hook || secret === hook || (mode === 'live' && env.RAZORPAY_ENABLE_LIVE !== 'true')) {
    console.warn('Razorpay disabled. Check mode, API keys, webhook secret and live opt-in.')
    return disabled
  }

  async function request(path, body) {
    const response = await fetch('https://api.razorpay.com/v1/' + path, {
      method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: { Authorization: 'Basic ' + Buffer.from(key + ':' + secret).toString('base64'),
        'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    })
    if (!response.ok) {
  const data = await response.json().catch(() => ({}))

  console.error('Razorpay request failed', {
    status: response.status,
    code: data.error?.code,
    description: data.error?.description,
    reason: data.error?.reason,
    field: data.error?.field
  })
}
    check(response.ok, 502, 'Razorpay is unavailable. Check payment status before retrying.')
    return response.json()
  }

  async function settle(order, paymentId) {
    check(typeof paymentId === 'string' && /^pay_[a-zA-Z0-9]+$/.test(paymentId), 400, 'Invalid payment ID.')
    const payment = await request('payments/' + paymentId)
    check(payment.id === paymentId && payment.order_id === order._id && payment.currency === 'INR' &&
      payment.amount === order.amount && payment.status === 'captured' && payment.captured === true &&
      payment.amount_refunded === 0, 409, 'Payment not confirmed. Check your balance before paying again.')
    // One atomic update across callbacks, webhook retries and concurrent requests.
    const token = 'razorpay:' + mode + ':' + order._id
    const result = await User.updateOne({ _id: order.owner, redeemed: { $ne: token } },
      { $inc: { credits: order.credits }, $addToSet: { redeemed: token } })
    if (!result.matchedCount) {
      check(await User.exists({ _id: order.owner, redeemed: token }), 500, 'Unable to apply credits.')
    }
  }

  return {
    mode: 'razorpay-' + mode,
    webhook: off,
    async checkout(req, res) {
      const pack = packs.find(p => p.id === req.body?.planId)
      check(pack, 400, 'Choose a valid plan.')
      const amount = pack.price * 100
      const order = await request('orders', { amount, currency: 'INR', receipt: randomUUID(),
        notes: { app: 'quickgpt', plan: pack.id } })
      check(/^order_[a-zA-Z0-9]+$/.test(order.id) && order.amount === amount &&
        order.currency === 'INR', 502, 'Unexpected Razorpay order.')
      await Order.create({ _id: order.id, owner: req.user.id, amount, mode, plan: pack.id, credits: pack.credits })
      res.json({ key, orderId: order.id, amount, currency: 'INR', mode })
    },
    async verify(req, res) {
      const { razorpay_order_id: id, razorpay_payment_id: pid, razorpay_signature: sig } = req.body || {}
      check(typeof id === 'string' && /^order_[a-zA-Z0-9]+$/.test(id) && typeof pid === 'string', 400, 'Invalid checkout.')
      const order = await Order.findOne({ _id: id, owner: req.user.id, mode })
      check(order && valid(order._id + '|' + pid, sig, secret), 403, 'Payment verification failed.')
      await settle(order, pid)
      res.json({ credits: (await User.findById(req.user.id)).credits })
    },
    async razorWebhook(req, res) {
      if (!Buffer.isBuffer(req.body) || !valid(req.body, req.get('x-razorpay-signature'), hook)) return res.sendStatus(400)
      let event
      try { event = JSON.parse(req.body.toString('utf8')) } catch { return res.sendStatus(400) }
      if (event?.event !== 'payment.captured') return res.sendStatus(200)
      const payment = event.payload?.payment?.entity
      if (typeof payment?.order_id !== 'string') return res.sendStatus(200)
      const order = await Order.findOne({ _id: payment.order_id, mode })
      if (order) await settle(order, payment.id)
      res.sendStatus(200)
    }
  }
}
