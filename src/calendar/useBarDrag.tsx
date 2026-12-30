// 큰 창 월 보기 — 일정 띠를 끌어 옮기고, 양끝을 잡아 시작·끝을 조정한다.
// 마우스·펜만 끌 수 있고(터치는 스크롤과 겹쳐 누르기만), 몇 픽셀 움직여야 끌기가 시작된다(아니면 클릭 = 수정 창).
// 옮기기는 원래 띠를 흐리게 두고 떠 있는 복사본이 따라오고, 늘이기·줄이기는 띠 자체가 날짜 칸에 붙어 바뀐다.
// 놓으면 바로 반영(낙관적)하고 스낵바로 되돌리기, 막히면 복사본이 원래 자리로 돌아간다. Esc 는 취소.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { moveEvent, updateMilestone, type CalEvent } from '../api/calendar'
import { errorText } from '../api/client'
import { useSnackbar, useToast } from '../toast'
import { addDays, diffDays, periodConflict, reduced } from './util'

export type DragMode = 'move' | 'start' | 'end'
export interface Period {
  startDate: string
  endDate: string
}

export interface DragView {
  id: string
  ev: CalEvent
  /** 원래 띠(눌린 조각)의 화면 자리 */
  rect: DOMRect
  mode: DragMode
  start: string
  end: string
  /** 놓으면 막히는 자리(휴가끼리 겹침) */
  blocked: boolean
  /** 놓으면 경고가 나는 자리(휴가와 외근 겹침) */
  warn: boolean
  /** drag 끄는 중 · return 막혀서 원래 길이로 돌아가는 중 · settle 놓아서 칸 경계로 붙는 중 · done 붙은 뒤 실제 띠가 나타나는 동안 */
  phase: 'drag' | 'return' | 'settle' | 'done'
  /** 포인터가 달력 격자 밖 — 놓으면 취소된다 */
  outside: boolean
}

/** 미리보기 띠를 그리는 데 필요한 달력 자리 */
interface Geo {
  weeks: HTMLElement[]
  /** 띠가 주 줄 안에서 앉는 높이·키 */
  off: number
  h: number
  /** 달력 첫 칸(0번) 날짜 */
  first: string
}

/** 날짜 칸 단위 연속 좌표 — 0 은 첫 칸의 왼쪽 끝, 42 는 마지막 칸의 오른쪽 끝. a·b 는 띠의 왼쪽·오른쪽 끝이고 mL·mR 은 칸 안쪽 여백(px) */
interface Edges {
  a: number
  b: number
  mL: number
  mR: number
}

interface Live {
  ev: CalEvent
  mode: DragMode
  root: HTMLElement
  weeks: HTMLElement[]
  days: string[]
  sx: number
  sy: number
  grab: number
  /** 원래 띠(눌린 조각)의 화면 자리 */
  rect: DOMRect
  geo: Geo
  active: boolean
}

const THRESHOLD = 5
const RETURN_MS = 380
/** 놓았을 때 칸 경계로 붙는 시간 — CSS .cx-prev[data-settle] 와 같은 값 */
const SETTLE_MS = 340
const DONE_MS = 420
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

const rangeOf = (ev: CalEvent, mode: DragMode, idx: number, grab: number, days: string[]): Period => {
  if (mode === 'move') {
    const d = idx - grab
    return { startDate: addDays(ev.startDate, d), endDate: addDays(ev.endDate, d) }
  }
  const k = days[idx]
  return mode === 'start' ? { startDate: k > ev.endDate ? ev.endDate : k, endDate: ev.endDate } : { startDate: ev.startDate, endDate: k < ev.startDate ? ev.startDate : k }
}

/** 포인터가 가리키는 날짜 칸 번호(0~41) — 달력 밖이면 가장 가까운 칸 */
function cellAt(weeks: HTMLElement[], x: number, y: number) {
  let w = weeks.findIndex((el) => {
    const r = el.getBoundingClientRect()
    return y >= r.top && y < r.bottom
  })
  if (w < 0) w = y < weeks[0].getBoundingClientRect().top ? 0 : weeks.length - 1
  const r = weeks[w].getBoundingClientRect()
  const c = Math.min(6, Math.max(0, Math.floor(((x - r.left) / r.width) * 7)))
  return w * 7 + c
}

/** 포인터가 보이는 달력 격자(주 줄들 ∩ 스크롤 영역) 안인지 — 밖에 놓으면 끌기를 취소한다 */
function insideGrid(weeks: HTMLElement[], x: number, y: number) {
  const a = weeks[0].getBoundingClientRect()
  const z = weeks[weeks.length - 1].getBoundingClientRect()
  let left = a.left
  let right = a.right
  let top = a.top
  let bottom = z.bottom
  const box = weeks[0].closest<HTMLElement>('.cx-scroll')?.getBoundingClientRect()
  if (box) {
    left = Math.max(left, box.left)
    right = Math.min(right, box.right)
    top = Math.max(top, box.top)
    bottom = Math.min(bottom, box.bottom)
  }
  return x >= left && x <= right && y >= top && y <= bottom
}

/** 포인터의 연속 칸 좌표 — 가로는 칸 폭에 비례해 매끄럽게, 세로는 포인터가 있는 주 줄로 */
function dayPos(weeks: HTMLElement[], x: number, y: number) {
  let w = weeks.findIndex((el) => {
    const r = el.getBoundingClientRect()
    return y >= r.top && y < r.bottom
  })
  if (w < 0) w = y < weeks[0].getBoundingClientRect().top ? 0 : weeks.length - 1
  const r = weeks[w].getBoundingClientRect()
  return w * 7 + clamp(((x - r.left) / r.width) * 7, 0, 7)
}

/** 끄는 동안 — 잡은 끝은 포인터 위치 그대로(연속), 반대쪽 끝은 고정. 길이는 하루 밑으로 줄지 않는다 */
function liveEdges(ev: CalEvent, mode: DragMode, first: string, pos: number): Edges {
  const s = diffDays(first, ev.startDate)
  const e = diffDays(first, ev.endDate)
  if (mode === 'end') {
    const a = Math.max(0, s)
    return { a, b: clamp(pos, a + 1, 42), mL: s >= 0 ? 3 : 0, mR: 0 }
  }
  const b = Math.min(42, e + 1)
  return { a: clamp(pos, 0, b - 1), b, mL: 0, mR: e <= 41 ? 3 : 0 }
}

/** 칸 경계에 맞춘 띠 — 놓아서 붙을 때, 막혀서 돌아갈 때 */
function snapEdges(first: string, p: Period): Edges {
  const s = diffDays(first, p.startDate)
  const e = diffDays(first, p.endDate)
  return { a: Math.max(0, s), b: Math.min(42, e + 1), mL: s >= 0 ? 3 : 0, mR: e <= 41 ? 3 : 0 }
}

export function useBarDrag({ days, events, setMoved }: { days: string[]; events: CalEvent[]; setMoved: (id: string, p: Period | null) => void }) {
  const toast = useToast()
  const snack = useSnackbar()
  const [drag, setDrag] = useState<DragView | null>(null)
  const [landed, setLanded] = useState<string | null>(null)
  const live = useRef<Live | null>(null)
  const cleanup = useRef<(() => void) | null>(null)
  const swallow = useRef(false)
  const ghost = useRef<HTMLDivElement>(null)
  const tip = useRef<HTMLDivElement>(null)
  const timers = useRef<number[]>([])
  // 늘이기·줄이기 미리보기 띠 — 여섯 주 줄마다 하나. 위치는 포인터를 따라 매 프레임 직접 쓴다(React 를 거치면 늦다)
  const pieceEls = useRef<(HTMLDivElement | null)[]>([])
  const pieceRefs = useMemo(() => Array.from({ length: 6 }, (_, w) => (el: HTMLDivElement | null) => void (pieceEls.current[w] = el)), [])
  const geoRef = useRef<Geo | null>(null)
  const edgesRef = useRef<Edges | null>(null)
  const eventsRef = useRef(events)
  useEffect(() => {
    eventsRef.current = events
  })
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms))

  useEffect(
    () => () => {
      cleanup.current?.()
      timers.current.forEach(window.clearTimeout)
    },
    [],
  )

  /** 연속 좌표 a~b 를 주 줄마다 한 조각씩 그린다 — 주를 넘으면 윗줄은 그 주 끝까지, 아랫줄은 그 주 처음부터 이어진다 */
  const paint = useCallback((g: Geo, ed: Edges) => {
    for (let w = 0; w < 6; w++) {
      const el = pieceEls.current[w]
      if (!el) continue
      const wk = g.weeks[w]
      const s0 = Math.max(ed.a, w * 7)
      const s1 = Math.min(ed.b, w * 7 + 7)
      if (!wk || s1 <= s0) {
        el.style.display = 'none'
        continue
      }
      const r = wk.getBoundingClientRect()
      const cw = r.width / 7
      const left = r.left + (s0 - w * 7) * cw + (s0 === ed.a ? ed.mL : 0)
      const right = r.left + (s1 - w * 7) * cw - (s1 === ed.b ? ed.mR : 0)
      el.style.display = 'block'
      el.style.left = `${left}px`
      el.style.top = `${r.top + g.off}px`
      el.style.width = `${Math.max(2, right - left)}px`
      el.style.height = `${g.h}px`
      el.toggleAttribute('data-from', ed.a < w * 7)
      el.toggleAttribute('data-to', ed.b > w * 7 + 7)
    }
  }, [])

  // 미리보기 조각이 처음 그려질 때·돌아가기·붙기가 시작될 때 자리를 쓴다(속성이 바뀐 같은 프레임에 새 자리를 써야 전환이 그 자리에서 시작된다)
  useLayoutEffect(() => {
    if (!drag || drag.mode === 'move' || !geoRef.current || !edgesRef.current) return
    paint(geoRef.current, edgesRef.current)
  }, [drag?.id, drag?.phase, paint]) // eslint-disable-line react-hooks/exhaustive-deps

  const finish = useCallback(() => {
    cleanup.current?.()
    cleanup.current = null
    live.current = null
    document.documentElement.removeAttribute('data-bar-drag')
  }, [])

  /** 원래 자리로 — 옮기기는 복사본이 날아 돌아오고, 늘이기는 미리보기 띠가 원래 길이로 부드럽게 줄었다 늘어난다 */
  const snapBack = useCallback(
    (l: Live) => {
      finish()
      if (reduced() || (l.mode === 'move' && !ghost.current)) {
        setDrag(null)
        return
      }
      // 늘이기는 미리보기 띠가 칸 경계의 원래 길이로 돌아간다(자리는 phase 가 바뀔 때 layout effect 가 쓴다)
      if (l.mode !== 'move') edgesRef.current = snapEdges(l.geo.first, { startDate: l.ev.startDate, endDate: l.ev.endDate })
      setDrag((d) => (d ? { ...d, phase: 'return', start: l.ev.startDate, end: l.ev.endDate, blocked: false, warn: false } : d))
      later(() => setDrag(null), RETURN_MS)
    },
    [finish],
  )

  /** 마일스톤이면 날짜만 바꿔 같은 저장소에 쓴다(하루짜리라 시작=끝) */
  const moveAny = async (ev: CalEvent, startDate: string, endDate: string) => {
    if (!ev.milestone) return moveEvent(ev.id, startDate, endDate)
    await updateMilestone(ev.id, { projectId: ev.projectId ?? '', name: ev.title, date: startDate, done: ev.milestone.done })
    return { event: ev, warnings: [] as string[] }
  }

  async function commit(l: Live, p: Period) {
    const ev = l.ev
    const moved = p.startDate !== ev.startDate || p.endDate !== ev.endDate
    if (!moved) {
      snapBack(l)
      return
    }
    const hit = periodConflict(eventsRef.current, ev, p.startDate, p.endDate)
    if (hit === 'block') {
      toast('이미 휴가가 있는 날짜와 겹쳐서 옮기지 못했어요', 'bad')
      snapBack(l)
      return
    }
    finish()
    setMoved(ev.id, p)
    if (l.mode === 'move' || reduced()) {
      setDrag(null)
      setLanded(ev.id)
      later(() => setLanded(null), 700)
    } else {
      // 늘이기·줄이기 — 놓은 자리에서 계산된 날짜 칸 경계로 부드럽게 붙고, 붙은 뒤에 실제 띠가 나타나면 미리보기를 거둔다
      edgesRef.current = snapEdges(l.geo.first, p)
      setDrag((d) => (d ? { ...d, phase: 'settle', start: p.startDate, end: p.endDate, blocked: false, warn: false } : d))
      later(() => setDrag((d) => (d ? { ...d, phase: 'done' } : d)), SETTLE_MS)
      later(() => setDrag(null), SETTLE_MS + DONE_MS)
    }
    const text = l.mode === 'move' ? '옮겼어요' : '기간을 바꿨어요'
    try {
      const res = await moveAny(ev, p.startDate, p.endDate)
      snack(text, {
        actionLabel: '되돌리기',
        onAction: async () => {
          setMoved(ev.id, { startDate: ev.startDate, endDate: ev.endDate })
          try {
            await moveAny(ev, ev.startDate, ev.endDate)
            toast('되돌렸어요')
          } catch (e) {
            setMoved(ev.id, null)
            toast(errorText(e), 'bad')
          }
        },
      })
      if (res.warnings.length) toast(`${res.warnings[0]}. 일정은 옮겼어요`)
    } catch (e) {
      setMoved(ev.id, null)
      toast(l.mode === 'move' ? `옮기지 못했어요. ${errorText(e)}` : `기간을 바꾸지 못했어요. ${errorText(e)}`, 'bad')
    }
  }

  const begin = (e: ReactPointerEvent<HTMLElement>, ev: CalEvent, mode: DragMode, days42: string[] = days) => {
    if (e.button !== 0 || !ev.editable || e.pointerType === 'touch' || live.current) return
    const bar = e.currentTarget.closest<HTMLElement>('.cx-bar')
    const root = bar?.closest<HTMLElement>('.cx-month')
    if (!bar || !root) return
    if (mode !== 'move') e.stopPropagation()
    const weeks = [...root.querySelectorAll<HTMLElement>('.cx-week')]
    const rect = bar.getBoundingClientRect()
    const owner = bar.closest<HTMLElement>('.cx-week')
    const geo: Geo = { weeks, off: owner ? rect.top - owner.getBoundingClientRect().top : 0, h: rect.height, first: days42[0] }
    const l: Live = { ev, mode, root, weeks, days: days42, sx: e.clientX, sy: e.clientY, grab: cellAt(weeks, e.clientX, e.clientY), rect, geo, active: false }
    live.current = l
    // 포인터가 브라우저 창 밖으로 나가 있는 동안은 격자 밖과 똑같이 취소 상태로 본다
    let gone = false

    const onMove = (m: PointerEvent) => {
      if (l.active && m.buttons === 0) {
        // 창 밖에서 버튼을 놓아 놓음 신호를 못 받았다 — 저장 없이 돌아간다
        onCancel()
        return
      }
      gone = false
      if (!l.active) {
        if (Math.hypot(m.clientX - l.sx, m.clientY - l.sy) < THRESHOLD) return
        l.active = true
        swallow.current = true
        document.documentElement.setAttribute('data-bar-drag', mode)
        window.getSelection()?.removeAllRanges()
      }
      const outside = !insideGrid(l.weeks, m.clientX, m.clientY)
      const idx = cellAt(l.weeks, m.clientX, m.clientY)
      const p = rangeOf(ev, mode, idx, l.grab, l.days)
      const hit = periodConflict(eventsRef.current, ev, p.startDate, p.endDate)
      const next: DragView = { id: ev.id, ev, rect: l.rect, mode, start: p.startDate, end: p.endDate, blocked: hit === 'block', warn: hit === 'warn', phase: 'drag', outside }
      // 늘이기·줄이기: 미리보기 띠의 잡은 끝이 포인터 가로 위치를 그대로 따라간다(매 프레임, 전환 없음)
      if (mode !== 'move') {
        geoRef.current = l.geo
        edgesRef.current = liveEdges(ev, mode, l.geo.first, dayPos(l.weeks, m.clientX, m.clientY))
        paint(l.geo, edgesRef.current)
      }
      setDrag((d) => (d && d.start === next.start && d.end === next.end && d.blocked === next.blocked && d.warn === next.warn && d.outside === next.outside && d.phase === 'drag' ? d : next))
      if (ghost.current) ghost.current.style.transform = `translate(${m.clientX - l.sx}px, ${m.clientY - l.sy}px)`
      if (tip.current) {
        tip.current.style.left = `${Math.min(m.clientX + 14, window.innerWidth - 190)}px`
        tip.current.style.top = `${Math.min(m.clientY + 18, window.innerHeight - 40)}px`
      }
    }
    const onUp = (m: PointerEvent) => {
      if (!l.active) {
        finish()
        return
      }
      later(() => (swallow.current = false), 0)
      // 격자 밖에 놓으면 취소 — 원래 자리로 부드럽게 돌아간다
      if (gone || !insideGrid(l.weeks, m.clientX, m.clientY)) {
        snapBack(l)
        return
      }
      const p = rangeOf(ev, mode, cellAt(l.weeks, m.clientX, m.clientY), l.grab, l.days)
      void commit(l, p)
    }
    const onCancel = () => {
      if (l.active) later(() => (swallow.current = false), 0)
      snapBack(l)
    }
    // 창 밖으로 나감(문서 밖) — 취소 모양으로 바꾼다. 창 초점을 잃거나 탭이 가려지면 끌기를 끊는다
    const onLeave = (e: MouseEvent) => {
      if (!l.active || e.relatedTarget) return
      gone = true
      setDrag((d) => (d && d.phase === 'drag' && !d.outside ? { ...d, outside: true } : d))
    }
    const onHide = () => document.visibilityState !== 'hidden' || onCancel()
    const onKey = (k: KeyboardEvent) => {
      if (k.key !== 'Escape' || !l.active) return
      k.preventDefault()
      k.stopImmediatePropagation()
      later(() => (swallow.current = false), 0)
      snapBack(l)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('blur', onCancel)
    document.addEventListener('visibilitychange', onHide)
    document.documentElement.addEventListener('mouseleave', onLeave)
    cleanup.current = () => {
      window.removeEventListener('blur', onCancel)
      document.removeEventListener('visibilitychange', onHide)
      document.documentElement.removeEventListener('mouseleave', onLeave)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      window.removeEventListener('keydown', onKey, true)
    }
  }

  /** 끌기를 마친 직후의 클릭은 수정 창을 열지 않게 삼킨다 */
  const eatClick = () => swallow.current

  return { drag, landed, begin, eatClick, ghost, tip, pieceRefs }
}
