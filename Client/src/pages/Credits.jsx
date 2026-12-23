import { useState } from 'react'
import { ArrowLeft, Check, Gem } from 'lucide-react'
import { api, useAppContext } from '../context/useAppContext'

export default function Credits() {
  const { user, session, setCredits, setNotice, go } = useAppContext()
  const [busy, setBusy] = useState('')
  const local = session.billing === 'local'
  async function checkout(plan) {
    setBusy(plan.id)
    try {
      const result = await api('/credits/checkout', { planId: plan.id })
      if (result.url) return window.location.assign(result.url)
      setCredits(result.credits)
      setNotice(plan.credits + ' practice credits added')
    } catch (err) { setNotice(err.message) }
    finally { setBusy('') }
  }
  return (
    <section className="page">
      <button className="back" onClick={() => go('/')}><ArrowLeft size={16} />Back to chat</button>
      <h1>Credit Plans</h1>
      <p className="muted">You have {user.credits} credits. {local ? 'Add practice credits for free. Prices are examples.' : 'Stripe is in test mode. No real payments.'}</p>
      <div className="plans">
        {session.plans.map(plan => <article key={plan.id}>
          <h2><Gem size={20} />{plan.name}</h2>
          <p className="price">${plan.price} <span>/ {plan.credits} credits</span></p>
          <p><Check />{plan.credits} text responses</p>
          <p><Check />Or {plan.credits / 2} images</p>
          <p><Check />Mix text and images</p>
          <button className="primary" disabled={!!busy} onClick={() => checkout(plan)}>
            {busy === plan.id ? 'Please wait…' : local ? 'Add ' + plan.credits + ' credits' : 'Test checkout'}
          </button>
        </article>)}
      </div>
    </section>
  )
}
