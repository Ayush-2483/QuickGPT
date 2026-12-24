import { useState } from 'react'
import { ArrowLeft, Check, Gem } from 'lucide-react'
import { api, useAppContext } from '../context/useAppContext'

let loading
function loadCheckout() {
  if (window.Razorpay) return Promise.resolve()
  if (!loading) loading = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    const fail = () => {
      clearTimeout(timer)
      loading = undefined
      script.remove()
      reject(new Error('Could not open Razorpay. Check your connection.'))
    }
    const timer = setTimeout(fail, 20000)
    script.onload = () => {
      clearTimeout(timer)
      if (window.Razorpay) resolve()
      else fail()
    }
    script.onerror = fail
    document.head.appendChild(script)
  })
  return loading
}

function pay(order, plan) {
  return new Promise((resolve, reject) => {
    const checkout = new window.Razorpay({
      key: order.key, order_id: order.orderId, amount: order.amount, currency: 'INR',
      name: 'QuickGPT', description: plan.name + ' · ' + plan.credits + ' credits',
      theme: { color: '#7255ee' },
      handler: resolve, modal: { ondismiss: () => resolve(null) }
    })
    checkout.on('payment.failed', () => {
      reject(new Error('Payment failed. Check your payment status before retrying.'))
      checkout.close()
    })
    checkout.open()
  })
}

export default function Credits() {
  const { user, session, setCredits, setNotice, go } = useAppContext()
  const [busy, setBusy] = useState('')
  const [notice, show] = useState('')
  const [pending, setPending] = useState(null)
  const local = session.billing === 'local'
  const live = session.billing === 'razorpay-live'
  const razor = live || session.billing === 'razorpay-test'
  const disabled = session.billing === 'disabled'
  const details = disabled ? 'Checkout is unavailable.' : local ? 'Free practice credits.' :
    live ? 'One-time INR payment via Razorpay. Choose UPI at checkout when available.' :
    razor ? 'Razorpay test mode. No real payments.' : 'Stripe test mode. No real payments.'

  async function confirmPayment(receipt) {
    setPending(receipt)
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt) await new Promise(resolve => setTimeout(resolve, 1800 * attempt))
      const confirmed = await api('/credits/verify', receipt)
      if (confirmed.pending) {
        show('Waiting for payment capture. Please do not pay again.')
        continue
      }
      if (!Number.isFinite(confirmed.credits)) throw Error('Unexpected payment response.')
      setCredits(confirmed.credits)
      setPending(null)
      show((live ? 'Payment confirmed. ' : 'Test successful. ') + 'Balance: ' + confirmed.credits + ' credits.')
      return
    }
    show('Capture is pending. Recheck this payment before starting another one.')
  }

  async function refresh() {
    if (busy) return
    setBusy('check')
    try {
      if (pending) await confirmPayment(pending)
      else {
        const { credits } = await api('/credits/balance')
        setCredits(credits)
        show('Current balance: ' + credits + ' credits.')
      }
    } catch (err) {
      show(err.message + ' Check the payment status before paying again.')
    } finally { setBusy('') }
  }

  async function checkout(plan) {
    if (busy || disabled || pending) return
    setBusy(plan.id)
    show('')
    let verifying = false
    try {
      if (razor) await loadCheckout()
      const result = await api('/credits/checkout', { planId: plan.id })
      if (razor) {
        if (result.currency !== 'INR' || result.amount !== plan.price * 100 ||
            'razorpay-' + result.mode !== session.billing || !result.orderId) {
          throw Error('Checkout changed. Reload the page.')
        }
        const payment = await pay(result, plan)
        if (!payment) return show('Checkout closed. If debited, refresh your balance before retrying.')
        verifying = true
        if (payment.razorpay_order_id !== result.orderId) throw Error('Payment order mismatch.')
        await confirmPayment({
          razorpay_order_id: result.orderId, razorpay_payment_id: payment.razorpay_payment_id,
          razorpay_signature: payment.razorpay_signature,
        })
      } else if (result.url) window.location.assign(result.url)
      else if (local && Number.isFinite(result.credits)) {
        setCredits(result.credits)
        setNotice(plan.credits + ' practice credits added')
      } else throw Error('Reload the page to update checkout.')
    } catch (err) {
      show(verifying ? err.message + ' Check payment status before paying again.' : err.message)
    } finally { setBusy('') }
  }

  return (
    <section className="page">
      <button className="back" onClick={() => go('/')}><ArrowLeft size={16} />Back to chat</button>
      <h1>Credit Plans</h1>
      <p className="muted">You have {user.credits} credits. {details}</p>
      <div role="status">{notice}</div>
      {razor && <div className="payment-controls">
        <button type="button" className="back" disabled={!!busy} onClick={refresh}>
          {busy === 'check' ? 'Checking…' : pending ? 'Recheck payment' : 'Refresh balance'}
        </button>
        {pending && <button type="button" className="back" disabled={!!busy} onClick={() => {
          setPending(null)
          show('Before paying again, check your balance and Razorpay payment status.')
        }}>Dismiss status</button>}
      </div>}
      {!disabled && <div className="plans">
        {session.plans.map(plan => <article key={plan.id}>
          <h2><Gem size={20} />{plan.name}</h2>
          <p className="price">{razor ? '₹' : '$'}{plan.price} <span>/ {plan.credits} credits</span></p>
          <p><Check />{plan.credits} text responses</p>
          <p><Check />Or {plan.credits / 2} images</p>
          <p><Check />Mix text and images</p>
          <button className="primary" disabled={!!busy || !!pending} onClick={() => checkout(plan)}>
            {busy === plan.id ? 'Please wait…' : local ? 'Add practice credits' :
              live ? 'Pay ₹' + plan.price : razor ? 'Test Razorpay' : 'Test checkout'}
          </button>
        </article>)}
      </div>}
    </section>
  )
}
