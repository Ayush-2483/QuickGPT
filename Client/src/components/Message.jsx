import { lazy, Suspense, useState } from 'react'
import moment from 'moment'
import { Check, Copy, Download, ImagePlus, CornerDownLeft } from 'lucide-react'
import { isImageRequest } from '../imagePrompt'
import { useAppContext } from '../context/useAppContext'
import { assets } from '../assets/assets'
import PictureViewer from './PictureViewer'
import { initials } from '../features'

const RichText = lazy(() => import('./RichText'))

export default function Message({ message, retryImage, previous, reuse, next }) {
  const [copied, setCopied] = useState(false)
  const [preview, setPreview] = useState(false)
  const { setNotice, user } = useAppContext()
  const mine = message.role === 'user'
  async function copy() {
    try {
      await navigator.clipboard.writeText(message.content)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch { setNotice('Copy is unavailable. Select the message text to copy it.') }
  }
  return (
    <article className={'message ' + (mine ? 'mine' : '')}>
      {mine ? <span className="initials">{initials(user.name)}</span> : <img className="avatar" width="32" src={assets.logo} alt="QuickGPT" />}
      <div className="bubble">
        {mine ? <p className="whitespace-pre-wrap">{message.content}</p> : message.isImage ?
          <button onClick={() => setPreview(true)} aria-label="Enlarge image"><img className="generated" width="400" height="400" src={message.content} alt={previous?.content || 'Generated image'} /></button>
          : <Suspense fallback={<p>{message.content}</p>}><RichText>{message.content}</RichText></Suspense>}
        <footer>
          <time title={moment(message.timestamp).format('LLL')}>{moment(message.timestamp).format('h:mm A')}</time>
          {mine && retryImage && isImageRequest(message.content) &&
            <button type="button" className="retry-image" onClick={() => retryImage(message.content)}>
              <ImagePlus size={14} />Try with ImageKit
            </button>}
          {mine && reuse && !isImageRequest(message.content) &&
            <button className="reuse" title="Use this prompt again" aria-label="Reuse prompt" onClick={() => reuse(message.content, next?.isImage ? (next.provider === 'ImageKit' ? 'image' : 'sketch') : 'text')}><CornerDownLeft size={15} /></button>}
          {message.isPublished && <span>· Shared</span>}
          {message.isImage ? <a href={message.content} download="quickgpt.webp" aria-label="Download image"><Download size={15} /></a>
            : !mine && <button aria-label="Copy response" title="Copy response" onClick={copy}>{copied ? <Check size={15} /> : <Copy size={15} />}</button>}
        </footer>
      </div>
      {preview && <PictureViewer item={{ userName: user.name, imageUrl: message.content, prompt: previous?.content }} close={() => setPreview(false)} />}
    </article>
  )
}
