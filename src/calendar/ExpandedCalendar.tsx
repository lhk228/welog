// 일정 큰 창 — 시계 알약에서 커지며 열리고, 월·목록·간트 세 보기를 바꿔 본다(간트는 읽기 전용).
// 머리 줄(보기 전환·기간 이동·새 일정)과 왼쪽 옆줄(미니 달력·종류·범위·사람 거르기)은 고정이고 본문만 스크롤한다.
// 보기가 바뀔 때는 본문만 흐렸다 바뀐다(교차 페이드 없음).
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { getGantt, listEvents, updateMilestone, type CalEvent, type Milestone, type EventKind, type GanttData, type ViewScope } from '../api/calendar'
import { projectLabel, useStore } from '../store'
import { errorText } from '../api/client'
import type { Project } from '../types'
import { ChevronLeft, ChevronRight, Close, FlagIcon, PlusIcon } from '../ui/Icons'
import { useSnackbar, useToast } from '../toast'
import { Combobox } from '../ui/Combobox'
import { Modal, originOf, type Origin } from '../ui/Modal'
import { Segmented } from '../ui/Segmented'
import { usePresence } from '../ui/Select'
import { DayCard } from './DayCard'
import { EventDialog } from './EventDialog'
import { FlagCard, ProjectCard } from './GanttCards'
import { MilestoneCard, type MilestoneDraft } from './MilestoneCard'
import { useMilestoneActions } from './useMilestoneActions'
import { BarDragLayer } from './BarDragLayer'
import { useBarDrag, type DragView, type DragMode, type Period } from './useBarDrag'
import { KIND_ORDER, KINDS, type Seg, WEEK, addDays, diffDays, projectTitle, reduced, dayEvents, eventLabel, eventLine, fromKey, kindLabel, layoutWeek, md, monthDays, monthTitle, periodText, shiftMonth, useCalendarLoad, useDimSwap, useHeld } from './util'

type View = 'month' | 'list' | 'gantt'
const VIEWS: { value: View; label: string }[] = [
  { value: 'month', label: '월' },
  { value: 'list', label: '목록' },
  { value: 'gantt', label: '간트' },
]
const SCOPES: { value: ViewScope; label: string }[] = [
  { value: 'team', label: '내 팀' },
  { value: 'all', label: '전체' },
  { value: 'self', label: '본인만' },
]
const ALL_KINDS: EventKind[] = ['leave', 'outside', 'project']
const MAX_LANES = 3
const GANTT_MONTHS = 6

interface OpenArgs {
  date: string
  event?: CalEvent | null
  el: HTMLElement
}


export function ExpandedCalendar({ today, origin, onClose }: { today: string; origin: Origin; onClose: () => void }) {
  const { db } = useStore()
  const [view, setView] = useState<View>('month')
  const [month, setMonth] = useState(today.slice(0, 7))
  const [focus, setFocus] = useState<string | null>(null)
  const [kinds, setKinds] = useState<EventKind[]>(ALL_KINDS)
  const [people, setPeople] = useState<string[]>([])
  const [scope, setScope] = useState<ViewScope>('team')
  const [dialog, setDialog] = useState<{ date: string; event: CalEvent | null; origin: Origin } | null>(null)
  const [more, setMore] = useState<{ date: string; style: CSSProperties } | null>(null)
  const body = useDimSwap(view)
  const title = useDimSwap(view === 'gantt' ? `${monthTitle(month)} ~ ${monthTitle(shiftMonth(month, GANTT_MONTHS - 1))}` : monthTitle(month))

  const days = useMemo(() => monthDays(month), [month])
  const load = useCalendarLoad(`big:${days[0]}:${scope}`, () => listEvents(days[0], days[41], scope))
  const gantt = useCalendarLoad('gantt', getGantt)

  // 끌어 옮긴 일정은 서버가 답하기 전에 먼저 새 자리에 보인다 — 새 자료가 오면 그 자료가 기준이 된다
  const [moved, setMovedState] = useState<{ src: CalEvent[] | null; map: Record<string, Period> }>({ src: null, map: {} })
  const dataRef = useRef(load.data)
  useEffect(() => {
    dataRef.current = load.data
  })
  const setMoved = useCallback((id: string, p: Period | null) => {
    setMovedState((cur) => {
      const map = Object.fromEntries(Object.entries(cur.src === dataRef.current ? cur.map : {}).filter(([k]) => k !== id))
      return { src: dataRef.current, map: p ? { ...map, [id]: p } : map }
    })
  }, [])
  const patch = moved.src === load.data ? moved.map : null
  const shifted = useMemo(() => (load.data ?? []).map((e) => (patch?.[e.id] ? { ...e, ...patch[e.id] } : e)), [load.data, patch])
  const bars = useBarDrag({ days, events: shifted, setMoved })

  const filtered = !(kinds.length === ALL_KINDS.length && people.length === 0)
  // 사람 거르기 — 마일스톤은 그 프로젝트 참여자 기준
  const parts = gantt.data?.participants
  const events = useMemo(
    () => shifted.filter((e) => kinds.includes(e.kind) && (people.length === 0 || (e.milestone ? (parts?.[e.projectId ?? ''] ?? []).some((x) => people.includes(x.id)) : people.includes(e.userId)))),
    [shifted, kinds, people, parts],
  )

  // 사람 거르기 후보 — 지금 보이는 일정의 주인과 프로젝트 참여자
  const known = useMemo(() => {
    const m = new Map<string, string>()
    for (const e of load.data ?? []) if (e.userId) m.set(e.userId, e.userName)
    for (const list of Object.values(gantt.data?.participants ?? {})) for (const p of list) m.set(p.id, p.name)
    return m
  }, [load.data, gantt.data])
  const personOptions = [...known].filter(([id]) => !people.includes(id)).map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, 'ko'))

  // 월·목록의 마일스톤 카드 — 간트와 같은 카드와 같은 저장·삭제를 쓴다
  const [msCard, setMsCard] = useState<{ project: Project | null; ms?: Milestone; date: string; top: number; bottom: number; x: number } | null>(null)
  const heldMs = useHeld(msCard)
  const { mounted: msMounted, shown: msShown } = usePresence(!!msCard, 320)
  useEffect(() => {
    if (!msCard) return
    const down = (e: PointerEvent) => !(e.target as Element).closest?.('.ms-card, .sel-float, .cx-bar, .cx-lrow, .day-card, .cx-ms-add') && setMsCard(null)
    document.addEventListener('pointerdown', down, true)
    return () => document.removeEventListener('pointerdown', down, true)
  }, [msCard])
  const msActions = useMilestoneActions(() => setMsCard(null))
  const openMs = (e: CalEvent, el: HTMLElement) => {
    setMore(null)
    const r = el.getBoundingClientRect()
    const project = db.projects.find((p) => p.id === e.projectId) ?? null
    setMsCard({ project, ms: { id: e.id, projectId: e.projectId ?? '', name: e.title, date: e.startDate, done: !!e.milestone?.done, editable: e.editable }, date: e.startDate, top: r.top, bottom: r.bottom, x: r.left + r.width / 2 })
  }
  const newMs = (el: HTMLElement) => {
    setMore(null)
    const r = el.getBoundingClientRect()
    setMsCard({ project: null, date: focus ?? today, top: r.top, bottom: r.bottom, x: r.left + r.width / 2 })
  }
  const open = (a: OpenArgs) => {
    if (a.event?.milestone) return openMs(a.event, a.el)
    setMsCard(null)
    setMore(null)
    setDialog({ date: a.date, event: a.event ?? null, origin: originOf(a.el) })
  }
  const moveMonth = (n: number) => {
    setMore(null)
    setMonth((m) => shiftMonth(m, n))
  }
  const goDay = (k: string) => {
    setFocus(k)
    setMonth(k.slice(0, 7))
  }
  const clear = () => {
    setKinds(ALL_KINDS)
    setPeople([])
  }

  // '+N건' 목록 — 바깥을 누르거나 Esc 로 닫는다
  const moreNow = useMemo(() => (more ? { ...more, events: dayEvents(events, more.date) } : null), [more, events])
  const heldMore = useHeld(moreNow)
  const { mounted: moreMounted, shown: moreShown } = usePresence(!!more, 320)
  useEffect(() => {
    if (!more) return
    const down = (e: PointerEvent) => !(e.target as Element).closest?.('.day-card, .cx-more') && setMore(null)
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setMore(null)
    }
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', down, true)
      document.removeEventListener('keydown', key)
    }
  }, [more])
  const showMore = (date: string, el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    const left = Math.min(Math.max(8, r.left), window.innerWidth - 290)
    const below = r.bottom + 4 + 240 < window.innerHeight
    setMore({ date, style: { position: 'fixed', left, ...(below ? { top: r.bottom + 4 } : { bottom: window.innerHeight - r.top + 4 }), zIndex: 60 } })
  }

  return (
    <>
      <Modal title="일정" origin={origin} onClose={onClose} className="cx-dialog">
        <div className="cx">
          <div className="cx-head">
            <Segmented aria-label="보기" value={view} options={VIEWS} onChange={setView} />
            <div className="cx-nav">
              <button type="button" className="btn btn-sub btn-icon" aria-label={view === 'gantt' ? '이전 달로' : '이전 달'} onClick={() => moveMonth(-1)}>
                <ChevronLeft />
              </button>
              <button type="button" className="btn btn-sub btn-sm" onClick={() => (setMonth(today.slice(0, 7)), setFocus(today), setMore(null))}>
                오늘
              </button>
              <button type="button" className="btn btn-sub btn-icon" aria-label={view === 'gantt' ? '다음 달로' : '다음 달'} onClick={() => moveMonth(1)}>
                <ChevronRight />
              </button>
            </div>
            <span className="cx-title" data-dim={title.dim}>
              {title.shown}
            </span>
            {view !== 'gantt' && (
              <button type="button" className="btn btn-sub cx-ms-add" onClick={(e) => newMs(e.currentTarget)}>
                마일스톤
              </button>
            )}
            <button type="button" className="btn btn-main" onClick={(e) => open({ date: focus ?? today, el: e.currentTarget })}>
              새 일정
            </button>
          </div>

          <div className="cx-layout">
            <aside className="cx-side" aria-label="거르기">
              <MiniMonth month={month} today={today} focus={focus} onPick={goDay} onMove={moveMonth} />
              <div className="field">
                <span className="field-label">종류</span>
                <div className="cx-kinds">
                  {KINDS.map((k) => {
                    const on = kinds.includes(k.value)
                    return (
                      <button key={k.value} type="button" role="checkbox" aria-checked={on} data-label={k.label} className={`fchip${on ? ' on' : ''}`} onClick={() => setKinds(on ? kinds.filter((x) => x !== k.value) : [...kinds, k.value])}>
                        {k.label}
                      </button>
                    )
                  })}
                </div>
              </div>
              <div className="field">
                <span className="field-label">범위</span>
                <Segmented aria-label="보이는 범위" size="sm" value={scope} options={SCOPES} onChange={setScope} />
              </div>
              <div className="field">
                <span className="field-label">사람</span>
                <Combobox key={people.length} className="ev-combo" aria-label="사람 거르기" placeholder="이름 검색" emptyText="맞는 사람이 없어요" options={personOptions} value="" onChange={(id) => id && setPeople((p) => [...p, id])} />
                {people.length > 0 && (
                  <div className="cx-people">
                    {people.map((id) => (
                      <button key={id} type="button" className="cx-pchip" aria-label={`${known.get(id) ?? id} 빼기`} onClick={() => setPeople(people.filter((x) => x !== id))}>
                        {known.get(id) ?? id}
                        <Close />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </aside>

            <div className="cx-main" data-dim={body.dim}>
              {body.shown === 'gantt' ? (
                <GanttView month={month} today={today} projects={db.projects} gantt={gantt} people={people} onPerson={(id) => setPeople((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))} onClear={clear} filtered={people.length > 0} />
              ) : (
                <div className="cx-scroll" key={body.shown}>
                  {load.error && load.data !== null && (
                    <div className="gx-note" role="alert">
                      <span>일정을 새로 받지 못했어요. 지금 보이는 건 전에 받은 내용이에요</span>
                      <button type="button" className="btn btn-sub btn-sm" onClick={load.retry}>
                        다시 시도
                      </button>
                    </div>
                  )}
                  {load.failed ? (
                    <State title="일정을 불러오지 못했어요" action="다시 시도" onAction={load.retry} />
                  ) : load.loading ? (
                    <Skeleton />
                  ) : events.length === 0 ? (
                    filtered ? (
                      <State title="조건에 맞는 일정이 없어요" action="조건 지우기" onAction={clear} />
                    ) : (
                      <State title="이 기간에 일정이 없어요" action="새 일정" onAction={() => setDialog({ date: focus ?? today, event: null, origin })} />
                    )
                  ) : body.shown === 'month' ? (
                    <MonthView days={days} month={month} today={today} focus={focus} events={events} bars={bars} onNew={(date, el) => open({ date, el })} onOpen={(e, el) => open({ date: e.startDate, event: e, el })} onMore={showMore} />
                  ) : (
                    <ListView month={month} today={today} focus={focus} events={events} onOpen={(e, el) => open({ date: e.startDate, event: e, el })} />
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </Modal>
      {msMounted &&
        heldMs &&
        createPortal(
          <MilestoneCard
            key={`${heldMs.ms?.id ?? 'new'}:${heldMs.date}`}
            project={heldMs.project}
            projects={db.projects.filter((p) => p.status === 'active' && !p.isCommon)}
            milestone={heldMs.ms}
            date={heldMs.date}
            style={{ ...tipStyle({ kind: 'project', id: '', top: heldMs.top, bottom: heldMs.bottom, x: heldMs.x }), width: CARD_W, zIndex: 39 }}
            shown={msShown}
            closing={!msCard}
            onSave={(d, pid) => msActions.save({ projectId: heldMs.project?.id ?? pid ?? '', ms: heldMs.ms }, d)}
            onDelete={heldMs.ms ? () => msActions.remove(heldMs.ms!) : undefined}
            onClose={() => setMsCard(null)}
          />,
          document.body,
        )}
      {dialog && <EventDialog origin={dialog.origin} date={dialog.date} event={dialog.event} onClose={() => setDialog(null)} />}
      <BarDragLayer drag={bars.drag} ghost={bars.ghost} tip={bars.tip} pieces={bars.pieceRefs} />
      {moreMounted && heldMore && createPortal(<DayCard date={heldMore.date} events={heldMore.events} max={20} style={heldMore.style} shown={moreShown} closing={!more} onPick={(e, el) => open({ date: e.startDate, event: e, el })} />, document.body)}
    </>
  )
}

function State({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <div className="cx-state" role="status">
      <p>{title}</p>
      {action && (
        <button type="button" className="btn btn-sub btn-sm" onClick={onAction}>
          {action}
        </button>
      )}
    </div>
  )
}

function Skeleton() {
  return (
    <div className="cx-skel" aria-hidden>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <i key={i} style={{ width: `${88 - i * 9}%` }} />
      ))}
    </div>
  )
}

/** 옆줄 미니 달력 — 날짜를 누르면 큰 보기가 그날로 옮겨 간다 */
function MiniMonth({ month, today, focus, onPick, onMove }: { month: string; today: string; focus: string | null; onPick: (k: string) => void; onMove: (n: number) => void }) {
  const days = useMemo(() => monthDays(month), [month])
  return (
    <div className="mini">
      <div className="mini-head">
        <span>{monthTitle(month)}</span>
        <button type="button" className="btn btn-sub btn-icon" aria-label="이전 달" onClick={() => onMove(-1)}>
          <ChevronLeft />
        </button>
        <button type="button" className="btn btn-sub btn-icon" aria-label="다음 달" onClick={() => onMove(1)}>
          <ChevronRight />
        </button>
      </div>
      <div className="mini-grid">
        {WEEK.map((w, i) => (
          <span key={w} className={`mini-wd${i === 0 ? ' sun' : ''}`}>
            {w}
          </span>
        ))}
        {days.map((k) => (
          <button key={k} type="button" className={`mini-day${k.slice(0, 7) !== month ? ' out' : ''}${fromKey(k).getDay() === 0 ? ' sun' : ''}${k === today ? ' today' : ''}${k === focus ? ' focus' : ''}`} aria-label={md(k)} aria-current={k === today ? 'date' : undefined} onClick={() => onPick(k)}>
            {fromKey(k).getDate()}
          </button>
        ))}
      </div>
    </div>
  )
}

type Bars = ReturnType<typeof useBarDrag>

function MonthView({ days, month, today, focus, events, bars, onNew, onOpen, onMore }: { days: string[]; month: string; today: string; focus: string | null; events: CalEvent[]; bars: Bars; onNew: (date: string, el: HTMLElement) => void; onOpen: (e: CalEvent, el: HTMLElement) => void; onMore: (date: string, el: HTMLElement) => void }) {
  const { drag } = bars
  // 옮기기는 원래 띠를 흐리게 두고 복사본이 따라오고, 늘이기·줄이기는 원래 띠를 흐리게 둔 채 미리보기 띠가 칸 단위로 늘고 줄어든다(BarDragLayer)
  const shown = events
  // 놓일 칸 — 옮기기는 옮겨질 칸 전체, 늘이기·줄이기는 잡은 끝이 놓일 칸 하나에 테두리
  const dropAt = drag?.mode === 'start' ? drag.start : drag?.end
  const drop = (k: string) => {
    if (!drag || drag.phase !== 'drag' || drag.outside) return undefined
    const hit = drag.mode === 'move' ? k >= drag.start && k <= drag.end : k === dropAt
    return hit ? (drag.blocked ? 'blocked' : drag.warn ? 'warn' : 'on') : undefined
  }
  return (
    <div className="cx-month" data-dragging={drag?.phase === 'drag' ? drag.mode : undefined}>
      <div className="cx-wnames">
        {WEEK.map((w, i) => (
          <span key={w} className={i === 0 ? 'sun' : ''}>
            {w}
          </span>
        ))}
      </div>
      {Array.from({ length: 6 }, (_, w) => {
        const wd = days.slice(w * 7, w * 7 + 7)
        const segs = layoutWeek(shown, wd)
        const hidden = Array<number>(7).fill(0)
        segs.filter((s) => s.lane >= MAX_LANES).forEach((s) => Array.from({ length: s.span }, (_, i) => hidden[s.col + i]++))
        return (
          <div className="cx-week" key={wd[0]}>
            {wd.map((k, i) => (
              <div key={k} className={`cx-cell${k.slice(0, 7) !== month ? ' out' : ''}${k === today ? ' today' : ''}${k === focus ? ' focus' : ''}`} data-drop={drop(k)} style={{ gridColumn: i + 1 }} onClick={(e) => e.target === e.currentTarget && onNew(k, e.currentTarget)} />
            ))}
            {wd.map((k, i) => (
              <button key={k} type="button" className={`cx-dn${i === 0 ? ' sun' : ''}${k === today ? ' today' : ''}${k.slice(0, 7) !== month ? ' out' : ''}`} style={{ gridColumn: i + 1 }} aria-label={`${md(k)} 일정 등록`} aria-current={k === today ? 'date' : undefined} onClick={(e) => onNew(k, e.currentTarget)}>
                <span>{fromKey(k).getDate()}</span>
              </button>
            ))}
            {segs
              .filter((s) => s.lane < MAX_LANES)
              .map((s) => (
                <BarButton key={s.ev.id} seg={s} drag={drag} landed={bars.landed === s.ev.id} onBegin={bars.begin} onOpen={(el) => !bars.eatClick() && onOpen(s.ev, el)} />
              ))}
            {hidden.map(
              (n, i) =>
                n > 0 && (
                  <button key={wd[i]} type="button" className="cx-more" style={{ gridColumn: i + 1, gridRow: MAX_LANES + 2 }} onClick={(e) => onMore(wd[i], e.currentTarget)}>
                    +{n}건
                  </button>
                ),
            )}
          </div>
        )
      })}
    </div>
  )
}

function BarButton({ seg: s, drag, landed, onBegin, onOpen }: { seg: Seg; drag: DragView | null; landed: boolean; onBegin: Bars['begin']; onOpen: (el: HTMLElement) => void }) {
  const ev = s.ev
  const half = ev.kind === 'leave' && (ev.leaveType === 'am' || ev.leaveType === 'pm')
  const mine = drag?.id === ev.id
  const flag = !!ev.milestone
  const handle = (mode: DragMode, label: string) => (
    <span className="cx-h" data-side={mode === 'start' ? 'l' : 'r'} aria-hidden onPointerDown={(e) => onBegin(e, ev, mode)} title={label} />
  )
  return (
    <button
      type="button"
      className="cx-bar"
      data-kind={ev.kind}
      data-id={ev.id}
      data-from={s.fromPrev || undefined}
      data-to={s.toNext || undefined}
      data-edit={ev.editable || undefined}
      data-ms={flag ? (ev.milestone!.done ? 'done' : 'open') : undefined}
      data-away={(mine && drag.phase !== 'done') || undefined}
      data-landed={landed || undefined}
      style={{ gridColumn: `${s.col + 1} / span ${s.span}`, gridRow: s.lane + 2 }}
      title={`${eventLine(ev)} · ${periodText(ev)}`}
      onPointerDown={(e) => onBegin(e, ev, 'move')}
      onClick={(e) => onOpen(e.currentTarget)}
    >
      {ev.editable && !half && !flag && !s.fromPrev && handle('start', '시작일 바꾸기')}
      {flag && <FlagIcon className="cx-bar-flag" />}
      <span className="cx-bar-text">{eventLine(ev)}</span>
      {ev.editable && !half && !flag && !s.toNext && handle('end', '종료일 바꾸기')}
    </button>
  )
}

function ListView({ month, today, focus, events, onOpen }: { month: string; today: string; focus: string | null; events: CalEvent[]; onOpen: (e: CalEvent, el: HTMLElement) => void }) {
  const { db } = useStore()
  const wrap = useRef<HTMLDivElement>(null)
  const from = `${month}-01`
  const to = addDays(`${shiftMonth(month, 1)}-01`, -1)
  const groups = useMemo(() => {
    const map = new Map<string, CalEvent[]>()
    for (const e of events.filter((x) => x.endDate >= from && x.startDate <= to)) {
      const k = e.startDate < from ? from : e.startDate
      map.set(k, [...(map.get(k) ?? []), e])
    }
    return [...map].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, list]) => ({ date, list: [...list].sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.userName.localeCompare(b.userName, 'ko')) }))
  }, [events, from, to])

  // 오늘(또는 고른 날)이 맨 위로 — 그날 이후 첫 묶음으로 스크롤한다
  const target = focus ?? today
  useLayoutEffect(() => {
    const scroller = wrap.current?.closest<HTMLElement>('.cx-scroll')
    const el = [...(wrap.current?.querySelectorAll<HTMLElement>('[data-day]') ?? [])].find((n) => n.dataset.day! >= target)
    if (scroller && el) scroller.scrollTop = el.offsetTop - wrap.current!.offsetTop
  }, [target, month, groups.length])

  const tag = (k: string) => (k === today ? '오늘' : k === addDays(today, 1) ? '내일' : k > today && k <= addDays(today, 6 - fromKey(today).getDay()) ? '이번 주' : '')
  if (groups.length === 0) return <State title="이 달에는 일정이 없어요" />
  return (
    <div className="cx-list" ref={wrap}>
      {groups.map((g) => (
        <section key={g.date} data-day={g.date} className={g.date < today ? 'past' : undefined}>
          <h3 className="cx-lh">
            {tag(g.date) && <span className="cx-tag">{tag(g.date)}</span>}
            {md(g.date)}
          </h3>
          {g.list.map((e) => (
            <button key={e.id} type="button" className="cx-lrow" data-ms={e.milestone ? (e.milestone.done ? 'done' : 'open') : undefined} onClick={(ev) => onOpen(e, ev.currentTarget)}>
              {e.milestone ? <FlagIcon className="kflag" /> : <i className="kdot" data-kind={e.kind} />}
              <span className="cx-l-name">{e.kind === 'project' ? kindLabel(e.kind) : e.userName}</span>
              <span className="cx-l-title">{eventLabel(e)}</span>
              <span className="cx-l-period">{periodText(e)}</span>
              <span className="cx-l-proj">{e.projectId ? projectLabel(db, e.projectId) : ''}</span>
            </button>
          ))}
        </section>
      ))}
    </div>
  )
}

interface GanttTip {
  kind: 'project' | 'flag'
  id: string
  /** 올린 자리 — 카드를 아래(위쪽 행) 또는 위(아래쪽 행)에 붙이고, 가로는 마우스 자리에 맞춘다 */
  top: number
  bottom: number
  x: number
}

const CARD_W = 300

/** 카드 위치 — 가장자리로 넘치지 않게 가로는 화면 안으로 눌러 넣고, 세로는 화면 아래쪽 행이면 위로 띄운다 */
function tipStyle(t: GanttTip): CSSProperties {
  const left = Math.min(Math.max(8, t.x - CARD_W / 2), window.innerWidth - CARD_W - 8)
  return t.bottom > window.innerHeight * 0.55 ? { position: 'fixed', left, bottom: window.innerHeight - t.top + 8, zIndex: 60 } : { position: 'fixed', left, top: t.bottom + 8, zIndex: 60 }
}

function GanttView({ month, today, projects, gantt, people, onPerson, onClear, filtered }: { month: string; today: string; projects: Project[]; gantt: { data: GanttData | null; failed: boolean; error: boolean; loading: boolean; retry: () => void }; people: string[]; onPerson: (id: string) => void; onClear: () => void; filtered: boolean }) {
  const { db } = useStore()
  const winStart = `${month}-01`
  const winEnd = addDays(`${shiftMonth(month, GANTT_MONTHS)}-01`, -1)
  const total = diffDays(winStart, winEnd) + 1
  const pct = (k: string) => (diffDays(winStart, k) / total) * 100
  const months = Array.from({ length: GANTT_MONTHS }, (_, i) => shiftMonth(month, i))

  const active = projects.filter((p) => p.status === 'active' && !p.isCommon)
  // 참여자·마일스톤 자료가 오기 전에는 거르기 여부와 상관없이 '없음'이 아니라 기다리는 중이다(실패하면 다시 시도)
  const waiting = gantt.data === null
  const shown = waiting ? [] : active.filter((p) => people.length === 0 || (gantt.data?.participants[p.id] ?? []).some((x) => people.includes(x.id)))
  // (끌어 옮긴 날짜가 있으면 그것을 먼저 보여 준다)
  // 끌어 옮긴 깃발은 서버가 답하기 전에 먼저 새 날짜에 보인다 — 새 자료가 오면 그 자료가 기준
  const [ov, setOv] = useState<{ src: GanttData | null; map: Record<string, string> }>({ src: null, map: {} })
  const ovMap = ov.src === gantt.data ? ov.map : null
  const milestones = (gantt.data?.milestones ?? []).filter((m) => shown.some((p) => p.id === m.projectId)).map((m) => (ovMap?.[m.id] ? { ...m, date: ovMap[m.id] } : m))
  const next = milestones.filter((m) => !m.done && m.date >= today).sort((a, b) => (a.date < b.date ? -1 : 1))[0]
  const late = shown.filter((p) => p.endDate && p.endDate < today).length
  const nameOf = (id: string) => projects.find((p) => p.id === id)?.shortName ?? ''
  const todayAt = today >= winStart && today <= winEnd ? pct(today) : null

  const toast = useToast()
  const snack = useSnackbar()
  // 마일스톤 입력 카드 — 빈 자리·추가 단추·깃발을 누르면 뜬다. 정보 카드(말풍선)와는 따로
  const [card, setCard] = useState<{ project: Project; ms?: Milestone; date: string; top: number; bottom: number; x: number } | null>(null)
  const heldCard = useHeld(card)
  const { mounted: cardMounted, shown: cardShown } = usePresence(!!card, 320)
  useEffect(() => {
    if (!card) return
    const down = (e: PointerEvent) => !(e.target as Element).closest?.('.ms-card, .gx-flag, .gx-add, .gx-track') && setCard(null)
    document.addEventListener('pointerdown', down, true)
    return () => document.removeEventListener('pointerdown', down, true)
  }, [card])
  const dragSwallow = useRef(false)
  const dateAt = (track: HTMLElement, x: number) => {
    const r = track.getBoundingClientRect()
    return addDays(winStart, Math.min(total - 1, Math.max(0, Math.floor(((x - r.left) / r.width) * total))))
  }
  const openCard = (c: NonNullable<typeof card>) => {
    hide()
    setCard(c)
  }

  // 정보 카드 — 마우스는 0.3초 머물면, 키보드 초점은 바로 뜬다. 벗어나면 사라진다
  const [tip, setTip] = useState<GanttTip | null>(null)
  const held = useHeld(tip)
  const { mounted, shown: tipShown } = usePresence(!!tip, 320)
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const show = (next: GanttTip, wait: number) => {
    window.clearTimeout(timer.current)
    if (card) return
    if (wait <= 0) setTip(next)
    else timer.current = window.setTimeout(() => setTip(next), wait)
  }
  const hide = () => {
    window.clearTimeout(timer.current)
    setTip(null)
  }
  const spot = (el: Element, x?: number): Omit<GanttTip, 'kind' | 'id'> => {
    const r = el.getBoundingClientRect()
    return { top: r.top, bottom: r.bottom, x: x ?? r.left + r.width / 2 }
  }

  // 카드에 넣을 내용
  const tipProject = held ? projects.find((p) => p.id === (held.kind === 'project' ? held.id : gantt.data?.milestones.find((m) => m.id === held.id)?.projectId)) : undefined
  const tipMilestone = held?.kind === 'flag' ? gantt.data?.milestones.find((m) => m.id === held.id) : undefined
  const msActions = useMilestoneActions(() => setCard(null))
  const saveMs = (c: NonNullable<typeof card>, d: MilestoneDraft) => msActions.save({ projectId: c.project.id, ms: c.ms }, d)
  const removeMs = msActions.remove

  /** 깃발을 좌우로 끌어 날짜 옮기기 — 깃발대가 포인터를 그대로 따라가고(매 프레임), 놓으면 날짜 칸 경계로 0.34초 동안 붙는다. 간트 밖에 놓으면 취소 */
  function flagDown(e: React.PointerEvent<HTMLButtonElement>, m: Milestone) {
    if (e.button !== 0 || !m.editable || e.pointerType === 'touch') return
    const el = e.currentTarget
    const track = el.closest<HTMLElement>('.gx-track')
    const box = el.closest<HTMLElement>('.gx')
    if (!track || !box) return
    const sx = e.clientX
    const tr = track.getBoundingClientRect()
    const pole0 = el.getBoundingClientRect().left + 4
    const dayOf = (x: number) => Math.min(total - 1, Math.max(0, Math.floor(((x - tr.left) / tr.width) * total)))
    let active = false
    let cancelled = false
    let outside = false
    // 포인터가 브라우저 창 밖에 있으면 간트 밖과 같은 취소 상태
    let gone = false
    let dx = 0
    let tipEl: HTMLDivElement | null = null
    const reset = () => {
      el.style.transition = ''
      el.style.transform = ''
      el.style.opacity = ''
      el.style.zIndex = ''
    }
    const stop = () => {
      window.removeEventListener('blur', onLost)
      document.removeEventListener('visibilitychange', onHide)
      document.documentElement.removeEventListener('mouseleave', onLeave)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      window.removeEventListener('keydown', onKey, true)
      tipEl?.remove()
      document.documentElement.removeAttribute('data-bar-drag')
    }
    const onMove = (ev: PointerEvent) => {
      if (active && ev.buttons === 0) {
        // 창 밖에서 버튼을 놓아 놓음 신호를 못 받았다 — 저장 없이 돌아간다
        cancelled = true
        onUp()
        return
      }
      gone = false
      if (!active) {
        if (Math.abs(ev.clientX - sx) < 5) return
        active = true
        dragSwallow.current = true
        hide()
        setCard(null)
        el.style.transition = 'none'
        el.style.zIndex = '6'
        document.documentElement.setAttribute('data-bar-drag', 'move')
        tipEl = document.createElement('div')
        tipEl.className = 'cx-dtip'
        document.body.appendChild(tipEl)
      }
      dx = ev.clientX - sx
      el.style.transform = `translateX(${dx}px)`
      const sr = box.getBoundingClientRect()
      outside = ev.clientX < sr.left || ev.clientX > sr.right || ev.clientY < sr.top || ev.clientY > sr.bottom
      el.style.opacity = outside ? '0.5' : ''
      if (tipEl) {
        tipEl.textContent = md(addDays(winStart, dayOf(pole0 + dx)))
        tipEl.style.display = outside ? 'none' : 'block'
        tipEl.style.left = `${Math.min(ev.clientX + 14, window.innerWidth - 130)}px`
        tipEl.style.top = `${Math.min(ev.clientY + 18, window.innerHeight - 40)}px`
      }
    }
    const onKey = (k: KeyboardEvent) => {
      if (k.key !== 'Escape' || !active) return
      k.preventDefault()
      k.stopImmediatePropagation()
      cancelled = true
      onUp()
    }
    const onLeave = (ev: MouseEvent) => {
      if (!active || ev.relatedTarget) return
      gone = true
      outside = true
      el.style.opacity = '0.5'
      if (tipEl) tipEl.style.display = 'none'
    }
    const onLost = () => {
      if (!active) return
      cancelled = true
      onUp()
    }
    const onHide = () => document.visibilityState !== 'hidden' || onLost()
    const onUp = () => {
      stop()
      window.setTimeout(() => (dragSwallow.current = false), 0)
      if (!active) return
      const next = addDays(winStart, dayOf(pole0 + dx))
      if (outside || gone || cancelled || next === m.date) {
        // 취소 — 원래 자리로 부드럽게
        if (reduced()) return reset()
        el.style.transition = 'transform 380ms var(--ease-out), opacity 340ms var(--ease-out)'
        el.style.transform = 'translateX(0)'
        el.style.opacity = ''
        window.setTimeout(reset, 400)
        return
      }
      const commit = async () => {
        reset()
        setOv((cur) => ({ src: gantt.data, map: { ...(cur.src === gantt.data ? cur.map : {}), [m.id]: next } }))
        try {
          await updateMilestone(m.id, { projectId: m.projectId, name: m.name, date: next, done: m.done })
          snack('마일스톤을 옮겼어요', {
            actionLabel: '되돌리기',
            onAction: async () => {
              setOv({ src: gantt.data, map: { [m.id]: m.date } })
              try {
                await updateMilestone(m.id, { projectId: m.projectId, name: m.name, date: m.date, done: m.done })
                toast('되돌렸어요')
              } catch (e) {
                setOv({ src: null, map: {} })
                toast(errorText(e), 'bad')
              }
            },
          })
        } catch (e) {
          setOv({ src: null, map: {} })
          toast(errorText(e), 'bad')
        }
      }
      if (reduced()) return void commit()
      const snapDx = tr.left + (diffDays(winStart, next) / total) * tr.width - pole0
      el.style.transition = 'transform 340ms var(--ease-out)'
      el.style.transform = `translateX(${snapDx}px)`
      window.setTimeout(() => void commit(), 350)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('blur', onLost)
    document.addEventListener('visibilitychange', onHide)
    document.documentElement.addEventListener('mouseleave', onLeave)
  }

  // 최근 보고 줄 — 이미 받아 둔 보고가 있을 때만(제출한 것의 가장 최근 주, 금주 실적 위에서 두 줄)
  const reportLines = (pid: string) => {
    const weeks = new Map(db.reports.filter((r) => r.status === 'submitted').map((r) => [r.id, r.weekId]))
    return db.items
      .filter((i) => i.projectId === pid && i.kind === 'done' && !i.parentItemId && weeks.has(i.reportId))
      .sort((a, b) => (weeks.get(b.reportId)! < weeks.get(a.reportId)! ? -1 : 1))
      .filter((i, n, all) => all.findIndex((x) => x.content === i.content) === n)
      .slice(0, 2)
      .map((i) => ({ weekId: weeks.get(i.reportId)!, text: i.content }))
  }

  return (
    <>
      <div className="cx-scroll gx">
        {gantt.error && !waiting && (
          <div className="gx-note" role="alert">
            <span>간트 자료를 새로 받지 못했어요. 지금 보이는 건 전에 받은 내용이에요</span>
            <button type="button" className="btn btn-sub btn-sm" onClick={gantt.retry}>
              다시 시도
            </button>
          </div>
        )}
        <div className="gx-row gx-headrow">
          <span />
          <div className="gx-track gx-months">
            {months.map((m) => (
              <span key={m} style={{ left: `${pct(`${m}-01`)}%` }}>
                {fromKey(`${m}-01`).getMonth() + 1}월
              </span>
            ))}
          </div>
        </div>
        {waiting ? (
          gantt.failed ? (
            <State title="간트 자료를 불러오지 못했어요" action="다시 시도" onAction={gantt.retry} />
          ) : (
            <Skeleton />
          )
        ) : shown.length === 0 ? (
          filtered ? (
            <State title="조건에 맞는 프로젝트가 없어요" action="조건 지우기" onAction={onClear} />
          ) : (
            <State title="진행 중인 프로젝트가 없어요" action="다시 불러오기" onAction={gantt.retry} />
          )
        ) : (
          shown.map((p) => {
            const people3 = gantt.data?.participants[p.id] ?? []
            const noDate = !p.startDate
            const s = p.startDate
            const e = p.endDate ?? winEnd
            const inWin = !noDate && s <= winEnd && e >= winStart
            const left = inWin ? Math.max(0, pct(s)) : 0
            const right = inWin ? Math.min(100, pct(addDays(e, 1))) : 0
            const tipId = tip?.kind === 'project' && tip.id === p.id ? 'gx-tip' : undefined
            const over = (e: React.PointerEvent<HTMLElement>) => e.pointerType === 'mouse' && show({ kind: 'project', id: p.id, ...spot(e.currentTarget.querySelector('.gx-bar, .gx-none') ?? e.currentTarget, e.clientX) }, 300)
            return (
              <div className="gx-row" key={p.id} onPointerEnter={over} onPointerLeave={hide}>
                <div className="gx-label">
                  <span className="gx-name">{projectTitle(p)}</span>
                  {people3.length > 0 && (
                    <span className="gx-people">
                      {people3.slice(0, 3).map((x) => (
                        <button key={x.id} type="button" role="checkbox" aria-checked={people.includes(x.id)} data-label={x.name} className={`fchip${people.includes(x.id) ? ' on' : ''}`} onClick={() => onPerson(x.id)}>
                          {x.name}
                        </button>
                      ))}
                      {people3.length > 3 && <em>외 {people3.length - 3}명</em>}
                    </span>
                  )}
                </div>
                <div
                  className="gx-track"
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest('.gx-flag, .gx-add')) return
                    const r = e.currentTarget.getBoundingClientRect()
                    openCard({ project: p, date: dateAt(e.currentTarget, e.clientX), top: r.top, bottom: r.bottom, x: e.clientX })
                  }}
                >
                  {months.map((m) => (
                    <i key={m} className="gx-tick" style={{ left: `${pct(`${m}-01`)}%` }} />
                  ))}
                  {noDate ? (
                    <span className="gx-none" tabIndex={0} aria-describedby={tipId} onFocus={(e) => show({ kind: 'project', id: p.id, ...spot(e.currentTarget) }, 0)} onBlur={hide}>
                      기간 미입력
                    </span>
                  ) : inWin ? (
                    <button
                      type="button"
                      className="gx-bar"
                      data-late={(!!p.endDate && p.endDate < today) || undefined}
                      data-open={!p.endDate || undefined}
                      data-cl={s < winStart || undefined}
                      data-cr={e > winEnd || undefined}
                      style={{ left: `${left}%`, width: `${right - left}%` }}
                      aria-label={`${projectTitle(p)} 정보`}
                      aria-describedby={tipId}
                      onFocus={(ev) => show({ kind: 'project', id: p.id, ...spot(ev.currentTarget) }, 0)}
                      onBlur={hide}
                    />
                  ) : (
                    <span className="gx-none" tabIndex={0} aria-describedby={tipId} onFocus={(e) => show({ kind: 'project', id: p.id, ...spot(e.currentTarget) }, 0)} onBlur={hide}>
                      표시 기간 밖
                    </span>
                  )}
                  {milestones
                    .filter((m) => m.projectId === p.id && m.date >= winStart && m.date <= winEnd)
                    .map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        className="gx-flag"
                        data-done={m.done || undefined}
                        data-edit={m.editable || undefined}
                        style={{ left: `${pct(m.date)}%` }}
                        aria-label={`마일스톤 ${m.name} ${md(m.date)}${m.done ? ' 완료' : ''}, 눌러서 ${m.editable ? '수정' : '보기'}`}
                        aria-describedby={tip?.kind === 'flag' && tip.id === m.id ? 'gx-tip' : undefined}
                        onPointerDown={(e) => flagDown(e, m)}
                        onClick={(e) => {
                          e.stopPropagation()
                          if (dragSwallow.current) return
                          const r = e.currentTarget.getBoundingClientRect()
                          openCard({ project: p, ms: m, date: m.date, top: r.top, bottom: r.bottom, x: r.left + r.width / 2 })
                        }}
                        onPointerEnter={(e) => e.pointerType === 'mouse' && (e.stopPropagation(), show({ kind: 'flag', id: m.id, ...spot(e.currentTarget) }, 150))}
                        onPointerLeave={(e) => e.pointerType === 'mouse' && show({ kind: 'project', id: p.id, ...spot(e.currentTarget.closest('.gx-track')?.querySelector('.gx-bar, .gx-none') ?? e.currentTarget, e.clientX) }, 200)}
                        onFocus={(e) => show({ kind: 'flag', id: m.id, ...spot(e.currentTarget) }, 0)}
                        onBlur={hide}
                      >
                        <FlagIcon />
                      </button>
                    ))}
                  {todayAt !== null && <i className="gx-today" style={{ left: `${todayAt}%` }} aria-hidden />}
                  <button
                    type="button"
                    className="btn btn-sub btn-sm gx-add"
                    onClick={(e) => {
                      e.stopPropagation()
                      const r = e.currentTarget.getBoundingClientRect()
                      openCard({ project: p, date: todayAt !== null ? today : winStart, top: r.top, bottom: r.bottom, x: r.left + r.width / 2 })
                    }}
                  >
                    <PlusIcon />
                    마일스톤 추가
                  </button>
                </div>
              </div>
            )
          })
        )}
      </div>
      {!waiting && (
        <>
          <div className="gx-legend" aria-label="범례">
            <span>
              <FlagIcon />
              마일스톤, 흐린 깃발은 완료<em className="lg-hint">행의 빈 자리를 눌러 추가</em>
            </span>
            <span>
              <i className="lg-today" />
              오늘
            </span>
            <span>
              <i className="lg-late" />
              기간이 지났는데 진행 중
            </span>
            <span>
              <i className="lg-open" />
              끝 미정
            </span>
          </div>
          <div className="gx-sum">
            <span>진행 중 프로젝트 {shown.length}개</span>
            <span>{next ? `다음 마일스톤 ${nameOf(next.projectId)} ${next.name} ${md(next.date)}` : '다가오는 마일스톤이 없어요'}</span>
            <span className={late ? 'warn' : undefined}>기간이 지났는데 진행 중인 프로젝트 {late}개</span>
          </div>
        </>
      )}
      {mounted &&
        held &&
        tipProject &&
        createPortal(
          held.kind === 'flag' && tipMilestone ? (
            <FlagCard id="gx-tip" milestone={tipMilestone} project={tipProject} style={{ ...tipStyle(held), width: 240 }} shown={tipShown} closing={!tip} />
          ) : (
            <ProjectCard
              id="gx-tip"
              project={tipProject}
              today={today}
              people={(gantt.data?.participants[tipProject.id] ?? []).map((x) => x.name)}
              milestones={(gantt.data?.milestones ?? []).filter((m) => m.projectId === tipProject.id).sort((a, b) => (a.date < b.date ? -1 : 1))}
              lines={reportLines(tipProject.id)}
              style={{ ...tipStyle(held), width: CARD_W }}
              shown={tipShown}
              closing={!tip}
            />
          ),
          document.body,
        )}
      {cardMounted &&
        heldCard &&
        createPortal(
          <MilestoneCard
            key={`${heldCard.project.id}:${heldCard.ms?.id ?? 'new'}:${heldCard.date}`}
            project={heldCard.project}
            milestone={heldCard.ms}
            date={heldCard.date}
            style={{ ...tipStyle({ kind: 'project', id: '', top: heldCard.top, bottom: heldCard.bottom, x: heldCard.x }), width: CARD_W }}
            shown={cardShown}
            closing={!card}
            onSave={(d) => saveMs(heldCard, d)}
            onDelete={heldCard.ms ? () => removeMs(heldCard.ms!) : undefined}
            onClose={() => setCard(null)}
          />,
          document.body,
        )}
    </>
  )
}
