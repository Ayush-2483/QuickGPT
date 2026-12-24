import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import mongoose from 'mongoose'
import { accountModel } from './database.js'
import { check } from './errors.js'
import { billing as stripeBilling, plans as stripePlans } from './credits.js'

const packs = [
  { id: 'basic', name: 'Basic', credits: 100, price: 99 },
  { id: 'pro', name: 'Pro', credits: 500, price: 399 },
  { id: 'premium', name: 'Premium', credits: 1000, price: 699 },
]
const Order = mongoose.models.QuickGPTOrder || mongoose.model('QuickGPTOrder', new mongoose.Schema({
  _id: String, owner: { type: mongoose.Schema.Types.ObjectId, required: true },
  amount: Number, credits: Number, mode: String, plan: String
}, { timestamps: true }))

function valid(data, signature, secret) {
  if (typeof signature !== 'string' || !/^[a-f0-9]{64}$/i.test(signature)) return false
  const digest = createHmac('sha256', secret).update(data).digest()
  return timingSafeEqual(digest, Buffer.from(signature, 'hex'))
}

export function billing(env = process.env, transport = fetch) {
  // Read settings when the app is created, after dotenv has loaded the files.
  const selected = env.PAYMENT_GATEWAY?.trim().toLowerCase() || (env.RAZORPAY_KEY_ID ? 'razorpay' : '')
  const off = (_req, res) => res.status(503).json({ error: 'Checkout is unavailable.' })
  const disabled = { mode: 'disabled', plans: [], checkout: off, verify: off, webhook: off, razorWebhook: off }
  if (selected !== 'razorpay') {
    if ((selected && selected !== 'stripe') || (env.RENDER_EXTERNAL_URL && !env.STRIPE_SECRET_KEY)) return disabled
    return { ...stripeBilling(env), plans: stripePlans, razorWebhook: off }
  }
  const key = env.RAZORPAY_KEY_ID?.trim()
  const secret = env.RAZORPAY_KEY_SECRET?.trim()
  const hook = env.RAZORPAY_WEBHOOK_SECRET?.trim()
  const mode = env.RAZORPAY_MODE?.trim().toLowerCase() || 'test'
  if (!['test', 'live'].includes(mode) || !key?.startsWith('rzp_' + mode + '_') ||
      !secret || secret === hook || (mode === 'live' && (!hook || env.RAZORPAY_ENABLE_LIVE !== 'true'))) {
    console.warn('Razorpay disabled. Check mode, API key pair and separate webhook secret.')
    return disabled
  }
  if (!hook) console.warn('Razorpay test checkout uses browser verification only. Set a separate webhook secret for recovery.')

  async function request(path, body) {
    let response
    try {
      response = await transport('https://api.razorpay.com/v1/' + path, {
        method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: { Authorization: 'Basic ' + Buffer.from(key + ':' + secret).toString('base64'),
          'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      })
    } catch {
      check(false, 503, 'Cannot reach Razorpay. Check your balance before retrying.')
    }
    const data = await response.json().catch(() => null)
    if (!response.ok) {
      const code = data?.error?.code
      console.warn('Razorpay request failed', body ? 'order' : 'payment', response.status,
        typeof code === 'string' && /^[A-Z_]+$/.test(code) ? code : 'UNKNOWN')
      check(![401, 403].includes(response.status), 502,
        'Razorpay rejected the server credentials. Check the key pair and payment mode.')
      check(response.status !== 429, 429, 'Razorpay is busy. Please wait before retrying.')
      check(false, 502, body ? 'Razorpay could not create the order. Check the merchant account settings.' :
        'Could not confirm your payment. Check the balance before paying again.')
    }
    check(data && typeof data === 'object', 502, 'Unexpected Razorpay response.')
    return data
  }

  async function settle(order, paymentId) {
    check(typeof paymentId === 'string' && /^pay_[a-zA-Z0-9]+$/.test(paymentId), 400, 'Invalid payment ID.')
    const payment = await request('payments/' + paymentId)
    check(payment.id === paymentId && payment.order_id === order._id && payment.currency === 'INR' &&
      payment.amount === order.amount, 409, 'Payment details do not match this order.')
    if (['created', 'authorized'].includes(payment.status)) return false
    check(payment.status === 'captured' && payment.captured === true && payment.amount_refunded === 0,
      409, 'Payment was not captured or was refunded. Check its status before paying again.')
    // One atomic update across callbacks, webhook retries and concurrent requests.
    const token = 'razorpay:' + mode + ':' + order._id
    const User = await accountModel(order.owner)
    const result = await User.updateOne({ _id: order.owner, redeemed: { $ne: token } },
      { $inc: { credits: order.credits }, $addToSet: { redeemed: token } })
    if (!result.matchedCount) {
      check(await User.exists({ _id: order.owner, redeemed: token }), 500, 'Unable to apply credits.')
    }
    return true
  }

  return {
    plans: packs,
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
      if (!await settle(order, pid)) return res.status(202).json({ pending: true })
      res.json({ credits: (await req.user.constructor.findById(req.user.id)).credits })
    },
    async razorWebhook(req, res) {
      if (!hook) return res.sendStatus(404)
      if (!Buffer.isBuffer(req.body) || !valid(req.body, req.get('x-razorpay-signature'), hook)) return res.sendStatus(400)
      let event
      try { event = JSON.parse(req.body.toString('utf8')) } catch { return res.sendStatus(400) }
      if (event?.event !== 'payment.captured') return res.sendStatus(200)
      const payment = event.payload?.payment?.entity
      if (typeof payment?.order_id !== 'string') return res.sendStatus(200)
      const order = await Order.findOne({ _id: payment.order_id, mode })
      if (order && !await settle(order, payment.id)) return res.sendStatus(503)
      res.sendStatus(200)
    }
  }
}
