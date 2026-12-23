import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Plus, X, LogOut, Trash2, Search, Images, PanelLeftClose, LibraryBig,
  MessageSquare, Pin, PinOff, Ellipsis, PencilLine, Download } from 'lucide-react'
import { useAppContext } from '../context/useAppContext'
import { assets } from '../assets/assets'
import { downloadChat, initials } from '../features'
import Modal from './Modal'

function ManageChat({ chat, close }) {
  const { editChat, removeChat, pending } = useAppContext()
  const [confirm, setConfirm] = useState(false)
  const [name, setName] = useState(chat.name)
  function rename(event) {
    event.preventDefault()
    if (name.trim()) {
      editChat(chat._id, { name: name.trim() })
      close()
    }
  }
  return <Modal title={confirm ? 'Delete chat?' : 'Chat options'} close={close} variant="manage">
    {confirm ? <>
      <p className="muted break-words">This removes “{chat.name}” and its images from QuickGPT, including images shared with the community.</p>
      <div className="dialog-actions">
        <button onClick={close}>Cancel</button>
        <button className="danger" disabled={!!pending} onClick={() => { removeChat(chat._id); close() }}>Delete chat</button>
      </div>
    </> : <>
      <form onSubmit={rename}>
        <label htmlFor="chat-name">Chat name</label>
        <div className="rename-line">
          <input id="chat-name" autoFocus value={name} maxLength={85} onChange={event => setName(event.target.value)} />
          <button className="primary" disabled={!name.trim() || name.trim() === chat.name}><PencilLine size={15} />Save</button>
        </div>
      </form>
      <p className="muted text-xs mt-2 mb-4">Names and pins are saved in this browser.</p>
      <button className="option" onClick={() => { editChat(chat._id, { pinned: !chat.pinned }); close() }}>
        {chat.pinned ? <PinOff /> : <Pin />}{chat.pinned ? 'Unpin chat' : 'Pin chat'}
      </button>
      {!!chat.messages.length && <button className="option" onClick={() => { downloadChat(chat); close() }}><Download />Export as Markdown</button>}
      <button className="option remove" disabled={!!pending} onClick={() => setConfirm(true)}><Trash2 />Delete chat</button>
    </>}
  </Modal>
}

export default function Sidebar() {
  const { user, chats, selectedChat, newChat, openChat, go, sidebar, setSidebar, setCollapsed,
    pending, logout, setNotice, openLibrary } = useAppContext()
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const [manage, setManage] = useState(null)
  const field = useRef(null)
  const { pathname } = useLocation()
  const key = search.toLowerCase().trim()
  const results = chats.filter(chat => chat.name.toLowerCase().includes(key) ||
    chat.messages.some(msg => !msg.isImage && msg.content.toLowerCase().includes(key)))
  const groups = [
    ['Pinned', results.filter(chat => chat.pinned)],
    [key ? 'Search results' : 'Recent chats', results.filter(chat => !chat.pinned)],
  ]

  useEffect(() => {
    function shortcuts(event) {
      if (document.querySelector('dialog[open]')) return
      if (event.key === 'Escape') {
        setSidebar(false)
        setSearch('')
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        if (window.matchMedia('(max-width: 767px)').matches) setSidebar(true)
        else setCollapsed(false)
        requestAnimationFrame(() => { field.current?.focus(); field.current?.select() })
      }
    }
    window.addEventListener('keydown', shortcuts)
    return () => window.removeEventListener('keydown', shortcuts)
  }, [setSidebar, setCollapsed])

  async function create() {
    setCreating(true)
    setSearch('')
    try { await newChat() } catch (err) { setNotice(err.message) }
    finally { setCreating(false) }
  }

  return (
    <aside className={'sidebar ' + (sidebar ? 'expanded' : '')} aria-label="Chat navigation">
      <div className="brand-row">
        <button className="brand" onClick={() => go('/')}><img src={assets.logo} alt="" width="35" />QuickGPT</button>
        <button className="icon-btn mobile-menu" aria-label="Close menu" onClick={() => setSidebar(false)}><X size={20} /></button>
        <button className="icon-btn desktop-menu" aria-label="Collapse sidebar" title="Collapse sidebar" onClick={() => setCollapsed(true)}><PanelLeftClose size={18} /></button>
      </div>
      <button className="primary new-chat" onClick={create} disabled={creating}><Plus size={19} />New chat</button>
      <label className="search-bar">
        <Search size={17} /><input ref={field} type="search" aria-label="Search conversations" placeholder="Search chats" value={search} onChange={e => setSearch(e.target.value)} />
        {!search && <kbd>Ctrl K</kbd>}
      </label>
      <nav className="quick-links">
        <button onClick={openLibrary}><LibraryBig size={18} />Prompt library</button>
        <button onClick={() => go('/community')} className={pathname === '/community' ? 'active' : ''}><Images size={18} />Image gallery</button>
      </nav>
      <div className="history">
        {!results.length && <p className="muted text-sm p-2">{key ? 'No matching chats' : 'Start a new chat'}</p>}
        {groups.map(([label, items]) => items.length > 0 && <section key={label}>
          <h2>{label}</h2>
          {items.map(chat => <div className={'thread ' + (selectedChat?._id === chat._id && pathname === '/' ? 'active' : '')} key={chat._id}>
            <button className="open-thread" onClick={() => openChat(chat._id)} title={chat.name}>
              {chat.pinned ? <Pin size={15} /> : <MessageSquare size={15} />}
              <span className="truncate">{chat.name}</span>
            </button>
            <button className="icon-btn options" aria-label={'Options for ' + chat.name} title="Chat options" onClick={() => setManage(chat)}>
              <Ellipsis size={17} />
            </button>
          </div>)}
        </section>)}
      </div>
      <div className="profile">
        <span className="initials">{initials(user.name)}</span>
        <div className="min-w-0 flex-1"><strong className="truncate">{user.name}</strong><span className="truncate muted">{user.email}</span></div>
        <button className="icon-btn" aria-label="Logout" title="Log out" onClick={logout} disabled={!!pending}><LogOut size={17} /></button>
      </div>
      {manage && <ManageChat chat={manage} close={() => setManage(null)} />}
    </aside>
  )
}
