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

/** 목록 보기 — 줄 세 개 */
export const ListIcon = ({ className = 'ic' }: { className?: string }) => (
  <svg className={className} {...base} strokeWidth={2}>
    <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />
  </svg>
)

/** 표 보기 — 칸 나뉜 판 */
export const TableIcon = ({ className = 'ic' }: { className?: string }) => (
  <svg className={className} {...base} strokeWidth={2}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="1.5" />
    <path d="M3.5 9.5h17M9.5 9.5v10" />
  </svg>
)

/** 사람 묶음 — 두 사람 */
export const PeopleIcon = ({ className = 'ic' }: { className?: string }) => (
  <svg className={className} {...base} strokeWidth={2}>
    <circle cx="9" cy="8" r="3.2" />
    <path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" />
    <path d="M15.5 5.2a3 3 0 0 1 0 5.6M17.5 14.3c1.6.7 2.6 2.4 3 4.7" />
  </svg>
)

/** 프로젝트 묶음 — 서류철 */
export const FolderIcon = ({ className = 'ic' }: { className?: string }) => (
  <svg className={className} {...base} strokeWidth={2}>
    <path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.2h7a2 2 0 0 1 2 2v7.8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />
  </svg>
)

/** 파트(조직) — 건물 */
export const TeamIcon = ({ className = 'ic' }: { className?: string }) => (
  <svg className={className} {...base} strokeWidth={2}>
    <rect x="5" y="3.5" width="14" height="17" rx="1.5" />
    <path d="M9 8h1.5M13.5 8H15M9 12h1.5M13.5 12H15M10.5 20.5v-4h3v4" />
  </svg>
)

/** 최신순 — 아래로 내려가는 화살표와 긴 줄부터 */
export const SortNewIcon = ({ className = 'ic' }: { className?: string }) => (
  <svg className={className} {...base} strokeWidth={2}>
    <path d="M7 4v16m0 0-3-3m3 3 3-3M13 6h7M13 11h5M13 16h3" />
  </svg>
)

/** 오래된순 — 위로 올라가는 화살표와 짧은 줄부터 */
export const SortOldIcon = ({ className = 'ic' }: { className?: string }) => (
  <svg className={className} {...base} strokeWidth={2}>
    <path d="M7 20V4m0 0L4 7m3-3 3 3M13 6h3M13 11h5M13 16h7" />
  </svg>
)

export const Sun = ({ className = 'ic' }: { className?: string }) => (
  <svg className={className} {...base} strokeWidth={2}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
  </svg>
)

export const Moon = ({ className = 'ic' }: { className?: string }) => (
  <svg className={className} {...base} strokeWidth={2}>
    <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" />
  </svg>
)

export const Gear = ({ className = 'ic' }: { className?: string }) => (
  <svg className={className} {...base} strokeWidth={2}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5h0a1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
  </svg>
)

/** 체크가 든 원 — 켜져 있는 상태 */
export const CheckCircle = ({ className = 'ic' }: { className?: string }) => (
  <svg className={className} {...base}>
    <circle cx="12" cy="12" r="9" />
    <path d="m8 12.5 3 3 5-6" />
  </svg>
)

/** 일시 정지 원 — 꺼져 있는 상태 */
export const PauseCircle = ({ className = 'ic' }: { className?: string }) => (
  <svg className={className} {...base}>
    <circle cx="12" cy="12" r="9" />
    <path d="M10 9v6M14 9v6" />
  </svg>
)

/** 달력 — 시계 배지 */
export const CalendarIcon = ({ className = 'ic' }: { className?: string }) => (
  <svg className={className} {...base}>
    <rect x="4" y="5.5" width="16" height="14.5" rx="2.5" />
    <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
  </svg>
)

export const ChevronDown = ({ className = 'ic' }: { className?: string }) => (
  <svg className={className} {...base}>
    <path d="m6 9 6 6 6-6" />
  </svg>
)

/** 크게 펼치기 */
export const ExpandIcon = ({ className = 'ic' }: { className?: string }) => (
  <svg className={className} {...base}>
    <path d="M14.5 4H20v5.5M9.5 20H4v-5.5M20 4l-6.5 6.5M4 20l6.5-6.5" />
  </svg>
)

/** 마일스톤 깃발 */
export const FlagIcon = ({ className = 'ic' }: { className?: string }) => (
  <svg className={className} {...base}>
    <path d="M6 21V4M6 5h11l-2.5 3.5L17 12H6" />
  </svg>
)

/** 더하기 */
export const PlusIcon = ({ className = 'ic' }: { className?: string }) => (
  <svg className={className} {...base}>
    <path d="M12 5v14M5 12h14" />
  </svg>
)
