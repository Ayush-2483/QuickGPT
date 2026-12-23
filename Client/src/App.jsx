import { useEffect, useState } from 'react'
import { Route, Routes, Navigate, useLocation } from 'react-router-dom'
import { Download, Gem, Menu, Moon, PanelLeftOpen, Sun, X } from 'lucide-react'
import Sidebar from './components/Sidebar'
import ChatBox from './components/ChatBox'
import Login from './pages/Login'
import Loading from './pages/Loading'
import Credits from './pages/Credits'
import Community from './pages/Community'
import { AppContext, useAppContext } from './context/useAppContext'
import { downloadChat } from './features'
import { Library } from './components/Prompts'
import Landscape from './components/Landscape'

function readPreference(key) {
  try { return JSON.parse(localStorage.getItem(key)) || {} } catch { return {} }
}

function Workspace() {
  const app = useAppContext()
  const { user, chats, selectedChat, setSidebar, sidebar, setTheme, theme, notice, setNotice, go, pending } = app
  const { pathname } = useLocation()
  const storageKey = 'quickgpt:organizer:' + user._id
  const [prefs, setPrefs] = useState(() => readPreference(storageKey))
  const [library, setLibrary] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [drafts, setDrafts] = useState({})
  const [focusToken, focus] = useState(0)
  const displayChats = chats.map(chat => ({ ...chat, name: prefs[chat._id]?.name || chat.name, pinned: prefs[chat._id]?.pinned }))
  const current = displayChats.find(chat => chat._id === selectedChat?._id)
  const chatPage = pathname === '/'
  const isWelcome = chatPage && !current?.messages.length && !(pending && pending.id === current?._id)
  const title = chatPage ? current?.name || 'New chat' : pathname === '/community' ? 'Gallery' : 'Credits'

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(prefs)) }
    catch { setNotice('Browser storage is unavailable. Changes will last until you close this page.') }
  }, [prefs, storageKey, setNotice])

  function editChat(id, patch) {
    setPrefs(prev => ({ ...prev, [id]: { ...prev[id], ...patch } }))
  }

  function toggleFavorite(url) {
    setPrefs(prev => {
      const saved = prev.saved || []
      return { ...prev, saved: saved.includes(url) ? saved.filter(item => item !== url) : [...saved, url] }
    })
  }

  function insertIdea({ prompt, mode }) {
    const id = current?._id
    setDrafts(prev => {
      const saved = prev[id]?.prompt?.trim() ? prev[id] : undefined
      return { ...prev, [id]: { prompt, mode, publish: false, saved } }
    })
    setLibrary(false)
    go('/')
    focus(n => n + 1)
  }

  const value = { ...app, chats: displayChats, selectedChat: current, editChat, collapsed, setCollapsed,
    favorites: prefs.saved || [], toggleFavorite, drafts, setDrafts, focusToken, insertIdea,
    openLibrary: () => { setSidebar(false); setLibrary(true) },
  }
  return <AppContext.Provider value={value}>
    <div className={'workspace' + (collapsed ? ' collapsed' : '')}>
      {sidebar && <button className="scrim" onClick={() => setSidebar(false)} aria-label="Close sidebar" />}
      <Sidebar />
      <main className={'main-area' + (isWelcome ? ' fresh' : '')}>
        {isWelcome && <Landscape />}
        <header className="topbar">
          <button className="icon-btn mobile-menu" onClick={() => setSidebar(true)} aria-label="Open sidebar"><Menu size={21} /></button>
          {collapsed && <button className="icon-btn desktop-menu" onClick={() => setCollapsed(false)} aria-label="Expand sidebar"><PanelLeftOpen size={19} /></button>}
          <span className="page-title truncate">{title}</span>
          <div className="top-actions">
            {chatPage && current?.messages.length > 0 &&
              <button className="icon-btn" onClick={() => downloadChat(current)} title="Export Markdown" aria-label="Export chat"><Download size={18} /></button>}
            <button className="icon-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label={theme === 'dark' ? 'Use light mode' : 'Use dark mode'} title="Switch theme">
              {theme === 'dark' ? <Sun size={20} /> : <Moon size={19} />}
            </button>
            <button className="balance" onClick={() => go('/credits')}><Gem size={16} />{user.credits} credits</button>
          </div>
        </header>
        <Routes>
          <Route path="/" element={<ChatBox />} />
          <Route path="/credits" element={<Credits />} />
          <Route path="/community" element={<Community />} />
          <Route path="/loading" element={<Loading checkout />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      {library && <Library close={() => setLibrary(false)} />}
      {notice && <div className="toast" role="status">{notice}<button aria-label="Dismiss" onClick={() => setNotice('')}><X size={16} /></button></div>}
    </div>
  </AppContext.Provider>
}

export default function App() {
  const { session, user, error } = useAppContext()
  if (!session) return <Loading error={error} />
  if (!user) return <Login />
  return <Workspace key={user._id} />
}
