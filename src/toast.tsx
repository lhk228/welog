import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'

type Tone = 'ok' | 'bad'
interface Toast {
  id: number
  text: string
  tone: Tone
  leaving: boolean
}

const Ctx = createContext<(text: string, tone?: Tone) => void>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([])
  const seq = useRef(0)

  const show = useCallback((text: string, tone: Tone = 'ok') => {
    const id = ++seq.current
    setList((l) => [...l.slice(-2), { id, text, tone, leaving: false }])
    setTimeout(() => setList((l) => l.map((t) => (t.id === id ? { ...t, leaving: true } : t))), 2600)
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), 2900)
  }, [])

  return (
    <Ctx.Provider value={show}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {list.map((t) => (
          <div key={t.id} className={`toast toast-${t.tone}${t.leaving ? ' leaving' : ''}`}>
            {t.text}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  )
}

export function useToast() {
  return useContext(Ctx)
}
