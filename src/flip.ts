// 화면을 새로 그릴 때 이어지는 움직임(FLIP) — 바뀌기 직전 자리·크기를 재 두었다가,
// 새로 그려진 같은 이름(data-flip)의 요소를 그 자리에서 새 자리로 미끄러지게 옮긴다.
// data-flip-size 가 붙은 요소는 자리 대신 높이를 이전 값에서 새 값으로 늘이거나 줄인다.
// 이전에 없던 요소는 살짝 커지며 나타난다. 움직임 줄이기 설정이면 아무것도 하지 않는다.

const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)'
const MS = 360

let snap: Map<string, DOMRect> | null = null

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** 지금 자리를 재 둔다 — 화면을 바꾸기 바로 전에 부른다 */
export function snapshotFlip(root: ParentNode = document) {
  snap = new Map()
  root.querySelectorAll<HTMLElement>('[data-flip]').forEach((el) => snap!.set(el.dataset.flip!, el.getBoundingClientRect()))
}

/** 새로 그린 뒤 부른다 — 재 둔 자리에서 지금 자리로 옮긴다 */
export function playFlip(root: ParentNode = document) {
  const before = snap
  snap = null
  if (!before || reduced()) return
  root.querySelectorAll<HTMLElement>('[data-flip]').forEach((el) => {
    const a = before.get(el.dataset.flip!)
    const b = el.getBoundingClientRect()
    if (!a) {
      el.animate([{ opacity: 0, transform: 'scale(0.94)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: EASE })
      return
    }
    if ('flipSize' in el.dataset) {
      if (Math.abs(a.height - b.height) < 1) return
      el.animate([{ height: `${a.height}px`, overflow: 'clip' }, { height: `${b.height}px`, overflow: 'clip' }], { duration: MS, easing: EASE })
      return
    }
    const dx = a.left - b.left
    const dy = a.top - b.top
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return
    el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: MS, easing: EASE })
  })
}
