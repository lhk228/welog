// 세그먼트 메뉴 — 테두리 하나 안에 버튼을 나란히 두고, 고른 칸 표시가 옆 칸으로 미끄러져 옮겨 간다.
// 키보드: 좌우 화살표로 옮기며 바로 고르고, Home·End 로 처음·끝. 탭 키로는 고른 칸 하나에만 들어온다.
// 옮겨 갈 때는 구이(아틀라스 14) — 표시가 가는 쪽으로 늘어나 끈적하게 끌려가고, 옛 자리에서 떨어진 방울이 뒤따라 붙은 뒤
// 도착하면 살짝 출렁이며 자리를 잡는다. 흐림·문턱 필터는 표시 층에만 걸고(글자 층은 따로라 흐려지지 않는다),
// 세기를 0에서 서서히 올렸다 도착할 때 0까지 서서히 내린다 — 필터가 붙고 떨어질 때 모서리가 둥글다 각지게 뚝 바뀌지 않도록.
// 움직임 줄이기 설정이면 효과 없이 바로 옮긴다.
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

const GOO_MS = 620
const DROP_MS = 560
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const GOO_PEAK = 3.5 // 흐림 세기 최대
const RISE_MS = 300 // 0 → 최대
const FALL_MS = 300 // 도착 전 최대 → 0

/** 구이 필터 — 세그먼트마다 하나(세기를 따로 움직인다). 흐림으로 가장자리를 녹인 뒤 투명도 문턱으로 다시 세우고, 안쪽은 원래 그림을 그대로 쓴다.
 *  흐림이 0이면 원래 그림과 같다 */
export function gooFilter(id: string) {
  let f: Element | null = document.getElementById(id)
  if (!f) {
    const ns = 'http://www.w3.org/2000/svg'
    let svg: Element | null = document.getElementById('segm-goo-defs')
    if (!svg) {
      svg = document.createElementNS(ns, 'svg')
      svg.id = 'segm-goo-defs'
      svg.setAttribute('aria-hidden', 'true')
      svg.setAttribute('width', '0')
      svg.setAttribute('height', '0')
      svg.setAttribute('style', 'position:absolute')
      document.body.appendChild(svg)
    }
    f = document.createElementNS(ns, 'filter')
    f.id = id
    f.setAttribute('x', '-20%')
    f.setAttribute('y', '-50%')
    f.setAttribute('width', '140%')
    f.setAttribute('height', '200%')
    f.innerHTML =
      '<feGaussianBlur in="SourceGraphic" stdDeviation="0" result="b"/>' +
      '<feColorMatrix in="b" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -8" result="g"/>' +
      '<feComposite in="SourceGraphic" in2="g" operator="atop"/>'
    svg.appendChild(f)
  }
  return f.querySelector('feGaussianBlur') as SVGFEGaussianBlurElement
}

interface Props<T extends string> {
  value: T
  options: readonly { value: T; label: string; icon?: ReactNode }[]
  onChange: (v: T) => void
  'aria-label': string
  size?: 'sm'
  className?: string
}

export function Segmented<T extends string>({ value, options, onChange, size, className = '', ...rest }: Props<T>) {
  const box = useRef<HTMLDivElement>(null)
  const goo = useRef<HTMLSpanElement>(null)
  const barEl = useRef<HTMLSpanElement>(null)
  const drop = useRef<HTMLSpanElement>(null)
  const from = useRef<{ x: number; w: number } | null>(null)
  const lastValue = useRef(value)
  const filterId = `segm-goo-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  // 필터 세기 — 지금 값과 이번 움직임이 끝나는 때. 연달아 눌러도 지금 값에서 이어 간다
  const goo2 = useRef({ level: 0, until: 0, raf: 0, last: 0 })
  useEffect(() => () => cancelAnimationFrame(goo2.current.raf), [])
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

  // 고른 칸이 바뀌면 옛 자리 → 새 자리로 끈적하게
  useLayoutEffect(() => {
    const a = from.current
    // 고른 값은 바뀌었는데 자리를 아직 다시 재지 않았으면 다음 그림을 기다린다
    if (a && bar && a.x === bar.x && a.w === bar.w) return
    from.current = bar
    // 글꼴·폭이 바뀌어 다시 잰 것은 끈적임 없이 바로 놓는다
    const moved = lastValue.current !== value
    lastValue.current = value
    const el = barEl.current
    const layer = goo.current
    const dot = drop.current
    if (!moved || !a || !bar || !ready || !el || !layer || !dot || reduced()) return
    // 아직 움직이는 중에 또 누르면 지금 보이는 자리·폭에서 이어 간다(옛 목적지로 순간이동하지 않게)
    const live = el.getAnimations()
    let start = a
    if (live.length) {
      const cs = getComputedStyle(el)
      start = { x: new DOMMatrixReadOnly(cs.transform).m41, w: parseFloat(cs.width) }
      live.forEach((x) => x.cancel())
    }
    dot.getAnimations().forEach((x) => x.cancel())
    const right = bar.x > start.x
    // 앞쪽 끝이 먼저 새 칸 끝까지 늘어나고(가늘어짐), 뒤쪽 끝이 끌려와 붙은 뒤 위아래로 살짝 출렁인다
    const span = right ? { x: start.x, w: bar.x + bar.w - start.x } : { x: bar.x, w: start.x + start.w - bar.x }
    const at = (p: { x: number; w: number }, sy = 1) => ({ transform: `translateX(${p.x}px) scaleY(${sy})`, width: `${p.w}px` })
    el.animate(
      [
        { ...at(start), offset: 0 },
        { ...at(span, 0.8), offset: 0.42, easing: 'cubic-bezier(0.5, 0, 0.2, 1)' },
        { ...at(bar, 1.1), offset: 0.7, easing: 'cubic-bezier(0.3, 0, 0.3, 1)' },
        { ...at(bar, 0.95), offset: 0.86 },
        { ...at(bar), offset: 1 },
      ],
      { duration: GOO_MS, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' },
    )
    // 옛 자리에 남은 방울이 늦게 떨어져 뒤따라와 표시에 녹아 붙는다
    const c0 = start.x + start.w / 2
    const c1 = bar.x + bar.w / 2
    dot.animate(
      [
        { transform: `translateX(${c0}px) scale(1)`, opacity: 1 },
        { transform: `translateX(${c0 + (c1 - c0) * 0.15}px) scale(0.9)`, opacity: 1, offset: 0.3 },
        { transform: `translateX(${c1}px) scale(0.5)`, opacity: 1, offset: 0.92 },
        { transform: `translateX(${c1}px) scale(0.4)`, opacity: 0 },
      ],
      { duration: DROP_MS, delay: 60, easing: 'cubic-bezier(0.55, 0, 0.25, 1)', fill: 'backwards' },
    )
    // 필터 세기는 매 프레임 지금 값에서 목표로 한정된 빠르기로만 다가간다 — 붙을 때·떨어질 때·연타 때 모두 이어진다
    const blur = gooFilter(filterId)
    const g = goo2.current
    g.until = performance.now() + GOO_MS
    if (g.raf) return
    layer.style.filter = `url(#${filterId})`
    g.last = performance.now()
    const tick = (now: number) => {
      const dt = now - g.last
      g.last = now
      const left = g.until - now
      // 끝나기 FALL_MS 전까지는 최대, 그 뒤로는 끝나는 때 0이 되게 줄인다
      const target = left > FALL_MS ? 1 : Math.max(0, left / FALL_MS)
      g.level = target > g.level ? Math.min(target, g.level + dt / RISE_MS) : Math.max(target, g.level - dt / FALL_MS)
      blur.setAttribute('stdDeviation', (g.level * GOO_PEAK).toFixed(3))
      layer.dataset.goo = g.level.toFixed(3)
      if (g.level <= 0 && left <= 0) {
        g.raf = 0
        layer.style.filter = ''
        delete layer.dataset.goo
        return
      }
      g.raf = requestAnimationFrame(tick)
    }
    g.raf = requestAnimationFrame(tick)
  }, [bar, ready, value, filterId])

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
      <span ref={goo} className="segm-goo" aria-hidden>
        {bar && <span ref={barEl} className="segm-bar" style={{ transform: `translateX(${bar.x}px)`, width: bar.w }} />}
        <span ref={drop} className="segm-drop" />
      </span>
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
            {o.icon}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
