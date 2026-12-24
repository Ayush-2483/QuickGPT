import { useEffect, useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { AppContext, api } from './useAppContext'

export function AppContextProvider({ children }) {
  const navigate = useNavigate()
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark')
  const [session, setSession] = useState(null)
  const [selectedId, selectId] = useState('')
  const [sidebar, setSidebar] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState(null)
  const controller = useRef()
  const chats = session?.chats || []
  const selectedChat = chats.find(chat => chat._id === selectedId) || chats[0]

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    localStorage.setItem('theme', theme)
  }, [theme])

  useEffect(() => {
    const expired = () => {
      controller.current?.abort()
      setSession({ user: null })
      selectId('')
      setSidebar(false)
    }
    window.addEventListener('session-expired', expired)
    const request = new AbortController()
    api('/session', null, { signal: request.signal })
      .then(data => { if (!request.signal.aborted) setSession(data) })
      .catch(() => { if (!request.signal.aborted) setError('Cannot connect to the QuickGPT server.') })
    return () => {
      request.abort()
      window.removeEventListener('session-expired', expired)
    }
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 4000)
    return () => clearTimeout(timer)
  }, [notice])

  function go(path) {
    navigate(path)
    setSidebar(false)
  }

  function openChat(id) {
    selectId(id)
    go('/')
  }

  async function logout() {
    try {
      controller.current?.abort()
      await api('/auth/logout', {})
      setSession({ user: null })
      selectId('')
      go('/')
    } catch (err) { setNotice(err.message) }
  }

  async function newChat() {
    const empty = chats.find(chat => !chat.messages.length && pending?.id !== chat._id)
    if (empty) return openChat(empty._id)
    const { chat } = await api('/chats', {})
    setSession(prev => ({ ...prev, chats: [chat, ...prev.chats] }))
    openChat(chat._id)
    return chat
  }

  async function removeChat(id) {
    try {
      await api('/chats/' + id, {}, { method: 'DELETE' })
      setSession(prev => ({ ...prev, chats: prev.chats.filter(chat => chat._id !== id) }))
      setNotice('Chat deleted')
    } catch (err) { setNotice(err.message) }
  }

  function setCredits(credits) {
    setSession(prev => prev?.user?._id === session.user?._id && prev?.user
      ? { ...prev, user: { ...prev.user, credits } } : prev)
  }

  async function send(draft) {
    if (controller.current) return
    const request = new AbortController()
    controller.current = request
    const prompt = { role: 'user', content: draft.prompt, timestamp: Date.now() }
    setPending({ id: selectedChat?._id, prompt })
    try {
      const target = selectedChat || await newChat()
      setPending({ id: target._id, prompt })
      const { chat, credits, warning } = await api('/chats/' + target._id + '/messages', draft, { signal: request.signal })
      if (warning) setNotice(warning)
      setSession(prev => prev?.user?._id === session.user._id ? {
        ...prev, user: { ...prev.user, credits },
        chats: [chat, ...prev.chats.filter(item => item._id !== chat._id)],
      } : prev)
    } catch (err) {
      if (err.name !== 'AbortError') setNotice(err.message)
      return false
    } finally {
      controller.current = null
      setPending(null)
    }
    return true
  }

  const value = {
    user: session?.user, session, setSession, error, chats, selectedChat, newChat, openChat, removeChat,
    theme, setTheme, go, logout, notice, setNotice, sidebar, setSidebar, send, pending, setCredits,
    stop: () => controller.current?.abort(),
  }
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}
