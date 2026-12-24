// 필수 칸 비움 강조 — 빈 칸만 위험색 테두리·바깥 빛으로 감싸고 짧게 좌우로 흔든 뒤, 첫 빈 칸으로 스크롤하고 포커스를 옮긴다.
// 테두리 두께는 그대로(색·그림자만 바뀜)라 크기가 변하지 않고, 흔들림은 transform 이라 주변 요소가 밀리지 않는다.
// 움직임 줄이기 설정이면 흔들림 없이 색만.

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** 강조 클래스 — 켜져 있으면 is-invalid, 한 번이라도 켜졌던 칸은 was-invalid 로 빠질 때도 천천히 */
export const invalidCls = (on: boolean, was: boolean) => (on ? ' is-invalid was-invalid' : was ? ' was-invalid' : '')

/** 다음 그림에서 강조된 칸을 흔들고 첫 칸으로 이동한다 */
export function revealInvalid(root: ParentNode = document) {
  requestAnimationFrame(() => {
    const els = [...root.querySelectorAll<HTMLElement>('.is-invalid')]
    if (!els.length) return
    const still = reduced()
    if (!still)
      els.forEach((el) =>
        el.animate(
          [{ transform: 'none' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(2px)' }, { transform: 'none' }],
          { duration: 420, easing: 'ease-in-out' },
        ),
      )
    const first = els[0]
    first.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' })
    const target = first.matches('input, textarea, button') ? first : first.querySelector<HTMLElement>('input, textarea, button')
    target?.focus({ preventScroll: true })
  })
}
