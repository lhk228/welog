// 프로젝트 이름 — 마우스를 올리거나 키보드로 고르면 사업기간·참여인력 두 줄 패널이 뜬다.
// 스칠 때 깜빡이지 않게 뜨기 전 짧게 기다리고, 화면 끝에서는 안쪽으로 당기거나 위로 뒤집는다.
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import type { Db } from '../types'
import { projectLabel, projectOf, useStore } from '../store'

const OPEN_DELAY = 280
const CLOSE_DELAY = 120
const EXIT_MS = 180

/** 사업기간 — 종료일이 없으면 '~ 없음', 둘 다 없으면 '없음' */
export function periodText(start: string, end: string | null) {
  if (!start && !end) return '없음'
  return `${start || '없음'} ~ ${end || '없음'}`
}

/** 참여인력 — 프로젝트에 참여 인원 정보가 없어서, 그 프로젝트에 보고(작성 중 포함)를 쓴 사람으로 채운다. 관리자는 뺀다 */
export function participants(db: Db, projectId: string) {
  const writers = new Set(db.items.filter((i) => i.projectId === projectId).map((i) => db.reports.find((r) => r.id === i.reportId)?.userId))
  return db.users.filter((u) => writers.has(u.id) && !u.roles.includes('admin')).map((u) => u.name)
}

export function ProjectName({ id, className = '', text }: { id: string; className?: string; /** 이름 대신 보일 글 (표에서 사업명만 보일 때) */ text?: string }) {
  const { db } = useStore()
  const p = projectOf(db, id)
  const anchor = useRef<HTMLSpanElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const timer = useRef<number | null>(null)
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [style, setStyle] = useState<CSSProperties>({ visibility: 'hidden' })
  const [side, setSide] = useState<'bottom' | 'top'>('bottom')
  // 자리를 잡은 다음 프레임에 켜야 나타나는 전환이 돈다
  const [placed, setPlaced] = useState(false)
  const tipId = useId()

  if (open && !mounted) setMounted(true)

  const later = (fn: () => void, ms: number) => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = window.setTimeout(fn, ms)
  }
  const show = () => later(() => setOpen(true), OPEN_DELAY)
  const hide = () => later(() => setOpen(false), CLOSE_DELAY)

  useEffect(() => {
    if (open || !mounted) return
    const t = window.setTimeout(() => {
      setMounted(false)
      setPlaced(false)
      setStyle({ visibility: 'hidden' })
    }, EXIT_MS)
    return () => clearTimeout(t)
  }, [open, mounted])
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), [])

  // 화면 끝에서 잘리지 않게 — 아래 공간이 모자라면 위로, 좌우는 안쪽으로 당긴다
  useLayoutEffect(() => {
    if (!mounted) return
    const a = anchor.current?.getBoundingClientRect()
    const box = panel.current?.getBoundingClientRect()
    if (!a || !box) return
    const gap = 6
    const below = window.innerHeight - a.bottom
    const s = below < box.height + gap + 8 && a.top > below ? 'top' : 'bottom'
    const left = Math.min(Math.max(8, a.left), window.innerWidth - box.width - 8)
    setSide(s)
    setStyle(s === 'bottom' ? { left, top: a.bottom + gap } : { left, top: a.top - gap - box.height })
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => setPlaced(true)))
    return () => cancelAnimationFrame(raf)
  }, [mounted])

  if (!p) return <span className={className}>알 수 없는 프로젝트</span>
  const people = participants(db, id)

  return (
    <>
      <span
        ref={anchor}
        className={`proj-tip-anchor ${className}`}
        tabIndex={0}
        aria-describedby={open ? tipId : undefined}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={() => later(() => setOpen(true), 0)}
        onBlur={hide}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
      >
        {text ?? projectLabel(db, id)}
      </span>
      {mounted &&
        createPortal(
          <div
            ref={panel}
            id={tipId}
            role="tooltip"
            className="proj-tip"
            data-side={side}
            data-shown={open && placed ? '' : undefined}
            style={style}
            onMouseEnter={() => timer.current && clearTimeout(timer.current)}
            onMouseLeave={hide}
          >
            <p>
              <span className="proj-tip-key">사업기간</span>
              {periodText(p.startDate, p.endDate)}
            </p>
            <p>
              <span className="proj-tip-key">참여인력</span>
              {people.length ? people.join(', ') : '없음'}
            </p>
          </div>,
          document.body,
        )}
    </>
  )
}
