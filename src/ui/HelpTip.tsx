// 도움말 아이콘 — 화면에 설명 글을 늘어놓지 않고, 항목 옆 작은 물음표에 올리거나 초점을 주면 말풍선으로 보여 준다.
// 키보드로 닿을 수 있고(Esc 로 닫음), 스칠 때 깜빡이지 않게 뜨기 전 짧게 기다린다. 화면 끝에서는 안쪽으로 당기거나 위로 뒤집는다.
// 나타날 때는 살짝 떠오르고 사라질 때는 페이드만 한다. 움직임 줄이기 설정이면 투명도만 바뀐다.
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'

const OPEN_DELAY = 200
const CLOSE_DELAY = 120
const EXIT_MS = 360

export function HelpTip({ text, rows, label = '도움말', className = '' }: { text?: string; /** 왼쪽 입력, 오른쪽 결과 */ rows?: [string, string][]; label?: string; className?: string }) {
  const anchor = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const timer = useRef<number | null>(null)
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [placed, setPlaced] = useState(false)
  const [style, setStyle] = useState<CSSProperties>({ visibility: 'hidden' })
  const [side, setSide] = useState<'bottom' | 'top'>('bottom')
  const tipId = useId()

  if (open && !mounted) setMounted(true)

  const later = (fn: () => void, ms: number) => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = window.setTimeout(fn, ms)
  }
  const show = () => later(() => setOpen(true), OPEN_DELAY)
  const hide = () => later(() => setOpen(false), CLOSE_DELAY)

  useEffect(() => {
    if (open || !mounted) return
    const t = window.setTimeout(() => {
      setMounted(false)
      setPlaced(false)
      setStyle({ visibility: 'hidden' })
    }, EXIT_MS)
    return () => clearTimeout(t)
  }, [open, mounted])
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), [])
  // 스크롤하거나 창 크기가 바뀌면 자리가 어긋나므로 닫는다
  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [open])

  useLayoutEffect(() => {
    if (!mounted) return
    const a = anchor.current?.getBoundingClientRect()
    const box = panel.current?.getBoundingClientRect()
    if (!a || !box) return
    const gap = 6
    const below = window.innerHeight - a.bottom
    const s = below < box.height + gap + 8 && a.top > below ? 'top' : 'bottom'
    const left = Math.min(Math.max(8, a.left + a.width / 2 - box.width / 2), window.innerWidth - box.width - 8)
    setSide(s)
    setStyle(s === 'bottom' ? { left, top: a.bottom + gap } : { left, top: a.top - gap - box.height })
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => setPlaced(true)))
    return () => cancelAnimationFrame(raf)
  }, [mounted])

  return (
    <>
      <button
        ref={anchor}
        type="button"
        className={`help-tip ${className}`.trim()}
        aria-label={label}
        aria-describedby={open ? tipId : undefined}
        data-open={open || undefined}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={() => later(() => setOpen(true), 0)}
        onBlur={hide}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <circle cx="12" cy="12" r="9.5" />
          <path d="M9.4 9.2a2.7 2.7 0 0 1 5.2 1c0 1.8-2.6 2.2-2.6 3.8" />
          <path d="M12 17.4h.01" />
        </svg>
      </button>
      {mounted &&
        createPortal(
          <div
            ref={panel}
            id={tipId}
            role="tooltip"
            className="help-panel"
            data-side={side}
            data-shown={open && placed ? '' : undefined}
            style={style}
            onMouseEnter={() => timer.current && clearTimeout(timer.current)}
            onMouseLeave={hide}
          >
            {rows ? (
              <dl className="help-rows">
                {rows.map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              text
            )}
          </div>,
          document.body,
        )}
    </>
  )
}
