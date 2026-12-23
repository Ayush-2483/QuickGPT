import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api, useAppContext } from '../context/useAppContext'

export default function Loading({ checkout, error }) {
  const { setCredits, go, setNotice } = useAppContext()
  const [params] = useSearchParams()
  const [failed, setFailed] = useState('')
  const id = params.get('session_id')
  useEffect(() => {
    if (!checkout || !id) return
    let ignore = false
    api('/credits/verify', { id }).then(({ credits }) => {
      if (ignore) return
      setCredits(credits)
      setNotice('Test checkout completed')
      go('/credits')
    }).catch(err => { if (!ignore) setFailed(err.message) })
    return () => { ignore = true }
  }, [checkout, id, go, setCredits, setNotice])
  const message = error || failed || (checkout && !id && 'Missing checkout ID.')
  return <section className="loading" role="status">
    {message ? <><p>{message}</p><button className="primary" onClick={() => checkout ? go('/credits') : window.location.reload()}>
      {checkout ? 'Back to credits' : 'Retry'}
    </button></> : <><div className="spinner" />{checkout ? 'Verifying test checkout…' : 'Opening QuickGPT…'}</>}
  </section>
}
