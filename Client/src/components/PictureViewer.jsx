import { Download, Heart } from 'lucide-react'
import { useAppContext } from '../context/useAppContext'
import Modal from './Modal'

export default function PictureViewer({ item, close }) {
  const { favorites, toggleFavorite } = useAppContext()
  const saved = favorites.includes(item.imageUrl)
  return <Modal title={item.userName} close={close} variant="picture-viewer">
    <img src={item.imageUrl} alt={item.prompt || 'Artwork by ' + item.userName} />
    <div className="picture-caption">
      <p>{item.prompt || item.provider}</p>
      <button className="icon-btn fav" aria-label={saved ? 'Remove favorite' : 'Add favorite'} aria-pressed={saved} onClick={() => toggleFavorite(item.imageUrl)}>
        <Heart size={20} fill={saved ? 'currentColor' : 'none'} /></button>
      <a className="icon-btn" href={item.imageUrl} download aria-label="Download image"><Download size={20} /></a>
    </div>
  </Modal>
}
