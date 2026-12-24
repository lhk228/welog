// 리플(아틀라스 63) — 단추를 누른 자리에서 동그란 물결이 퍼지며 사라진다. 모든 .btn 에 한 곳에서 건다.
// 크기·투명도만 움직이고 끝나면 지운다. 움직임 줄이기 설정이면 하지 않는다
export function installRipple() {
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      const btn = (e.target as Element | null)?.closest?.<HTMLElement>('.btn')
      if (!btn || (btn as HTMLButtonElement).disabled) return
      const r = btn.getBoundingClientRect()
      const size = Math.hypot(r.width, r.height) * 2
      const dot = document.createElement('span')
      dot.className = 'ripple'
      Object.assign(dot.style, { width: `${size}px`, height: `${size}px`, left: `${e.clientX - r.left - size / 2}px`, top: `${e.clientY - r.top - size / 2}px` })
      btn.appendChild(dot)
      dot.addEventListener('animationend', () => dot.remove(), { once: true })
    },
    true,
  )
}
