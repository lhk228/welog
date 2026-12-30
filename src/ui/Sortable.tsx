// 끌어다 놓아 순서를 바꾸는 목록. 손잡이를 잡고 위아래로 끌면 지나가는 자리마다 순서가 바뀌고,
// 나머지 줄은 새 자리로 부드럽게 미끄러진다(FLIP). 키보드는 손잡이에서 ↑↓.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { scrollParent } from '../scroll'

interface Props {
  ids: string[]
  onChange: (ids: string[]) => void
  render: (id: string, index: number) => ReactNode
  label: (id: string) => string
  /** 목록·줄에 덧붙일 클래스 (카드 모양 등) */
  className?: string
  itemClass?: (id: string) => string
  /** false 면 손잡이를 탭 순서에서 뺀다(마우스로는 그대로 쓴다) */
  handleTabbable?: boolean
}

export function Sortable({ ids, onChange, render, label, className = '', itemClass, handleTabbable = true }: Props) {
  const box = useRef<HTMLOListElement>(null)
  const rects = useRef(new Map<string, number>())
  const [dragging, setDragging] = useState<string | null>(null)
  const [live, setLive] = useState('')
  // 끄는 중인 줄 — 잡은 지점(줄 위쪽에서 몇 px)과 마지막 포인터 높이
  const drag = useRef<{ sid: string; grab: number; y: number } | null>(null)

  const itemOf = (sid: string) => box.current?.querySelector<HTMLElement>(`[data-sort-id="${sid}"]`) ?? null

  /** 끄는 줄을 포인터 높이에 붙인다 — 지금 자리(레이아웃 위치)에서 포인터까지만큼 옮긴다 */
  const follow = () => {
    const d = drag.current
    const el = d && itemOf(d.sid)
    if (!d || !el || !box.current) return
    const slotTop = box.current.getBoundingClientRect().top + el.offsetTop
    el.style.transform = `translateY(${d.y - d.grab - slotTop}px)`
  }

  // 순서가 바뀌면 다른 줄은 이전 자리에서 새 자리로 미끄러지고, 끄는 줄은 계속 포인터에 붙어 있다
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const items = [...el.querySelectorAll<HTMLElement>('[data-sort-id]')]
    const firstPaint = rects.current.size === 0
    for (const it of items) {
      const sid = it.dataset.sortId!
      if (sid === drag.current?.sid || it.dataset.settling) continue
      const prev = rects.current.get(sid)
      const now = it.getBoundingClientRect().top
      if (prev !== undefined && prev !== now) {
        it.style.transition = 'none'
        it.style.transform = `translateY(${prev - now}px)`
        requestAnimationFrame(() => {
          it.style.transition = 'transform 420ms cubic-bezier(0.16, 1, 0.3, 1)'
          it.style.transform = ''
          // 끝나면 줄에 붙여 둔 전환을 떼어, 삭제·강조 같은 스타일 전환이 가려지지 않게 한다
          window.setTimeout(() => {
            if (!it.style.transform) it.style.transition = ''
          }, 450)
        })
      }
      // 새로 생긴 줄 — 높이 0에서 펼쳐지며 나타나고, 아래 내용은 그만큼 부드럽게 밀려 내려간다 (처음 그릴 때는 제외)
      if (prev === undefined && !firstPaint && !it.dataset.grown) grow(it)
      rects.current.set(sid, now)
    }
    follow()
  }, [ids, dragging])

  // 끄는 중에 본문이 스크롤되면 끄는 줄이 포인터에서 떨어지지 않게 다시 붙인다
  useEffect(() => {
    if (!dragging) return
    const sc = scrollParent(box.current)
    const on = () => follow()
    sc?.addEventListener('scroll', on, { passive: true })
    return () => sc?.removeEventListener('scroll', on)
  }, [dragging])

  // 새 카드 — 자리(높이)가 먼저 열려 아래 내용이 밀려 내려가고, 카드는 살짝 아래에서 솟아오르며 커진다(팝, 약 0.4초)
  const grow = (it: HTMLElement) => {
    it.dataset.grown = '1'
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      it.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 360, easing: 'ease-out' })
      return
    }
    const h = it.offsetHeight
    const gap = parseFloat(getComputedStyle(it.parentElement!).rowGap) || 0
    it.animate(
      [
        { height: '0px', marginTop: `${-gap}px`, paddingTop: '0px', paddingBottom: '0px', overflow: 'clip' },
        { height: `${h}px`, marginTop: '0px', overflow: 'clip', offset: 0.55 },
        { height: `${h}px`, marginTop: '0px' },
      ],
      { duration: 420, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
    )
    // 팝 — 끝에서 아주 조금 넘었다가 자리 잡는다
    it.animate(
      [
        { opacity: 0, transform: 'translateY(14px) scale(0.94)' },
        { opacity: 1, transform: 'translateY(-2px) scale(1.012)', offset: 0.7 },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    )
  }

  const moveTo = (from: number, to: number) => {
    if (to < 0 || to >= ids.length || from === to) return
    const next = [...ids]
    const [x] = next.splice(from, 1)
    next.splice(to, 0, x)
    onChange(next)
    setLive(`${label(x)}을 ${to + 1}번째로 옮겼어요`)
  }

  const onPointerDown = (e: React.PointerEvent, sid: string) => {
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    const el = itemOf(sid)
    if (!el) return
    drag.current = { sid, grab: e.clientY - el.getBoundingClientRect().top, y: e.clientY }
    // 끄는 동안은 위치를 바로바로 따라가게 — 위치 전환을 끄고 그림자·크기만 부드럽게
    el.style.transition = 'box-shadow 360ms ease-out, border-color 360ms ease-out, scale 360ms ease-out'
    setDragging(sid)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || !box.current) return
    d.y = e.clientY
    follow()
    // 스크롤 영역 위아래 끝에 닿으면 천천히 스크롤 (창 안이면 창 본문, 아니면 페이지 본문)
    const sc = scrollParent(box.current)
    if (sc) {
      const r = sc === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : sc.getBoundingClientRect()
      if (e.clientY < r.top + 48) sc.scrollTop -= 12
      else if (e.clientY > r.bottom - 48) sc.scrollTop += 12
    }
    // 끄는 줄의 가운데가 이웃 줄의 가운데를 넘으면 자리를 바꾼다 (이웃은 움직이는 중이라 레이아웃 위치로 잰다)
    const el = itemOf(d.sid)
    if (!el) return
    const top = box.current.getBoundingClientRect().top
    const center = d.y - d.grab + el.offsetHeight / 2
    const items = [...box.current.querySelectorAll<HTMLElement>('[data-sort-id]')]
    const from = ids.indexOf(d.sid)
    for (let i = 0; i < items.length; i++) {
      if (i === from) continue
      const mid = top + items[i].offsetTop + items[i].offsetHeight / 2
      if ((i < from && center < mid) || (i > from && center > mid)) {
        moveTo(from, i)
        break
      }
    }
  }

  // 놓으면 지금 자리에서 들어갈 칸으로 부드럽게 내려앉는다
  const onPointerUp = () => {
    const d = drag.current
    if (!d) return
    drag.current = null
    const el = itemOf(d.sid)
    if (el) {
      el.dataset.settling = '1'
      el.style.transition = 'transform 420ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 360ms ease-out, scale 360ms ease-out'
      el.style.transform = ''
      window.setTimeout(() => {
        delete el.dataset.settling
        el.style.transition = ''
        rects.current.set(d.sid, el.getBoundingClientRect().top)
      }, 450)
    }
    setDragging(null)
  }

  return (
    <>
      <ol ref={box} className={`sortable ${className}`} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
        {ids.map((sid, i) => (
          <li key={sid} data-sort-id={sid} className={`sort-item${dragging === sid ? ' lifted' : ''} ${itemClass?.(sid) ?? ''}`}>
            <div className="sort-body">{render(sid, i)}</div>
            <button
              type="button"
              className="sort-handle"
              tabIndex={handleTabbable ? undefined : -1}
              aria-label={`${label(sid)} 순서 옮기기, 위아래 화살표로 옮겨요`}
              onPointerDown={(e) => onPointerDown(e, sid)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                  e.preventDefault()
                  moveTo(i, i + (e.key === 'ArrowUp' ? -1 : 1))
                  requestAnimationFrame(() => box.current?.querySelector<HTMLElement>(`[data-sort-id="${sid}"] .sort-handle`)?.focus())
                }
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <circle cx="9" cy="6" r="1.6" /><circle cx="15" cy="6" r="1.6" /><circle cx="9" cy="12" r="1.6" /><circle cx="15" cy="12" r="1.6" /><circle cx="9" cy="18" r="1.6" /><circle cx="15" cy="18" r="1.6" />
              </svg>
            </button>
          </li>
        ))}
      </ol>
      <span className="sr-only" aria-live="polite">
        {live}
      </span>
    </>
  )
}
