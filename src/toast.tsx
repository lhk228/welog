import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

// 퇴장 시간 — CSS 의 --exit-ms 와 같은 값. 요소는 이 시간이 지난 뒤에만 지운다(퇴장 도중에 사라지면 깜빡 끊겨 보인다)
const EXIT_MS = 400

type Tone = 'ok' | 'bad'
interface Toast {
  id: number
  text: string
  tone: Tone
  leaving: boolean
}

const Ctx = createContext<(text: string, tone?: Tone) => void>(() => {})

/** 스낵바 — 방금 한 행동의 결과와 되돌리기 같은 동작 단추, 남은 시간 막대. 마우스를 올리면 멈춘다 */
export interface SnackOptions {
  actionLabel: string
  onAction: () => void | Promise<void>
  ms?: number
}
interface Snack extends SnackOptions {
  id: number
  text: string
  leaving: boolean
}
const SnackCtx = createContext<(text: string, opts: SnackOptions) => void>(() => {})

function SnackItem({ snack, onLeave, onGone }: { snack: Snack; onLeave: () => void; onGone: () => void }) {
  const ms = snack.ms ?? 6000
  const left = useRef(ms)
  const started = useRef(Date.now())
  const timer = useRef(0)
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (paused || snack.leaving) return
    started.current = Date.now()
    timer.current = window.setTimeout(onLeave, left.current)
    return () => {
      window.clearTimeout(timer.current)
      left.current = Math.max(0, left.current - (Date.now() - started.current))
    }
  }, [paused, snack.leaving, onLeave])
  useEffect(() => {
    if (!snack.leaving) return
    const t = window.setTimeout(onGone, EXIT_MS + 40)
    return () => window.clearTimeout(t)
  }, [snack.leaving, onGone])
  return (
    <div className={`slot${snack.leaving ? ' leaving' : ''}`}>
    <div className="slot-in">
    <div className="slot-pad">
    <div className="snackbar" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <span className="snack-text">{snack.text}</span>
      <button
        type="button"
        className="btn btn-sub btn-sm"
        onClick={async () => {
          onLeave()
          await snack.onAction()
        }}
      >
        {snack.actionLabel}
      </button>
      <span className="snack-bar" style={{ animationDuration: `${ms}ms`, animationPlayState: paused || snack.leaving ? 'paused' : 'running' }} aria-hidden />
    </div>
    </div>
    </div>
    </div>
  )
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([])
  const seq = useRef(0)
  const [snacks, setSnacks] = useState<Snack[]>([])

  // 퇴장 — 먼저 leaving 으로 바꿔 아래로 미끄러지며 투명해지게 하고, 같은 시간이 지난 뒤에만 목록에서 지운다
  const leaveToast = useCallback((id: number) => {
    setList((l) => l.map((t) => (t.id === id ? { ...t, leaving: true } : t)))
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), EXIT_MS + 40)
  }, [])
  const show = useCallback(
    (text: string, tone: Tone = 'ok') => {
      const id = ++seq.current
      setList((l) => {
        // 세 개를 넘으면 가장 오래된 것을 바로 지우지 않고 같은 방식으로 내보낸다
        const live = l.filter((t) => !t.leaving)
        if (live.length >= 3) setTimeout(() => leaveToast(live[0].id), 0)
        return [...l, { id, text, tone, leaving: false }]
      })
      setTimeout(() => leaveToast(id), 2600)
    },
    [leaveToast],
  )

  const snack = useCallback((text: string, opts: SnackOptions) => {
    const id = ++seq.current
    setSnacks((l) => [...l.map((t) => ({ ...t, leaving: true })), { ...opts, id, text, leaving: false }])
  }, [])
  const leave = useCallback((id: number) => setSnacks((l) => l.map((t) => (t.id === id ? { ...t, leaving: true } : t))), [])
  const gone = useCallback((id: number) => setSnacks((l) => l.filter((t) => t.id !== id)), [])

  return (
    <Ctx.Provider value={show}>
      <SnackCtx.Provider value={snack}>
      {children}
      <div className="snackbars" role="status" aria-live="polite">
        {snacks.map((t) => (
          <SnackItem key={t.id} snack={t} onLeave={() => leave(t.id)} onGone={() => gone(t.id)} />
        ))}
      </div>
      <div className="toasts" role="status" aria-live="polite">
        {list.map((t) => (
          <div key={t.id} className={`slot${t.leaving ? ' leaving' : ''}`}>
            <div className="slot-in">
              <div className="slot-pad">
                <div className={`toast toast-${t.tone}`}>{t.text}</div>
              </div>
            </div>
          </div>
        ))}
      </div>
      </SnackCtx.Provider>
    </Ctx.Provider>
  )
}

export function useToast() {
  return useContext(Ctx)
}

export function useSnackbar() {
  return useContext(SnackCtx)
}
