import { useEffect, useRef, useState } from 'react'

/* Custom cursor: an orange square dot that follows the pointer, plus a ring
   that springs open with a label whenever the pointer is over an element
   carrying a `data-cur` attribute. */
export default function Cursor() {
  const ref = useRef<HTMLDivElement | null>(null)
  const [mode, setMode] = useState<'out' | 'idle' | 'lbl'>('out')
  const [label, setLabel] = useState('')
  const [tone, setTone] = useState<'dark' | 'light'>('dark')
  const state = useRef({ mode: 'out', label: '', tone: 'dark' })

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (window.matchMedia('(hover: none)').matches) return

    const onMove = (e: PointerEvent) => {
      el.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`
      const target = e.target as HTMLElement | null
      const tagged = target?.closest?.('[data-cur]') as HTMLElement | null
      const themed = target?.closest?.('[data-theme]') as HTMLElement | null
      const nextTone = themed?.dataset.theme === 'light' ? 'light' : 'dark'
      const nextMode = tagged ? 'lbl' : 'idle'
      const nextLabel = tagged ? tagged.dataset.cur || '' : ''

      const s = state.current
      if (s.mode !== nextMode) {
        s.mode = nextMode
        setMode(nextMode)
      }
      if (s.label !== nextLabel) {
        s.label = nextLabel
        setLabel(nextLabel)
      }
      if (s.tone !== nextTone) {
        s.tone = nextTone
        setTone(nextTone)
      }
    }
    const onLeave = () => {
      state.current.mode = 'out'
      setMode('out')
    }

    window.addEventListener('pointermove', onMove, { passive: true })
    document.addEventListener('pointerleave', onLeave)
    window.addEventListener('blur', onLeave)
    return () => {
      window.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerleave', onLeave)
      window.removeEventListener('blur', onLeave)
    }
  }, [])

  return (
    <div ref={ref} className="cgcur" data-m={mode} data-t={tone} aria-hidden="true">
      <i className="cgcur-dot" />
      <span className="cgcur-ring">{label}</span>
    </div>
  )
}
