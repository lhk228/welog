// 기간 전환 — 스와이프 백(아틀라스 125)을 눈에 덜 피로하게 줄인 것. 주차·기간에 따라 바뀌는 내용 칸(결과 카드) 안에서만 움직인다.
// 바뀌기 직전 칸을 떠서 그 자리에 덮어 두고(칸 밖은 잘림), 옛 사본은 움직이지 않고 투명도만 빠르게 빠진다.
// 옛 사본이 다 사라진 뒤에야 새 내용이 넘기는 방향으로 몇 px만 밀려 들어오며 약한 흐림이 걷힌다 — 두 겹이 겹쳐 보이는 순간이 없다(눈 피로 줄이기).
// 머리·메뉴·필터·칸 테두리는 그대로 서 있다. 지난 기간이면(prev) 오른쪽으로, 다음 기간이면(next) 왼쪽으로 들어온다.
// 움직임 줄이기 설정이면 밀림·흐림 없이 투명도만 바뀐다

const OUT_MS = 150 // 옛 사본 — 투명도만
const IN_MS = 250 // 새 내용
export const IN_DELAY = OUT_MS // 옛 사본이 다 사라진 뒤 시작
const SHIFT = 7 // px — 새 내용만 살짝 밀려 들어온다
const BLUR = 2 // px — 초점을 잃지 않을 만큼만

let live: HTMLElement[] = []

/** 칸을 감싼 스크롤 영역(본문 칸·칸 안 글 영역) — 없으면 창 */
function scrollArea(el: HTMLElement): HTMLElement {
  for (let n = el.parentElement; n; n = n.parentElement) {
    const oy = getComputedStyle(n).overflowY
    if (oy === 'auto' || oy === 'scroll' || oy === 'hidden') return n
  }
  return document.documentElement
}

export function swipeBack(selector: string, dir: 'prev' | 'next') {
  const regions = [...document.querySelectorAll<HTMLElement>(selector)]
  if (!regions.length) return
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const shift = reduced ? 0 : SHIFT
  const blur = reduced ? 0 : BLUR
  live.forEach((f) => f.remove())
  const sign = dir === 'prev' ? 1 : -1
  const frames = regions.map((region) => {
    const r = region.getBoundingClientRect()
    // 틀은 칸 가운데 지금 보이는 부분만 — 칸이 스크롤 영역보다 길어도 영역 밖(머리·저장 줄·화면 아래)으로 나가지 않게 자른다
    const view = scrollArea(region).getBoundingClientRect()
    const c = { left: Math.max(r.left, view.left), top: Math.max(r.top, view.top), right: Math.min(r.right, view.right), bottom: Math.min(r.bottom, view.bottom) }
    const frame = document.createElement('div')
    frame.className = 'swap-frame'
    frame.setAttribute('aria-hidden', 'true')
    frame.inert = true
    Object.assign(frame.style, { left: `${c.left}px`, top: `${c.top}px`, width: `${Math.max(0, c.right - c.left)}px`, height: `${Math.max(0, c.bottom - c.top)}px` })
    const copy = region.cloneNode(true) as HTMLElement
    copy.removeAttribute('id')
    copy.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'))
    copy.classList.add('swap-old')
    // 사본은 칸의 실제 자리·크기 그대로 두고, 틀이 보이는 부분만 남긴다
    Object.assign(copy.style, { left: `${r.left - c.left}px`, top: `${r.top - c.top}px`, width: `${r.width}px`, height: `${r.height}px` })
    frame.appendChild(copy)
    document.body.appendChild(frame)
    copy.scrollTop = region.scrollTop
    return { frame, copy }
  })
  live = frames.map((f) => f.frame)

  // 새 내용이 그려진 다음 프레임에 함께 움직인다
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      frames.forEach(({ frame, copy }) => {
        copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: OUT_MS, easing: 'linear', fill: 'forwards' },
        ).onfinish = () => {
          frame.remove()
          live = live.filter((f) => f !== frame)
        }
      })
      document.querySelectorAll<HTMLElement>(selector).forEach((region) =>
        [...region.children].forEach((child) =>
          child.animate(
            [
              { opacity: 0, filter: `blur(${blur}px)`, transform: `translateX(${-sign * shift}px)` },
              { opacity: 1, filter: 'blur(0)', transform: 'none' },
            ],
            { duration: IN_MS, delay: IN_DELAY, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' },
          ),
        ),
      )
    }),
  )
}
