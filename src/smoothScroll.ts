// 관성 스크롤 — 마우스 휠의 '한 칸씩 툭툭 끊기는' 스크롤만 부드럽게 미끄러지다 멈추게 한다.
// 트랙패드(맥은 운영체제가 이미 관성을 준다)·키보드·스크롤바 끌기·카드 끌기·확대(⌘/Ctrl+휠)는 건드리지 않고 브라우저에 맡긴다.
// 그래서 관성이 두 번 겹쳐 둔해지지 않는다. 움직임 줄이기 설정이면 아무것도 하지 않는다.

const FOLLOW = 0.16 // 한 프레임(60fps)에 남은 거리의 16%씩 다가간다 → 약 0.4초 동안 미끄러지다 멈춘다
const TRACKPAD_HOLD = 400 // 트랙패드 움직임이 보인 뒤 이 시간 동안은 손대지 않는다

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')

let el: HTMLElement | null = null
let target = 0
let pos = 0
let raf = 0
let lastT = 0
let trackpadUntil = 0

/** 위아래로 스크롤되는 가장 가까운 조상. 그쪽으로 더 갈 수 없으면 그 위로 넘긴다 */
export function scrollParent(from: Element | null, dir = 0): HTMLElement | null {
  for (let n = from instanceof HTMLElement ? from : from?.parentElement; n && n !== document.body; n = n.parentElement) {
    const oy = getComputedStyle(n).overflowY
    if ((oy !== 'auto' && oy !== 'scroll') || n.scrollHeight <= n.clientHeight + 1) continue
    if (dir < 0 && n.scrollTop <= 0) continue
    if (dir > 0 && n.scrollTop + n.clientHeight >= n.scrollHeight - 1) continue
    return n
  }
  const doc = document.scrollingElement as HTMLElement | null
  return doc && doc.scrollHeight > doc.clientHeight + 1 ? doc : null
}

/** 마우스 휠 한 칸인지 — 휠은 한 칸이 120(배수)로 오고, 트랙패드는 잘게 쪼개진 값이 이어서 온다 */
function isNotchedWheel(e: WheelEvent) {
  if (e.deltaMode === WheelEvent.DOM_DELTA_LINE || e.deltaMode === WheelEvent.DOM_DELTA_PAGE) return true
  const wd = (e as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY
  if (!wd) return false
  // 크롬 트랙패드는 wheelDeltaY 가 deltaY 의 3배로 온다 — 120 배수여도 트랙패드로 본다
  return Math.abs(wd) % 120 === 0 && Math.abs(wd) !== Math.round(Math.abs(e.deltaY) * 3)
}

function stop() {
  cancelAnimationFrame(raf)
  raf = 0
  el = null
}

function tick(t: number) {
  if (!el) return
  // 다른 길(키보드·스크롤바·끌기·scrollIntoView)로 움직였으면 그쪽을 따르고 멈춘다
  if (Math.abs(el.scrollTop - Math.round(pos)) > 2) return stop()
  const dt = lastT ? Math.min(64, t - lastT) : 16.7
  lastT = t
  pos += (target - pos) * (1 - Math.pow(1 - FOLLOW, dt / 16.7))
  if (Math.abs(target - pos) < 0.5) pos = target
  el.scrollTop = pos
  if (pos === target) return stop()
  raf = requestAnimationFrame(tick)
}

function onWheel(e: WheelEvent) {
  if (reduced.matches || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey) return
  if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.deltaY === 0) return
  // 카드를 끄는 중이거나 버튼을 누른 채면 브라우저에 맡긴다
  if (e.buttons || document.querySelector('.sort-item.lifted')) return stop()
  if (!isNotchedWheel(e)) {
    trackpadUntil = performance.now() + TRACKPAD_HOLD
    return stop()
  }
  if (performance.now() < trackpadUntil) return
  const box = scrollParent(e.target as Element, Math.sign(e.deltaY))
  if (!box) return
  e.preventDefault()
  const step = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? e.deltaY * 40 : e.deltaMode === WheelEvent.DOM_DELTA_PAGE ? e.deltaY * box.clientHeight : e.deltaY
  if (box !== el) {
    stop()
    el = box
    pos = target = box.scrollTop
  }
  target = Math.max(0, Math.min(box.scrollHeight - box.clientHeight, target + step))
  if (!raf) {
    lastT = 0
    raf = requestAnimationFrame(tick)
  }
}

export function installSmoothScroll() {
  window.addEventListener('wheel', onWheel, { passive: false })
  // 누르거나 키를 치면 미끄러지던 것을 바로 멈춘다
  window.addEventListener('pointerdown', stop, true)
  window.addEventListener('keydown', stop, true)
}
