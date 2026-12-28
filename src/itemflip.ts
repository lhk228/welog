// 거르기(칩·파트·종료 포함) 바뀜 — 틀(띠·면·테두리)은 투명도를 건드리지 않고 늘 서 있고, 안의 글자층만 바뀐다.
// 1) 누르면 글자층을 0.35 까지 짧게(0.1초) 내리고 2) 그 바닥에서 내용을 바꾼 뒤 3) 다시 1 로(0.2초) 올린다 — 한 번에 한 겹만 보인다.
// 칸은 자리 순서로 알아본다(data-k) — 같은 자리 칸은 새로 그리지 않고 글자만 바뀐다.
// 새로 생기는 칸은 높이가 0 에서 펼쳐지고, 없어지는 칸은 그 자리에 남긴 사본이 높이를 접으며 빠진다(틀째 한 덩어리, 투명도는 그대로).
// 남는 칸도 내용 길이가 바뀌면 높이가 부드럽게 따라간다. 연달아 눌러도 지금 투명도·높이에서 이어 간다. 움직임 줄이기면 바로 바뀐다

const DIM_MS = 100
const RISE_MS = 200
const SIZE_MS = 240
const FLOOR = 0.35
const EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)'
const EASE_IN = 'cubic-bezier(0.4, 0, 1, 1)'

/** 글자층 — 배경·띠·딱지·단추가 없는 글자 덩어리만 */
const TEXT = '.fold-title > :not(.chip), .fold > .collapse > .collapse-inner, .missing-names, .timeline p.faint, .rtable tbody td'

export const SWITCH_DIM_MS = DIM_MS
export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

type Snap = Map<string, { el: HTMLElement; h: number; parent: HTMLElement | null; nextKey: string | null }>

/** 1) 글자층을 지금 투명도에서 바닥까지 내린다 */
export function dimText(root: Element | null) {
  if (!root) return
  root.querySelectorAll<HTMLElement>(TEXT).forEach((el) => {
    const from = +getComputedStyle(el).opacity
    el.getAnimations().forEach((a) => (a.id === 'text-dim' || a.id === 'text-rise') && a.cancel())
    const a = el.animate([{ opacity: from }, { opacity: FLOOR }], { duration: DIM_MS * Math.max(0.2, (from - FLOOR) / (1 - FLOOR)), easing: EASE_IN, fill: 'forwards' })
    a.id = 'text-dim'
  })
}

/** 2) 바꾸기 직전 칸 높이와 자리(어느 부모의 누구 앞)를 잰다 */
export function captureItems(root: Element | null): Snap | null {
  if (!root || reducedMotion()) return null
  const snap: Snap = new Map()
  root.querySelectorAll<HTMLElement>('[data-k]').forEach((el) => {
    const next = el.nextElementSibling as HTMLElement | null
    snap.set(el.dataset.k!, { el, h: el.getBoundingClientRect().height, parent: el.parentElement, nextKey: next?.dataset.k ?? null })
  })
  return snap
}

/** 3) 새 내용이 그려진 직후(화면에 그리기 전) — 높이를 잇고 글자층을 올린다 */
export function playItems(root: Element | null, before: Snap | null) {
  if (!root) return
  const host = root as HTMLElement
  const now = new Map<string, HTMLElement>()
  host.querySelectorAll<HTMLElement>('[data-k]').forEach((el) => now.set(el.dataset.k!, el))
  const leaf = (el: HTMLElement) => !el.querySelector('[data-k]')

  if (before) {
    // 없어진 칸 — 옛 자리(같은 부모 안 같은 순서)에 사본을 두고 높이를 접는다. 틀 모양이 그대로라 배경만 먼저 빠지는 일이 없다
    before.forEach(({ el, h, parent, nextKey }, k) => {
      if (now.has(k) || !leaf(el) || !parent || !parent.isConnected || h < 1) return
      const ghost = el.cloneNode(true) as HTMLElement
      ghost.removeAttribute('data-k')
      ghost.querySelectorAll('[data-k],[id]').forEach((n) => (n.removeAttribute('data-k'), n.removeAttribute('id')))
      ghost.classList.add('item-ghost')
      ghost.setAttribute('aria-hidden', 'true')
      ghost.inert = true
      const anchor = nextKey ? now.get(nextKey) : null
      parent.insertBefore(ghost, anchor && anchor.parentElement === parent ? anchor : null)
      const mb = getComputedStyle(ghost).marginBottom
      ghost.animate([{ height: `${h}px`, marginBottom: mb }, { height: '0px', marginBottom: '0px' }], { duration: SIZE_MS, easing: EASE_OUT, fill: 'forwards' }).onfinish = () => ghost.remove()
    })
    // 남는 칸·새 칸 — 높이를 옛 높이(새 칸은 0)에서 새 높이로
    now.forEach((el, k) => {
      if (!leaf(el)) return
      el.getAnimations().forEach((a) => a.id === 'item-size' && a.cancel())
      const to = el.getBoundingClientRect().height
      const b = before.get(k)
      const from = b ? b.h : 0
      if (Math.abs(to - from) < 1) return
      const a = el.animate([{ height: `${from}px`, overflow: 'hidden' }, { height: `${to}px`, overflow: 'hidden' }], { duration: SIZE_MS, easing: EASE_OUT })
      a.id = 'item-size'
    })
  }

  // 글자층 — 남는 칸은 바닥에서, 새 칸도 같은 바닥에서 1 로 올린다
  host.querySelectorAll<HTMLElement>(TEXT).forEach((el) => {
    const dim = el.getAnimations().find((a) => a.id === 'text-dim')
    const from = dim ? +getComputedStyle(el).opacity : FLOOR
    dim?.cancel()
    if (from >= 0.999) return
    const a = el.animate([{ opacity: from }, { opacity: 1 }], { duration: RISE_MS, easing: EASE_OUT })
    a.id = 'text-rise'
  })
}
