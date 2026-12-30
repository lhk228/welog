// 창. 누른 버튼 자리에서 그대로 커져 열리고(같은 요소가 이어지는 전환), 닫을 때는 그 자리로 줄어들며 돌아간다.
// 누른 자리를 모르면 가운데서 살짝 튀며(용수철) 커진다. 바깥 누르기·Esc·닫기 버튼으로 닫는다.
// 머리와 아래 버튼 줄(footer)은 제자리에 두고 본문만 스크롤한다.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Close } from './Icons'

const OPEN_MS = 460
const CLOSE_MS = 380

/** 누른 요소의 자리 — 열 때 넘겨 주면 그 자리에서 커진다 */
export type Origin = { x: number; y: number; w: number; h: number } | null

export const originOf = (el: Element | null): Origin => {
  const r = el?.getBoundingClientRect()
  return r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null
}

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function Modal({ title, onClose, children, footer, wide, origin = null, className = '' }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean; origin?: Origin; className?: string }) {
  const [shown, setShown] = useState(false)
  // 닫히는 중 — 크기·위치는 그대로 두고 창과 배경막이 함께 투명해지기만 한다
  const [leaving, setLeaving] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const overlay = useRef<HTMLDivElement>(null)
  const closing = useRef(false)

  /** 누른 자리로 되돌아가는 변형 */
  const fromOrigin = useCallback(() => {
    const el = box.current
    if (!el || !origin || reduced()) return ''
    // 변형을 잠깐 떼고 원래 자리·크기를 잰다 (개발 모드에서 효과가 두 번 돌아도 같은 값이 나오게)
    const prev = el.style.transform
    const prevT = el.style.transition
    el.style.transition = 'none'
    el.style.transform = 'none'
    const r = el.getBoundingClientRect()
    el.style.transform = prev
    el.style.transition = prevT
    const sx = Math.max(0.05, origin.w / r.width)
    const sy = Math.max(0.05, origin.h / r.height)
    return `translate(${origin.x - r.left}px, ${origin.y - r.top}px) scale(${sx}, ${sy})`
  }, [origin])

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const from = fromOrigin()
    if (from) {
      el.style.transformOrigin = '0 0'
      el.style.transition = 'none'
      el.style.transform = from
    }
    const t = requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (from) {
          el.style.transition = `transform ${OPEN_MS}ms var(--spring), opacity 360ms var(--ease-out)`
          el.style.transform = ''
        }
        setShown(true)
      }),
    )
    return () => cancelAnimationFrame(t)
  }, [fromOrigin])

  const close = useCallback(() => {
    if (closing.current) return
    closing.current = true
    // 움직임 줄이기면 바로 사라진다
    if (reduced()) {
      onClose()
      return
    }
    setLeaving(true)
    window.setTimeout(onClose, CLOSE_MS)
  }, [onClose])

  // 저장 같이 부모가 창을 바로 치우는 경우에도 똑같이 사라지게 — 창이 없어지는 순간 같은 모양의 복사본을 남겨 투명하게만 지운다
  useLayoutEffect(() => {
    const node = overlay.current
    return () => {
      if (closing.current || !node || reduced()) return
      const ghost = node.cloneNode(true) as HTMLElement
      const live = node.querySelectorAll<HTMLInputElement>('input, textarea')
      ghost.querySelectorAll<HTMLInputElement>('input, textarea').forEach((el, i) => {
        if (el.tagName === 'TEXTAREA') el.textContent = live[i]?.value ?? ''
        else el.setAttribute('value', live[i]?.value ?? '')
      })
      ghost.setAttribute('aria-hidden', 'true')
      ghost.style.pointerEvents = 'none'
      ghost.classList.add('shown')
      document.body.appendChild(ghost)
      requestAnimationFrame(() => ghost.classList.add('leaving'))
      window.setTimeout(() => ghost.remove(), CLOSE_MS + 60)
    }
  }, [])

  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      // 열린 선택 상자가 Esc 를 먼저 받는다
      if (e.key !== 'Escape' || document.querySelector('.sel-float, .day-card.live')) return
      // 창이 겹쳐 있으면 맨 위 창만 닫는다
      const tops = document.querySelectorAll('.overlay:not([aria-hidden])')
      if (tops[tops.length - 1] === overlay.current) close()
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [close])

  return createPortal(
    <div ref={overlay} className={`overlay${shown ? ' shown' : ''}${leaving ? ' leaving' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div ref={box} className={`dialog${wide ? ' wide' : ''}${origin ? ' from-origin' : ''}${className ? ` ${className}` : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="dialog-head">
          <h2 className="dialog-title">{title}</h2>
          <button type="button" className="btn btn-sub btn-icon" aria-label="닫기" onClick={close}>
            <Close />
          </button>
        </div>
        <div className="dialog-body">{children}</div>
        {footer && <div className="dialog-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}
