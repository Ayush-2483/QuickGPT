import { useState } from 'react'
import { ArrowUpRight, CodeXml, Compass, Feather, GraduationCap, Image, Mountain, Search, Shuffle } from 'lucide-react'
import { ideas } from '../features'
import { useAppContext } from '../context/useAppContext'
import Modal from './Modal'

const categories = { Write: Feather, Code: CodeXml, Imagine: Image, Explore: Compass, Learn: GraduationCap, Sketch: Mountain }

function Idea({ idea }) {
  const { insertIdea } = useAppContext()
  const Icon = categories[idea.category]
  return <button className="idea" data-category={idea.category} onClick={() => insertIdea(idea)}>
    <span className="idea-label"><i><Icon size={16}/></i>{idea.category}<ArrowUpRight size={16} /></span>
    <span>{idea.title}</span>
  </button>
}

export function Starters() {
  const [start, setStart] = useState(0)
  return <div className="starters">
    <div className="suggest-heading">
      <h2>Try a prompt</h2>
      <button onClick={() => setStart((start + 3) % ideas.length)}><Shuffle size={15} />Shuffle</button>
    </div>
    <div className="idea-grid">{ideas.slice(start,start + 3).map(idea => <Idea key={idea.title} idea={idea} />)}</div>
  </div>
}

export function Library({ close }) {
  const [filter, setFilter] = useState('All')
  const [search, setSearch] = useState('')
  const visible = ideas.filter(item => (filter === 'All' || item.category === filter) &&
    (item.title + ' ' + item.category + ' ' + item.prompt).toLowerCase().includes(search.toLowerCase().trim()))
  return <Modal title="Prompt library" close={close} variant="library">
    <p className="muted">Choose a starting point, then edit it before sending.</p>
    <label className="search-bar"><Search size={17} /><input type="search" autoFocus aria-label="Search prompts" placeholder="Search prompts" value={search} onChange={e => setSearch(e.target.value)} /></label>
    <div className="tabs">
      {['All', ...Object.keys(categories)].map(key =>
        <button key={key} onClick={() => setFilter(key)} aria-pressed={filter === key}>{key}</button>)}
    </div>
    {visible.length ? <div className="idea-grid">{visible.map(idea => <Idea key={idea.title} idea={idea} />)}</div>
      : <p className="empty">No prompts found. Try a different search.</p>}
  </Modal>
}

