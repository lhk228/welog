// 작은 아이콘 — 글자 기호(›·‹·✕) 대신 그림으로 그려 글꼴이 바뀌어도 크기가 그대로다. 크기는 글자 크기(em)를 따른다.
const base = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }

export const ChevronRight = ({ className = 'ic' }: { className?: string }) => (
  <svg className={className} {...base}>
    <path d="m9 6 6 6-6 6" />
  </svg>
)

export const ChevronLeft = ({ className = 'ic' }: { className?: string }) => (
  <svg className={className} {...base}>
    <path d="m15 6-6 6 6 6" />
  </svg>
)

export const Check = ({ className = 'ic' }: { className?: string }) => (
  <svg className={className} {...base}>
    <path d="M5 12.5 10 17.5 19 7" />
  </svg>
)

/** 모두 접기 — 위아래 화살표가 가운데로 모인다 */
export const CollapseAll = ({ className = 'ic' }: { className?: string }) => (
  <svg className={className} {...base}>
    <path d="m7 4 5 5 5-5M7 20l5-5 5 5" />
  </svg>
)

/** 모두 펼치기 — 위아래 화살표가 바깥으로 벌어진다 */
export const ExpandAll = ({ className = 'ic' }: { className?: string }) => (
  <svg className={className} {...base}>
    <path d="m7 9 5-5 5 5M7 15l5 5 5-5" />
  </svg>
)

export const Close = ({ className = 'ic' }: { className?: string }) => (
  <svg className={className} {...base}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
)

/** 복사 — 겹친 두 장 */
export const Copy = ({ className = 'ic' }: { className?: string }) => (
  <svg className={className} {...base} strokeWidth={2}>
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15V6a2 2 0 0 1 2-2h8" />
  </svg>
)
