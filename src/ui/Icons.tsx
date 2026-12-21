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

export const Close = ({ className = 'ic' }: { className?: string }) => (
  <svg className={className} {...base}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
)
