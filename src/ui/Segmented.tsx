// 세그먼트 메뉴 — 테두리 하나 안에 버튼을 나란히 두고, 고른 칸 표시가 옆 칸으로 미끄러져 옮겨 간다.
// 키보드: 좌우 화살표로 옮기며 바로 고르고, Home·End 로 처음·끝. 탭 키로는 고른 칸 하나에만 들어온다.
import { useLayoutEffect, useRef, useState } from 'react'

interface Props<T extends string> {
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (v: T) => void
  'aria-label': string
  size?: 'sm'
  className?: string
}

export function Segmented<T extends string>({ value, options, onChange, size, className = '', ...rest }: Props<T>) {
  const box = useRef<HTMLDivElement>(null)
  const [bar, setBar] = useState<{ x: number; w: number } | null>(null)
  // 처음 자리를 잡을 때는 미끄러지지 않고 바로 놓는다
  const [ready, setReady] = useState(false)

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const place = () => {
      const on = el.querySelector<HTMLElement>('[aria-checked="true"]')
      if (!on) return
      const next = { x: on.offsetLeft, w: on.offsetWidth }
      setBar((b) => (b && b.x === next.x && b.w === next.w ? b : next))
    }
    place()
    // 글꼴이 바뀌거나 폭이 달라지면 다시 잰다
    const ro = new ResizeObserver(place)
    ro.observe(el)
    return () => ro.disconnect()
  }, [value, options.length])

  useLayoutEffect(() => {
    if (!bar || ready) return
    const t = requestAnimationFrame(() => setReady(true))
    return () => cancelAnimationFrame(t)
  }, [bar, ready])

  const move = (i: number) => {
    const next = options[(i + options.length) % options.length]
    onChange(next.value)
    requestAnimationFrame(() => box.current?.querySelector<HTMLElement>(`[data-value="${next.value}"]`)?.focus())
  }

  return (
    <div ref={box} className={`segm${size ? ` segm-${size}` : ''} ${className}`} role="radiogroup" aria-label={rest['aria-label']}>
      {bar && <span className={`segm-bar${ready ? ' ready' : ''}`} style={{ transform: `translateX(${bar.x}px)`, width: bar.w }} aria-hidden />}
      {options.map((o, i) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            data-value={o.value}
            tabIndex={on ? 0 : -1}
            className={`segm-btn${on ? ' on' : ''}`}
            onClick={() => !on && onChange(o.value)}
            onKeyDown={(e) => {
              const k = e.key
              if (k === 'ArrowRight' || k === 'ArrowDown') move(i + 1)
              else if (k === 'ArrowLeft' || k === 'ArrowUp') move(i - 1)
              else if (k === 'Home') move(0)
              else if (k === 'End') move(options.length - 1)
              else return
              e.preventDefault()
            }}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
