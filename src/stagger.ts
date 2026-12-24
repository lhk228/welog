// 순차 등장(아틀라스 120) — 목록 요소가 한꺼번에가 아니라 조금씩 시간 차를 두고 차례로 나타난다.
// 화면에 보이는 요소만 순서대로 움직이고(아래쪽은 그냥 놓는다), 전체 시차는 0.4초 안에 끝낸다.
// 투명도·짧은 이동·약한 흐림만 쓰고, 움직임 줄이기 설정이면 투명도만.

const MS = 300
const STEP = 50 // 요소 사이 시차
const SPREAD = 400 // 시차 전체 상한
const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)'

export function staggerIn(els: Iterable<Element>, delay = 0) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const vh = window.innerHeight
  const shown = [...els].filter((el): el is HTMLElement => {
    if (!(el instanceof HTMLElement)) return false
    const r = el.getBoundingClientRect()
    return r.height > 0 && r.bottom > 0 && r.top < vh
  })
  if (!shown.length) return
  const step = shown.length > 1 ? Math.min(STEP, SPREAD / (shown.length - 1)) : 0
  const from = reduced ? { opacity: 0 } : { opacity: 0, transform: 'translateY(8px)', filter: 'blur(2px)' }
  const to = reduced ? { opacity: 1 } : { opacity: 1, transform: 'none', filter: 'blur(0)' }
  shown.forEach((el, i) => {
    el.animate([from, to], { duration: MS, delay: delay + i * step, easing: EASE, fill: 'backwards' })
  })
}
