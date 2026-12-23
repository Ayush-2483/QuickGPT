import { useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { api, useAppContext } from '../context/useAppContext'

export default function ImageKitSetup() {
  const { session, setSession, setNotice } = useAppContext()
  const { enabled, managed, endpoint } = session.imagekit || {}
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save(event) {
    event.preventDefault()
    const value = new FormData(event.currentTarget).get('endpoint').trim()
    if (!value) return
    setBusy(true)
    try {
      const result = await api('/imagekit', { endpoint: value })
      setSession(previous => ({ ...previous, imagekit: result.imagekit }))
      setEditing(false)
      setError('')
      setNotice('ImageKit endpoint saved. Send your prompt to generate an image.')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  if (enabled && !editing) return (
    <div className="kit-provider">
      <span>Image prompts go to ImageKit and use its quota.</span>
      {!managed && <button type="button" onClick={() => setEditing(true)}>Edit endpoint</button>}
    </div>
  )
  return (
    <form className="kit-setup" onSubmit={save}>
      <div className="kit-heading">
        <strong>Connect ImageKit</strong>
        <a href="https://imagekit.io/dashboard" target="_blank" rel="noreferrer">ImageKit dashboard <ExternalLink size={13} /></a>
      </div>
      <p>Paste the public URL endpoint from your ImageKit account. Keep your private key out of this field.</p>
      <div className="kit-settings">
        <input name="endpoint" type="url" aria-label="ImageKit URL endpoint" placeholder="https://ik.imagekit.io/your_ID"
          required autoComplete="off" maxLength={140} defaultValue={endpoint || ''} />
        <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save endpoint'}</button>
        {enabled && <button type="button" onClick={() => setEditing(false)}>Cancel</button>}
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
  )
}
