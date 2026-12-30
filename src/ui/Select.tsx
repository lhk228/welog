// 브라우저 기본 select 대신 쓰는 선택 상자. 마에스트로 kit/Select 를 위로그 토큰에 맞게 옮겼다.
// 키보드: ↑↓ 이동 · Home/End · Enter/Space 고르기 · Esc 닫기 · 글자 입력으로 찾기
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { createPortal } from 'react-dom'

export interface SelectOption<T extends string = string> {
  value: T
  label: string
  /** 목록에서 이름 아래 작게 */
  description?: string
  /** 같은 group 끼리 묶고 제목을 단다 */
  group?: string
  disabled?: boolean
}

interface Props<T extends string> {
  options: SelectOption<T>[]
  value: T
  onChange: (value: T) => void
  placeholder?: string
  disabled?: boolean
  size?: 'sm' | 'md'
  className?: string
  'aria-label'?: string
  id?: string
}

/** 닫을 때 애니메이션이 끝날 때까지 남겨 둔다 — 한 프레임 늦게 켜야 들어오는 전환이 돈다 */
export function usePresence(open: boolean, ms: number) {
  const [mounted, setMounted] = useState(open)
  const [shown, setShown] = useState(false)
  // 열리는 순간은 그리는 중에 바로 붙인다 (효과 안에서 setState 하지 않게)
  if (open && !mounted) setMounted(true)
  if (!open && shown) setShown(false)
  useEffect(() => {
    if (open) {
      const raf = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)))
      return () => cancelAnimationFrame(raf)
    }
    const t = setTimeout(() => setMounted(false), ms)
    return () => clearTimeout(t)
  }, [open, ms])
  return { mounted, shown }
}

/** 기준 요소 바로 아래(모자라면 위)에 붙는 떠 있는 면의 위치 */
export function useAnchored(open: boolean, anchor: RefObject<HTMLElement | null>) {
  const [pos, setPos] = useState<{ style: CSSProperties; side: 'top' | 'bottom' }>({ style: {}, side: 'bottom' })
  useLayoutEffect(() => {
    if (!open) return
    const place = () => {
      const r = anchor.current?.getBoundingClientRect()
      if (!r) return
      const below = window.innerHeight - r.bottom
      const side = below < 240 && r.top > below ? 'top' : 'bottom'
      const style: CSSProperties = {
        position: 'fixed',
        zIndex: 40,
        left: Math.max(8, r.left),
        minWidth: r.width,
        maxHeight: Math.max(160, Math.min(340, (side === 'bottom' ? below : r.top) - 16)),
        transformOrigin: side === 'bottom' ? 'top left' : 'bottom left',
      }
      if (side === 'bottom') style.top = r.bottom + 6
      else style.bottom = window.innerHeight - r.top + 6
      setPos({ style, side })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open, anchor])
  return pos
}

const Chevron = () => (
  <svg className="sel-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="m6 9 6 6 6-6" />
  </svg>
)
const Check = () => (
  <svg className="sel-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M20 6 9 17l-5-5" />
  </svg>
)

export function Select<T extends string>({ options, value, onChange, placeholder = '선택', disabled, size = 'md', className = '', id: triggerId, 'aria-label': ariaLabel }: Props<T>) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const trigger = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const typed = useRef({ text: '', at: 0 })
  const drawn = useRef(false)
  useEffect(() => {
    drawn.current = true
  }, [])
  const id = useId()
  const { mounted, shown } = usePresence(open, 440)
  const { style, side } = useAnchored(open, trigger)

  const selectedIndex = options.findIndex((o) => o.value === value)
  const selected = options[selectedIndex]

  const close = useCallback(() => setOpen(false), [])
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (trigger.current?.contains(t) || list.current?.contains(t)) return
      close()
    }
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  }, [open, close])

  const show = (index: number) => {
    setActive(index)
    setOpen(true)
    requestAnimationFrame(() => list.current?.querySelector(`[data-index="${index}"]`)?.scrollIntoView({ block: 'nearest' }))
  }

  const move = (from: number, step: 1 | -1) => {
    for (let i = 1; i <= options.length; i++) {
      const next = (from + step * i + options.length * 2) % options.length
      if (!options[next].disabled) return next
    }
    return from
  }

  const pick = (index: number) => {
    const o = options[index]
    if (!o || o.disabled) return
    onChange(o.value)
    setOpen(false)
    trigger.current?.focus()
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return
    const start = active >= 0 ? active : selectedIndex
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault()
        show(selectedIndex >= 0 ? selectedIndex : move(-1, 1))
      }
      return
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      show(move(start, e.key === 'ArrowDown' ? 1 : -1))
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      show(e.key === 'Home' ? move(-1, 1) : move(options.length, -1))
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      pick(start)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setOpen(false)
    } else if (e.key === 'Tab') {
      setOpen(false)
    } else if (e.key.length === 1) {
      const now = Date.now()
      typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : '') + e.key.toLowerCase(), at: now }
      const hit = options.findIndex((o) => !o.disabled && o.label.toLowerCase().includes(typed.current.text))
      if (hit >= 0) show(hit)
    }
  }

  return (
    <>
      <button
        ref={trigger}
        id={triggerId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        data-open={open || undefined}
        data-size={size}
        className={`sel ${className}`}
        onClick={() => (open ? setOpen(false) : show(selectedIndex >= 0 ? selectedIndex : move(-1, 1)))}
        onKeyDown={onKeyDown}
      >
        {/* 값이 바뀌면 새 글자가 살짝 떠오르며 바뀐다(처음 그릴 때는 그대로) */}
        <span key={value} className={`sel-value${selected ? '' : ' sel-placeholder'}${drawn.current ? ' sel-swap' : ''}`}>{selected ? selected.label : placeholder}</span>
        <Chevron />
      </button>
      {mounted &&
        createPortal(
          <div ref={list} style={style} data-shown={shown || undefined} data-side={side} className={`sel-float${size === 'sm' ? ' sm' : ''}`}>
            <ul id={id} role="listbox" aria-label={ariaLabel} className="sel-list">
              {options.map((o, i) => (
                <li key={o.value} role="presentation">
                  {o.group && o.group !== options[i - 1]?.group && <div className="sel-group">{o.group}</div>}
                  <div
                    id={`${id}-${i}`}
                    role="option"
                    aria-selected={o.value === value}
                    aria-disabled={o.disabled || undefined}
                    data-index={i}
                    data-active={i === active || undefined}
                    className="sel-option"
                    onPointerMove={() => !o.disabled && setActive(i)}
                    onClick={() => pick(i)}
                  >
                    <span className="sel-text">
                      <span>{o.label}</span>
                      {o.description && <span className="sel-desc">{o.description}</span>}
                    </span>
                    <Check />
                  </div>
                </li>
              ))}
            </ul>
          </div>,
          document.body,
        )}
    </>
  )
}
