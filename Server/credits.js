import Stripe from 'stripe'
import { accountModel } from './database.js'
import { check } from './errors.js'

export const plans = [
  { id: 'basic', name: 'Basic', credits: 100, price: 10 },
  { id: 'pro', name: 'Pro', credits: 500, price: 20 },
  { id: 'premium', name: 'Premium', credits: 1000, price: 30 },
]

export async function fulfill(session, owner) {
  const userId = session.metadata?.userId
  const plan = plans.find(item => item.id === session.metadata?.planId)
  check(session.metadata?.app === 'quickgpt' && plan && userId && (!owner || userId === owner)
      && session.mode === 'payment' && session.livemode === false && session.payment_status === 'paid'
      && session.amount_total === plan.price * 100 && session.currency === 'usd',
    400, 'This test checkout has not been verified.')
  // The payment record and balance change are atomic even on standalone MongoDB.
  const User = await accountModel(userId)
  await User.updateOne({ _id: userId, redeemed: { $ne: session.id } },
    { $inc: { credits: plan.credits }, $addToSet: { redeemed: session.id } })
}

export function billing(env = process.env) {
  const key = env.STRIPE_SECRET_KEY?.trim()
  if (key && !key.startsWith('sk_test_')) throw Error('QuickGPT accepts only a Stripe test key.')
  const stripe = key && new Stripe(key)
  return {
    mode: stripe ? 'stripe' : 'local',
    async checkout(req, res) {
      const plan = plans.find(item => item.id === req.body?.planId)
      check(plan, 400, 'Choose a valid credit pack.')
      if (!stripe) {
        const user = await req.user.constructor.findByIdAndUpdate(req.user.id, { $inc: { credits: plan.credits } }, { returnDocument: 'after' })
        return res.json({ credits: user.credits })
      }
      const origin = env.RENDER_EXTERNAL_URL ? new URL(env.RENDER_EXTERNAL_URL).origin : 'http://' + req.get('host')
      const session = await stripe.checkout.sessions.create({
        mode: 'payment', payment_method_types: ['card'],
        metadata: { app: 'quickgpt', userId: req.user.id, planId: plan.id },
        line_items: [{ quantity: 1, price_data: {
          currency: 'usd', unit_amount: plan.price * 100,
          product_data: { name: 'QuickGPT · ' + plan.credits + ' credits' },
        } }],
        success_url: origin + '/loading?session_id={CHECKOUT_SESSION_ID}',
        cancel_url: origin + '/credits',
      })
      res.json({ url: session.url })
    },
    async verify(req, res) {
      const id = req.body?.id
      check(stripe && typeof id === 'string' && /^cs_test_[\w]+$/.test(id), 400, 'Invalid test checkout.')
      await fulfill(await stripe.checkout.sessions.retrieve(id), req.user.id)
      res.json({ credits: (await req.user.constructor.findById(req.user.id)).credits })
    },
    async webhook(req, res) {
      const secret = env.STRIPE_WEBHOOK_SECRET
      check(stripe && secret, 404, 'Webhook is disabled.')
      let event
      try {
        event = stripe.webhooks.constructEvent(req.body, req.get('stripe-signature'), secret)
      } catch {
        return res.sendStatus(400)
      }
      if (event.type === 'checkout.session.completed' && event.data.object.metadata?.app === 'quickgpt') {
        await fulfill(event.data.object)
      }
      res.sendStatus(200)
    },
  }
}
