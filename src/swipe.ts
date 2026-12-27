// 기간 전환 — 스와이프 백(아틀라스 125)을 눈에 덜 피로하게 줄인 것. 주차·기간에 따라 바뀌는 내용 칸(결과 카드) 안에서만 움직인다.
// 바뀌기 직전 칸을 떠서 그 자리에 덮어 두고(칸 밖은 잘림), 옛 내용은 나타나는 쪽의 거울처럼 넘기는 방향으로 몇 px 밀리며
// 약한 흐림이 걸리고 빠진다(가속). 옛 내용이 다 사라진 뒤에야 새 내용이 같은 거리·흐림으로 들어온다(감속) — 두 겹이 겹쳐 보이는 순간이 없다.
// 머리·메뉴·필터·칸 테두리는 그대로 서 있다. 지난 기간이면(prev) 오른쪽으로, 다음 기간이면(next) 왼쪽으로 움직인다.
// 연달아 넘기면 지금 보이는 투명도·흐림·자리에서 이어서 빠진다. 움직임 줄이기 설정이면 밀림·흐림 없이 투명도만 바뀐다

const OUT_MS = 200 // 옛 내용 — 나타나는 쪽보다 조금 짧게
const IN_MS = 250 // 새 내용
export const IN_DELAY = OUT_MS // 옛 내용이 다 사라진 뒤 시작(순차 등장이 맞춰 기다리는 시간)
const SHIFT = 7 // px — 들어오고 나가는 거리
const BLUR = 2 // px — 초점을 잃지 않을 만큼만
const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)' // 들어올 때 감속
const EASE_IN = 'cubic-bezier(0.64, 0, 0.78, 0)' // 나갈 때 가속 — 들어오는 곡선의 거울

let live: HTMLElement[] = []

/** 칸이 놓인 바탕색 — 칸 자신부터 위로 올라가며 처음 만나는 불투명한 바탕 */
function backdrop(el: HTMLElement): string {
  for (let n: HTMLElement | null = el; n; n = n.parentElement) {
    const bg = getComputedStyle(n).backgroundColor
    if (bg && bg !== 'transparent' && !/rgba\([^)]*,\s*0\)$/.test(bg)) return bg
  }
  return getComputedStyle(document.body).backgroundColor
}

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
  const sign = dir === 'prev' ? 1 : -1
  // 앞 전환의 옛 사본이 아직 빠지는 중이면 그대로 끝까지 빠지게 둔다(그동안 새 내용은 아직 안 보인다)
  const frames = regions.map((region) => {
    const r = region.getBoundingClientRect()
    // 틀은 칸 가운데 지금 보이는 부분만 — 칸이 스크롤 영역보다 길어도 영역 밖(머리·저장 줄·화면 아래)으로 나가지 않게 자른다
    const view = scrollArea(region).getBoundingClientRect()
    const c = { left: Math.max(r.left, view.left), top: Math.max(r.top, view.top), right: Math.min(r.right, view.right), bottom: Math.min(r.bottom, view.bottom) }
    // 들어오는 중에 또 넘기면 지금 보이는 모습(투명도·흐림·자리)에서 이어서 빠지도록 잰다
    const now = [...region.children].map((ch) => {
      const cs = getComputedStyle(ch)
      return { opacity: cs.opacity, filter: cs.filter === 'none' ? 'blur(0px)' : cs.filter, transform: cs.transform }
    })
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
    // 사본 뒤로 새 내용이 비치지 않게, 칸이 놓인 바탕색을 사본 바탕에 깐다
    copy.style.backgroundColor = backdrop(region)
    frame.appendChild(copy)
    document.body.appendChild(frame)
    copy.scrollTop = region.scrollTop
    return { frame, copy, now }
  })
  live.push(...frames.map((f) => f.frame))

  // 새 내용은 멈춘 채(투명·흐림·밀린 자리) 숨어 있다가, 옛 사본이 다 빠진 순간에 출발한다 — 렌더가 늦어도 두 겹이 겹치지 않는다
  const waiting: Animation[] = []
  const started = new WeakSet<Element>()
  let out = frames.length
  const hold = () =>
    document.querySelectorAll<HTMLElement>(selector).forEach((region) =>
      [...region.children].forEach((child) => {
        if (started.has(child)) return
        started.add(child)
        const a = child.animate(
          [
            { opacity: 0, filter: `blur(${blur}px)`, transform: `translateX(${-sign * shift}px)` },
            { opacity: 1, filter: 'blur(0)', transform: 'none' },
          ],
          { duration: IN_MS, easing: EASE_OUT, fill: 'backwards' },
        )
        // 앞 전환의 들어오기 움직임은 지우지 않는다 — 지우면 그 사이 한 프레임 새 내용이 비친다. 나중에 건 이 움직임이 위에서 이긴다
        a.id = 'swipe-in'
        if (out > 0) {
          a.pause()
          a.currentTime = 0
          waiting.push(a)
        }
      }),
    )
  const release = () => waiting.splice(0).forEach((a) => a.play())

  // 옛 사본 — 나타나는 쪽의 거울: 넘기는 방향으로 같은 거리만큼 밀리며 같은 세기로 흐려지고 빠진다(가속)
  frames.forEach(({ frame, copy, now }) => {
    const kids = [...copy.children] as HTMLElement[]
    let left = kids.length
    const done = () => {
      if (--left > 0) return
      frame.remove()
      live = live.filter((f) => f !== frame)
      if (--out === 0) release()
    }
    if (!kids.length) return done()
    kids.forEach((kid, i) => {
      const s = now[i] ?? { opacity: '1', filter: 'blur(0px)', transform: 'none' }
      kid.animate(
        [
          { opacity: s.opacity, filter: s.filter, transform: s.transform },
          { opacity: 0, filter: `blur(${blur}px)`, transform: `translateX(${sign * shift}px)` },
        ],
        { duration: OUT_MS, easing: EASE_IN, fill: 'forwards' },
      ).onfinish = done
    })
  })
  // 지금 칸에 있는 내용은 바로, 새로 그려지는 요소는 옛 사본이 빠지는 동안 매 프레임(화면에 그리기 전) 붙잡아 둔다
  hold()
  const watch = () => {
    hold()
    if (out > 0) requestAnimationFrame(watch)
  }
  requestAnimationFrame(watch)
}
