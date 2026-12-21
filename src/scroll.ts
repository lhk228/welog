/** 위아래로 스크롤되는 가장 가까운 조상 — 없으면 문서 전체(스크롤될 때만) */
export function scrollParent(from: Element | null): HTMLElement | null {
  for (let n = from instanceof HTMLElement ? from : from?.parentElement; n && n !== document.body; n = n.parentElement) {
    const oy = getComputedStyle(n).overflowY
    if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight + 1) return n
  }
  const doc = document.scrollingElement as HTMLElement | null
  return doc && doc.scrollHeight > doc.clientHeight + 1 ? doc : null
}
