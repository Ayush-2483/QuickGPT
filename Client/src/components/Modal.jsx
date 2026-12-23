import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

export default function Modal({ title, close, children, variant = '' }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog className={'modal ' + variant} aria-label={title} ref={ref}
    onCancel={close} onClick={event => { if (event.target === event.currentTarget) close() }}>
    <div className="modal-inner">
      <div className="modal-heading">
        <h2>{title}</h2>
        <button className="icon-btn" aria-label="Close dialog" onClick={close}><X size={19} /></button>
      </div>
      {children}
    </div>
  </dialog>
}
