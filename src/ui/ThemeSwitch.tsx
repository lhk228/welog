// 테마 스위치 — 해·달이 든 토글. 손잡이가 구이 효과로 끈적하게 늘어나 옮겨 가고(세그먼트 메뉴와 같은 방식),
// 안에서는 해가 돌며 켜지고 달이 흔들리며 자리를 잡고 별이 깜빡인다. 움직임 줄이기 설정이면 효과 없이 바로 옮긴다.
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { applyTheme, currentTheme } from '../theme'
import { Moon, Sun } from './Icons'
import { gooFilter } from './Segmented'

const THUMB = 24
const X = { light: 3, dark: 35 }
const GOO_MS = 600
const GOO_PEAK = 2.6
const RISE_MS = 300
const FALL_MS = 300
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function ThemeSwitch() {
  const [dark, setDark] = useState(() => currentTheme() === 'dark')
  const layer = useRef<HTMLSpanElement>(null)
  const thumb = useRef<HTMLSpanElement>(null)
  const drop = useRef<HTMLSpanElement>(null)
  const first = useRef(true)
  const filterId = `ts-goo-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const goo = useRef({ level: 0, until: 0, raf: 0, last: 0 })
  useEffect(() => () => cancelAnimationFrame(goo.current.raf), [])

  // 켜고 끌 때 손잡이가 옛 자리에서 새 자리로 끈적하게
  useLayoutEffect(() => {
    const el = thumb.current
    const lay = layer.current
    const dot = drop.current
    if (first.current) {
      first.current = false
      return
    }
    if (!el || !lay || !dot || reduced()) return
    const a = dark ? X.light : X.dark
    const b = dark ? X.dark : X.light
    el.getAnimations().forEach((x) => x.cancel())
    dot.getAnimations().forEach((x) => x.cancel())
    const left = Math.min(a, b)
    const spanW = Math.abs(b - a) + THUMB
    const at = (x: number, w: number, sy = 1) => ({ transform: `translateX(${x}px) scaleY(${sy})`, width: `${w}px` })
    el.animate(
      [
        { ...at(a, THUMB), offset: 0 },
        { ...at(left, spanW, 0.8), offset: 0.42, easing: 'cubic-bezier(0.5, 0, 0.2, 1)' },
        { ...at(b, THUMB, 1.1), offset: 0.7, easing: 'cubic-bezier(0.3, 0, 0.3, 1)' },
        { ...at(b, THUMB, 0.95), offset: 0.86 },
        { ...at(b, THUMB), offset: 1 },
      ],
      { duration: GOO_MS, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' },
    )
    dot.animate(
      [
        { transform: `translateX(${a + THUMB / 2}px) scale(1)`, opacity: 1 },
        { transform: `translateX(${a + (b - a) * 0.15 + THUMB / 2}px) scale(0.9)`, opacity: 1, offset: 0.3 },
        { transform: `translateX(${b + THUMB / 2}px) scale(0.5)`, opacity: 1, offset: 0.92 },
        { transform: `translateX(${b + THUMB / 2}px) scale(0.4)`, opacity: 0 },
      ],
      { duration: GOO_MS - 40, delay: 60, easing: 'cubic-bezier(0.55, 0, 0.25, 1)', fill: 'backwards' },
    )
    // 필터 세기는 0에서 올렸다가 도착할 때 0으로 내린다 — 붙고 떨어질 때 모서리가 뚝 바뀌지 않게
    const blur = gooFilter(filterId)
    const g = goo.current
    g.until = performance.now() + GOO_MS
    if (g.raf) return
    lay.style.filter = `url(#${filterId})`
    g.last = performance.now()
    const tick = (now: number) => {
      const dt = now - g.last
      g.last = now
      const leftMs = g.until - now
      const target = leftMs > FALL_MS ? 1 : Math.max(0, leftMs / FALL_MS)
      g.level = target > g.level ? Math.min(target, g.level + dt / RISE_MS) : Math.max(target, g.level - dt / FALL_MS)
      blur.setAttribute('stdDeviation', (g.level * GOO_PEAK).toFixed(3))
      if (g.level <= 0 && leftMs <= 0) {
        g.raf = 0
        lay.style.filter = ''
        return
      }
      g.raf = requestAnimationFrame(tick)
    }
    g.raf = requestAnimationFrame(tick)
  }, [dark, filterId])

  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="다크 모드"
      className="theme-switch"
      onClick={() => {
        applyTheme(dark ? 'light' : 'dark')
        setDark(!dark)
      }}
    >
      <span className="ts-stars" aria-hidden>
        <i /> <i /> <i />
      </span>
      <span ref={layer} className="ts-goo" aria-hidden>
        <span ref={thumb} className="ts-thumb" style={{ transform: `translateX(${dark ? X.dark : X.light}px)`, width: THUMB }} />
        <span ref={drop} className="ts-drop" />
      </span>
      <span className="ts-ic ts-sun" aria-hidden>
        <Sun className="ic" />
      </span>
      <span className="ts-ic ts-moon" aria-hidden>
        <Moon className="ic" />
      </span>
    </button>
  )
}
