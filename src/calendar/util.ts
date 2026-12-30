// 일정 화면이 함께 쓰는 날짜 계산·종류 표기·불러오기 훅.
import { useCallback, useEffect, useRef, useState } from 'react'
import { bindMock, onCalendarChange, type CalEvent, type EventKind, type LeaveType } from '../api/calendar'
import { errorText } from '../api/client'
import { useStore } from '../store'

export const WEEK = ['일', '월', '화', '수', '목', '금', '토']
export const pad = (n: number) => String(n).padStart(2, '0')
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const fromKey = (k: string) => new Date(`${k}T00:00:00`)
export const addDays = (k: string, n: number) => {
  const d = fromKey(k)
  d.setDate(d.getDate() + n)
  return dayKey(d)
}
export const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** 12/30(화) */
export const md = (k: string) => {
  const d = fromKey(k)
  return `${d.getMonth() + 1}/${d.getDate()}(${WEEK[d.getDay()]})`
}

export const KINDS: { value: EventKind; label: string }[] = [
  { value: 'outside', label: '외근' },
  { value: 'leave', label: '휴가' },
  { value: 'project', label: '프로젝트' },
]
export const KIND_ORDER: Record<EventKind, number> = { leave: 0, outside: 1, project: 2 }
export const kindLabel = (k: EventKind) => KINDS.find((x) => x.value === k)!.label

export const LEAVE_TYPES: { value: LeaveType; label: string }[] = [
  { value: 'annual', label: '연차' },
  { value: 'am', label: '오전 반차' },
  { value: 'pm', label: '오후 반차' },
  { value: 'sick', label: '병가' },
  { value: 'etc', label: '기타' },
]

/** 일정 이름 — 휴가는 유형, 가려진 유형은 그냥 '휴가' */
export function eventLabel(e: CalEvent) {
  if (e.milestone) return e.milestone.label ? `[${e.milestone.label}] ${e.title}` : e.title
  if (e.title) return e.title
  if (e.kind === 'leave') return LEAVE_TYPES.find((t) => t.value === e.leaveType)?.label ?? '휴가'
  return kindLabel(e.kind)
}

/** 말풍선·목록 한 줄 글 — 사람 · 제목 */
export const eventLine = (e: CalEvent) => (e.kind === 'project' ? eventLabel(e) : `${e.userName} ${eventLabel(e)}`)

/** 1/5(월)~1/7(수) · 하루면 1/5(월), 시간이 있으면 뒤에 붙인다 */
export function periodText(e: CalEvent) {
  const day = e.startDate === e.endDate ? md(e.startDate) : `${md(e.startDate)}~${md(e.endDate)}`
  return !e.allDay && e.startTime && e.endTime ? `${day} ${e.startTime}~${e.endTime}` : day
}

export const dayEvents = (list: CalEvent[], k: string) =>
  list.filter((e) => e.startDate <= k && e.endDate >= k).sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.userName.localeCompare(b.userName, 'ko') || a.id.localeCompare(b.id))

/** 그달 1일이 있는 주의 일요일부터 42칸 */
export function monthDays(month: string) {
  const first = fromKey(`${month}-01`)
  const start = new Date(first.getFullYear(), first.getMonth(), 1 - first.getDay())
  return Array.from({ length: 42 }, (_, i) => dayKey(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)))
}
export const shiftMonth = (month: string, n: number) => {
  const f = fromKey(`${month}-01`)
  return dayKey(new Date(f.getFullYear(), f.getMonth() + n, 1)).slice(0, 7)
}
export const monthTitle = (month: string) => {
  const f = fromKey(`${month}-01`)
  return `${f.getFullYear()}년 ${f.getMonth() + 1}월`
}

/** 글자가 바뀔 때 교차 페이드 없이 — 글자 층만 0.35까지 흐려졌다가 바꾸고 다시 올라온다 */
export function useDimSwap<T>(value: T) {
  const [shown, setShown] = useState(value)
  // 값이 바뀌었는데 아직 글자에 반영하기 전이면 흐린 상태 — 상태를 따로 두지 않고 값에서 바로 계산한다
  const pending = value !== shown
  // 움직임 줄이기면 흐리지 않고 바로 바꾼다
  if (pending && reduced()) setShown(value)
  useEffect(() => {
    if (!pending || reduced()) return
    const t = window.setTimeout(() => setShown(value), 350)
    return () => window.clearTimeout(t)
  }, [pending, value])
  return { shown, dim: pending && !reduced() }
}

/** 닫히는 동안 마지막 내용을 붙들어 둔다 — 값이 null 로 돌아가도 사라지는 애니메이션 동안 같은 내용을 그린다 */
export function useHeld<T>(value: T | null) {
  const [held, setHeld] = useState<T | null>(value)
  if (value !== null && value !== held) setHeld(value)
  return value ?? held
}

/** 12월 30일 수요일 */
export const dayTitle = (k: string) => {
  const d = fromKey(k)
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${WEEK[d.getDay()]}요일`
}

/** 보조 기기가 읽을 글 */
export const dayText = (date: string, events: CalEvent[]) => `${dayTitle(date)} ${events.map((e) => `${e.kind === 'project' ? kindLabel(e.kind) : e.userName} ${eventLabel(e)}`).join(', ')}`

/** 보고 기타 칸에 들어갈 한 줄 — '12/24(목) 오후 반차', '12/31(수) 외근 고객사 미팅 10:00~15:00' */
export function etcLine(e: CalEvent) {
  const day = e.startDate === e.endDate ? md(e.startDate) : `${md(e.startDate)}~${md(e.endDate)}`
  const time = !e.allDay && e.startTime && e.endTime ? ` ${e.startTime}~${e.endTime}` : ''
  return e.kind === 'leave' ? `${day} ${eventLabel(e)}` : `${day} 외근 ${eventLabel(e)}${time}`
}

/** 일정 자료 불러오기 — 저장·삭제가 일어나면 다시 불러온다. 이미 받은 자료는 새로 받는 동안 그대로 보여 준다 */
export function useCalendarLoad<T>(key: string, load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const latest = useRef(load)
  useEffect(() => {
    latest.current = load
  })
  useEffect(() => onCalendarChange(() => setTick((n) => n + 1)), [])
  useEffect(() => {
    let live = true
    latest.current().then(
      (d) => {
        if (!live) return
        setError(null)
        setData(d)
      },
      (e: unknown) => live && setError(errorText(e)),
    )
    return () => {
      live = false
    }
  }, [key, tick])
  const retry = useCallback(() => {
    setError(null)
    setTick((n) => n + 1)
  }, [])
  // failed: 받은 자료가 없는 채로 실패 · error: 자료가 있어도 새로 받기에 실패(옛 내용이 남아 있음)
  return { data, failed: error !== null && data === null, error: error !== null, loading: data === null && error === null, retry }
}

export interface Seg {
  ev: CalEvent
  /** 이 주에서 시작하는 칸(0~6)과 칸 수 */
  col: number
  span: number
  lane: number
  /** 이 주 밖으로 이어지는지 */
  fromPrev: boolean
  toNext: boolean
}

/** 한 주(7일) 줄에 일정 막대를 층(lane)으로 쌓는다. 먼저 시작하고 긴 것이 위 */
export function layoutWeek(events: CalEvent[], days: string[]): Seg[] {
  const first = days[0]
  const last = days[6]
  const here = events
    .filter((e) => e.startDate <= last && e.endDate >= first)
    .sort((a, b) => (a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0) || (a.endDate < b.endDate ? 1 : a.endDate > b.endDate ? -1 : 0) || KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.id.localeCompare(b.id))
  const laneEnd: number[] = []
  return here.map((ev) => {
    const col = Math.max(0, days.indexOf(ev.startDate < first ? first : ev.startDate))
    const endCol = ev.endDate > last ? 6 : days.indexOf(ev.endDate)
    let lane = laneEnd.findIndex((end) => end < col)
    if (lane < 0) lane = laneEnd.length
    laneEnd[lane] = endCol
    return { ev, col, span: endCol - col + 1, lane, fromPrev: ev.startDate < first, toNext: ev.endDate > last }
  })
}

/** 가짜 데이터가 로그인 사용자·프로젝트를 알게 한다 — 서버가 붙으면 이 호출은 필요 없다 */
export function useCalendarSession() {
  const { db, me } = useStore()
  bindMock({ me: { id: me.id, name: me.name, roles: me.roles }, people: db.users.map((u) => ({ id: u.id, name: u.name })), projects: db.projects })
}

export const diffDays = (a: string, b: string) => Math.round((fromKey(b).getTime() - fromKey(a).getTime()) / 86_400_000)

/** '[고객] 프로젝트 이름' — 고객도 이름도 '예시' 표시를 달고 있으면 한 번만 보이게 */
export function projectTitle(p: { client: string; name: string }) {
  const name = p.client.startsWith('예시') && p.name.startsWith('[예시] ') ? p.name.slice(5) : p.name
  return p.client ? `[${p.client}] ${name}` : name
}

export type ProjectState = '진행' | '지연' | '시작 전' | '종료'

/** 간트 정보 카드용 상태와 남은 날·지난 날 */
export function projectState(p: { status: 'active' | 'closed'; startDate: string | null; endDate: string | null }, today: string): { state: ProjectState; note: string } {
  if (p.status === 'closed') return { state: '종료', note: '' }
  if (p.startDate && p.startDate > today) return { state: '시작 전', note: `시작까지 ${diffDays(today, p.startDate)}일` }
  if (!p.endDate) return { state: '진행', note: '끝 미정' }
  if (p.endDate < today) return { state: '지연', note: `기간이 ${diffDays(p.endDate, today)}일 지났어요` }
  const left = diffDays(today, p.endDate)
  return { state: '진행', note: left === 0 ? '오늘 끝나요' : `${left}일 남았어요` }
}

/** 기간을 바꾸면 어떻게 되나 — 같은 사람의 휴가끼리 겹치면 'block', 휴가와 외근이 겹치면 'warn'. 서버가 같은 규칙으로 다시 판정한다 */
export function periodConflict(list: CalEvent[], ev: CalEvent, start: string, end: string): 'block' | 'warn' | null {
  if (ev.kind === 'project') return null
  const same = list.filter((e) => e.id !== ev.id && e.userId === ev.userId && e.startDate <= end && e.endDate >= start)
  if (ev.kind === 'leave' && same.some((e) => e.kind === 'leave')) return 'block'
  if ((ev.kind === 'leave' && same.some((e) => e.kind === 'outside')) || (ev.kind === 'outside' && same.some((e) => e.kind === 'leave'))) return 'warn'
  return null
}
