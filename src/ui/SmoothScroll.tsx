// 부드러운 스크롤 (Lenis) — 마에스트로의 SmoothScroll 을 그대로 옮겼다. 설정값도 같다.
// - 페이지(window)에 하나 건다.
// - 안쪽 스크롤 상자(작성·조회 본문, 취합 두 칸, 프로젝트 표, 창 본문, 선택 목록 등)는 그 위에서 휠을 처음 굴릴 때 하나씩 붙인다.
// - 안에서 스크롤되는 입력칸(textarea)과 data-lenis-prevent 가 붙은 곳은 기본 스크롤 그대로. '동작 줄이기' 설정이면 아무것도 걸지 않는다.
// 키보드·스크롤바 끌기·카드 끌기 중 자동 스크롤은 브라우저 기본으로 움직이고, Lenis 는 그 위치를 따라간다.
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import { useEffect, useRef } from 'react'
import { useRoute } from '../route'

// 휠 한 칸이 툭 끊기지 않고 미끄러지듯 따라오게 — 값이 작을수록 더 부드럽고 느리다
const OPTS = { lerp: 0.12, stopInertiaOnNavigate: true } as const

export function SmoothScroll() {
  const { path } = useRoute()
  const sweepRef = useRef<() => void>(() => {})

  // 화면을 옮기면 떨어져 나간 상자의 Lenis 인스턴스가 다음 휠까지 남지 않게 바로 정리 (새 화면이 붙은 뒤 두 프레임 기다린다)
  useEffect(() => {
    let b = 0
    const a = requestAnimationFrame(() => {
      b = requestAnimationFrame(() => sweepRef.current())
    })
    return () => {
      cancelAnimationFrame(a)
      cancelAnimationFrame(b)
    }
  }, [path])

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const root = new Lenis({ ...OPTS, allowNestedScroll: true, anchors: true })
    const inner = new Map<HTMLElement, Lenis>()
    const sweep = () => {
      for (const [el, l] of inner) {
        if (el.isConnected) continue
        l.destroy()
        inner.delete(el)
      }
    }
    sweepRef.current = sweep

    // 휠이 지나갈 길목에서 먼저(capture) 스크롤 상자를 찾아 붙인다 — 같은 휠 이벤트부터 바로 받는다
    const attach = (e: WheelEvent) => {
      sweep()
      for (let el = e.target instanceof HTMLElement ? e.target : null; el && el !== document.body; el = el.parentElement) {
        if (inner.has(el)) continue
        if (el.hasAttribute('data-lenis-prevent')) return
        // 입력칸은 그 안에서 스크롤될 때만 기본 스크롤로 둔다. 위로그의 입력칸은 글 길이만큼 늘어나 안쪽 스크롤이 없으니 바깥 상자로 넘긴다
        if (el.tagName === 'TEXTAREA') {
          if (el.scrollHeight > el.clientHeight + 1 && getComputedStyle(el).overflowY !== 'hidden') return
          continue
        }
        if (el.scrollHeight <= el.clientHeight) continue
        const oy = getComputedStyle(el).overflowY
        if (oy !== 'auto' && oy !== 'scroll') continue
        inner.set(el, new Lenis({ ...OPTS, wrapper: el, content: el, naiveDimensions: true }))
      }
    }
    window.addEventListener('wheel', attach, { capture: true, passive: true })

    // 인스턴스마다 따로 돌리지 않고 한 프레임 루프에서 같이 움직인다
    let raf = 0
    const frame = (t: number) => {
      root.raf(t)
      for (const l of inner.values()) l.raf(t)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)

    return () => {
      sweepRef.current = () => {}
      cancelAnimationFrame(raf)
      window.removeEventListener('wheel', attach, { capture: true })
      for (const l of inner.values()) l.destroy()
      root.destroy()
    }
  }, [])

  return null
}
