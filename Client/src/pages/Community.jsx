import { useEffect, useState } from 'react'
import { Heart, ArrowLeft, Search, Images } from 'lucide-react'
import { api, useAppContext } from '../context/useAppContext'
import { dummyPublishedImages } from '../assets/assets'
import PictureViewer from '../components/PictureViewer'

export default function Community() {
  const { go, chats, user, favorites, toggleFavorite } = useAppContext()
  const [images, setImages] = useState([])
  const [opened, setOpened] = useState(null)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('Community')
  const [query, setQuery] = useState('')
  const lastChange = chats[0]?.updatedAt
  useEffect(() => {
    let ignore = false
    api('/community').then(result => { if (!ignore) setImages(result.images) })
      .catch(err => { if (!ignore) setError(err.message) })
    return () => { ignore = true }
  }, [chats.length, lastChange])
  const mine = chats.flatMap(chat => chat.messages.flatMap((msg, index) => msg.isImage ? [{
    imageUrl: msg.content, userName: user.name, prompt: chat.messages[index - 1]?.content, provider: msg.provider,
    timestamp: msg.timestamp, published: msg.isPublished,
  }] : [])).sort((a,b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
  const community = [...images, ...dummyPublishedImages]
  const all = new Map([...community, ...mine].map(item => [item.imageUrl, item]))
  const list = filter === 'Community' ? community : filter === 'My images' ? mine : favorites.map(url => all.get(url)).filter(Boolean)
  const visible = list.filter(item => [item.userName, item.prompt, item.provider].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  return (
    <section className="page">
      <button className="back" onClick={() => go('/')}><ArrowLeft size={16} />Back to chat</button>
      <h1>Image gallery</h1>
      <div className="gallery-controls">
        <div className="tabs">
          {['Community','My images','Favorites'].map(tab => <button key={tab} aria-pressed={filter === tab}
            onClick={() => { setFilter(tab); setQuery('') }}>{tab}</button>)}
        </div>
        <label className="search-bar"><Search size={16} /><input type="search" aria-label="Search images" value={query}
          onChange={event => setQuery(event.target.value)} placeholder={filter === 'Community' ? 'Search creators' : 'Search images'} /></label>
      </div>
      {error && <p role="alert">{error}</p>}
      <p className="muted text-sm">{filter === 'Community' ? 'Shared creations and examples from GreatStack.' :
        filter === 'My images' ? 'Images from your chats. Only shared images appear in Community.' : 'Your favorites in this browser.'}</p>
      {!visible.length && <div className="empty"><Images size={28} />
        {query ? 'No matching images' : filter === 'Favorites' ? 'Tap the heart on an image to save it here.' : 'Create an image or sketch in chat to see it here.'}
      </div>}
      <div className="gallery">
        {visible.map(item => {
          const saved = favorites.includes(item.imageUrl)
          return <div className="art" key={item.imageUrl}>
            <button className="art-preview" onClick={() => setOpened(item)}>
              <img loading="lazy" src={item.imageUrl} alt={item.prompt || 'Artwork by ' + item.userName} />
              <span>{item.userName}{item.published === false && ' · Private'}</span>
            </button>
            <button className="icon-btn fav" aria-pressed={saved} aria-label={saved ? 'Remove favorite' : 'Add favorite'}
              onClick={() => toggleFavorite(item.imageUrl)}><Heart size={17} fill={saved ? 'currentColor' : 'none'} /></button>
          </div>
        })}
      </div>
      {opened && <PictureViewer item={opened} close={() => setOpened(null)} />}
    </section>
  )
}
