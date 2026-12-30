// 리플(아틀라스 63) — 단추를 누른 자리에서 동그란 물결이 퍼지며 사라진다. 모든 .btn 과 칩 모양 버튼(.fchip·.segm-btn)에 한 곳에서 건다.
// 크기·투명도만 움직이고 끝나면 지운다. 움직임 줄이기 설정이면 하지 않는다
export function installRipple() {
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      const btn = (e.target as Element | null)?.closest?.<HTMLElement>('.btn, .fchip, .segm-btn, .clock-btn')
      if (!btn || (btn as HTMLButtonElement).disabled) return
      const r = btn.getBoundingClientRect()
      // 누른 자리에서 가장 먼 모서리까지만 퍼진다 — 작은 칩이 순식간에 꽉 차지 않게
      const px = e.clientX - r.left
      const py = e.clientY - r.top
      // 칩은 리플 조각 대신 칩 자체의 새 색 원(::before·::after)이 누른 자리에서 번진다 — 글자가 항상 읽히도록 CSS 가 같은 원으로 면과 글자를 함께 바꾼다
      if (btn.classList.contains('fchip') || btn.classList.contains('atg')) {
        btn.style.setProperty('--rx', `${e.clientX - r.left}px`)
        btn.style.setProperty('--ry', `${e.clientY - r.top}px`)
        return
      }
      const size = Math.hypot(Math.max(px, r.width - px), Math.max(py, r.height - py)) * 2
      const dot = document.createElement('span')
      // 색은 만들 때 정한다 — 이미 진한 면 위는 밝은 색, 세그먼트는 막대가 새 색을 맡으니 옅은 색(글자가 가려지지 않게), 그 밖에는 단추 종류대로
      dot.className = 'ripple'
      dot.dataset.kind = btn.matches('.btn-main, .btn-black, .segm-btn.on') ? 'on' : btn.matches('.btn-danger') ? 'danger' : btn.matches('.btn-mint') ? 'mint' : 'soft'
      Object.assign(dot.style, { width: `${size}px`, height: `${size}px`, left: `${px - size / 2}px`, top: `${py - size / 2}px` })
      btn.appendChild(dot)
      dot.addEventListener('animationend', () => dot.remove(), { once: true })
    },
    true,
  )
}
