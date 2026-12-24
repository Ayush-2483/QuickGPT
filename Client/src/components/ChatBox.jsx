import { useEffect, useRef } from 'react'
import { ArrowUp, Square, Undo2, MessageCircle, Image, PencilRuler, BookOpen, Sparkles } from 'lucide-react'
import { useAppContext } from '../context/useAppContext'
import { Starters } from './Prompts'
import { isImageRequest } from '../imagePrompt'
import ImageKitSetup from './ImageKitSetup'
import Message from './Message'

export default function ChatBox() {
  const { session, selectedChat, send, stop, pending, user, go, drafts, setDrafts, focusToken, openLibrary } = useAppContext()
  const end = useRef(null)
  const input = useRef(null)
  const id = selectedChat?._id
  const draft = drafts[id] || {}
  const prompt = draft.prompt || ''
  const mode = draft.mode || (isImageRequest(prompt) ? 'image' : 'text')
  const image = mode !== 'text'
  const needsSetup = mode === 'image' && !session.imagekit?.enabled
  const cost = image ? 2 : 1
  const waiting = pending && pending.id === id
  const messages = selectedChat?.messages
  const fresh = !messages?.length && !waiting
  const textLabel = session.textBackup ? session.text + ' · ' + session.textBackup + ' backup' : session.text
  const model = mode === 'sketch' ? 'Local sketch' : image ? 'ImageKit' : textLabel
  const modes = [['text', 'Text', MessageCircle], ['image', 'Image', Image], ['sketch', 'Sketch', PencilRuler]]
  const firstName = (user.name || 'User').trim().split(/\s+/)[0]
  useEffect(() => {
    if (focusToken) input.current?.focus()
  }, [focusToken])
  const limit = image ? 500 : session.text === 'Qwen 0.5B' ? 2400 : 8000

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [id, messages, waiting])

  function update(values) {
    setDrafts(prev => ({ ...prev, [id]: { ...prev[id], ...values } }))
  }

  function retryImage(text, nextMode = 'image') {
    update({ mode: nextMode, prompt: text, publish: false, saved: prompt.trim() ? draft : undefined })
    input.current.focus()
  }

  async function submit(event) {
    event.preventDefault()
    if (!prompt.trim() || pending || needsSetup || prompt.length > limit) return
    if (user.credits < cost) return go('/credits')
    update({ prompt: '', mode, publish: false, saved: undefined })
    input.current.focus()
    const ok = await send({
      mode, prompt: prompt.trim(), publish: image && Boolean(draft.publish), textOnly: draft.mode === 'text',
    })
    setDrafts(prev => {
      if (prev[id]?.prompt) return prev
      return { ...prev, [id]: ok ? {} : { ...draft, prompt } }
    })
  }

  return (
    <section className="chatbox">
      {fresh ? <div className="welcome">
        <Sparkles className="welcome-mark" size={35} strokeWidth={1.6} />
        <h1>Hello, <span>{firstName}</span></h1>
        <p>What would you like to create today?</p>
      </div> : <div className="conversation">
          <div className="messages" aria-live="polite">
            {messages?.map((msg, index) => <Message key={msg._id} message={msg}
              retryImage={!pending && !messages[index + 1]?.isImage ? retryImage : null}
              reuse={!pending ? retryImage : null} previous={messages[index - 1]} next={messages[index + 1]} />)}
            {waiting && <>
              <Message message={pending.prompt} />
              <div className="typing" role="status" aria-label="Generating response"><i /><i /><i /></div>
            </>}
            <div ref={end} />
          </div>
      </div>}
      <div className="composer">
        {draft.saved && !pending && <button className="restore-draft" onClick={() => {
          setDrafts(prev => ({ ...prev, [id]: draft.saved }))
          input.current.focus()
        }}><Undo2 size={14} />Restore previous draft</button>}
        {mode === 'image' && <ImageKitSetup />}
        <form onSubmit={submit} className="entry">
          {image && !needsSetup && <div className="image-options">
            {mode === 'sketch' && <p>Local landscape sketches support mountains, forests, oceans, deserts and city skylines.</p>}
            <label><input type="checkbox" checked={Boolean(draft.publish)} onChange={e => update({ publish: e.target.checked })} />Publish generated image to community</label>
          </div>}
          <div className="prompt-bar">
            <textarea ref={input} rows={1} aria-label="Prompt" maxLength={limit} value={prompt}
              placeholder={mode === 'sketch' ? 'Try a moonlit ocean…' : image ? 'Describe your image…' : 'Ask QuickGPT anything…'}
              onChange={e => update({ prompt: e.target.value, ...(!e.target.value && { mode: undefined, publish: false }) })}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  e.currentTarget.form.requestSubmit()
                }
              }} />
            <div className="input-actions">
              <div className="mode-switch" role="group" aria-label="Generation mode">
                {modes.map(([key, label, Icon]) => <button key={key} type="button" disabled={!!pending}
                  aria-pressed={key === mode} onClick={() => { update({ mode: key, publish: false }); input.current.focus() }}>
                  <Icon size={16} />{label}
                </button>)}
              </div>
              <button type="button" className="icon-btn library-btn" onClick={openLibrary} aria-label="Open prompt library" title="Prompt library"><BookOpen size={18} /></button>
              {pending ? <button type="button" key="stop" className="send" onClick={stop} aria-label="Stop response"><Square size={15} fill="currentColor" /></button> :
              <button type="submit" key="send" className="send" aria-label="Send prompt" disabled={needsSetup || !prompt.trim() || prompt.length > limit}><ArrowUp size={21} /></button>}
            </div>
          </div>
          <div className="status-line" role="status">
            {needsSetup ? <span>Connect ImageKit to generate images · No credits used</span> :
              prompt.length > limit ? <span role="alert">Shorten your prompt to {limit} characters.</span> :
              user.credits < cost ? <button type="button" onClick={() => go('/credits')}>Insufficient credits · Get more</button> :
              <span>{model} <b>·</b> {cost} credit{cost > 1 ? 's' : ''}{prompt.length >= limit * .8 ? ' · ' + prompt.length + '/' + limit : ''}</span>}
          </div>
        </form>
      </div>
      {fresh && !needsSetup && <Starters />}
    </section>
  )
}
