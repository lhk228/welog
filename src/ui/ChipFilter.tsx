// 칩 필터 — 하나를 고르는 칩 묶음. 평소엔 한 줄 높이만 보이고, 넘친 칩 수는 마지막 칩 바로 옆 '+N' 단추로 알린다.
// 그 단추를 누르거나 마우스를 올리거나 키보드로 들어오면 패널이 아래로 넓어져 모든 칩이 보인다(칸 안 스크롤 없음).
// 좌우·위아래 화살표로 옮기며 바로 고른다.
import { useLayoutEffect, useRef, useState } from 'react'

interface Props {
  value: string
  options: { value: string; label: string; dim?: boolean }[]
  onChange: (v: string) => void
  'aria-label': string
}

export function ChipFilter({ value, options, onChange, ...rest }: Props) {
  const inner = useRef<HTMLDivElement>(null)
  const [hidden, setHidden] = useState(0)
  // '+N' 단추 자리 — 첫 줄 마지막 칩 바로 오른쪽
  const [moreAt, setMoreAt] = useState(0)
  const [open, setOpen] = useState(false)

  // 접힌 높이 밖으로 넘친 칩 수 — '+N' 으로 알려 준다
  useLayoutEffect(() => {
    const el = inner.current
    if (!el) return
    const count = () => {
      const chips = [...el.querySelectorAll<HTMLElement>('.fchip')]
      const first = chips[0]?.offsetTop ?? 0
      const row = chips.filter((c) => c.offsetTop <= first + 4)
      const last = row[row.length - 1]
      setHidden(chips.length - row.length)
      setMoreAt(last ? last.offsetLeft + last.offsetWidth + 6 : 0)
    }
    count()
    const ro = new ResizeObserver(count)
    ro.observe(el)
    return () => ro.disconnect()
  }, [options.length])

  const move = (i: number) => {
    const next = options[(i + options.length) % options.length]
    onChange(next.value)
    requestAnimationFrame(() => inner.current?.querySelector<HTMLElement>(`[data-value="${CSS.escape(next.value)}"]`)?.focus())
  }

  return (
    <div className={`chipf${hidden ? ' has-more' : ''}${open && hidden ? ' open' : ''}`} onMouseLeave={() => setOpen(false)}>
      <div ref={inner} className="chipf-panel" role="radiogroup" aria-label={rest['aria-label']}>
        {options.map((o, i) => {
          const on = o.value === value
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={on}
              data-value={o.value}
              data-label={o.label}
              tabIndex={on ? 0 : -1}
              className={`fchip${on ? ' on' : ''}${o.dim ? ' dim' : ''}`}
              onClick={() => !on && onChange(o.value)}
              onKeyDown={(e) => {
                const k = e.key
                if (k === 'ArrowRight' || k === 'ArrowDown') move(i + 1)
                else if (k === 'ArrowLeft' || k === 'ArrowUp') move(i - 1)
                else return
                e.preventDefault()
              }}
            >
              {o.label}
            </button>
          )
        })}
      </div>
      {hidden > 0 && (
        <button type="button" className="chipf-more" style={{ left: moreAt - 8 }} aria-expanded={open} aria-label={`${rest['aria-label']} ${hidden}개 더 보기`} onClick={() => setOpen((o) => !o)}>
          +{hidden}
        </button>
      )}
    </div>
  )
}
