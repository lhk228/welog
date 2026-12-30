// 시계와 달력 — 마에스트로 ClockCalendar(HeaderClock·MonthCalendar)를 위로그 토큰에 맞게 옮겼다.
// 같은 점: 오른쪽 위에 '12월 30일 (화) 오후 03:12' 를 작게 보이고 1분마다 갱신, 누르면 한 달 달력이 열리고 앞뒤 달·오늘 이동, 바깥 누르기·Esc 로 닫힘, 일요일은 위험색, 오늘 표시.
// 다른 점: 구글 캘린더·루틴은 가져오지 않았고, 위로그답게 '이번 주'를 옅은 띠로 보여 준다. 달력은 시계 자리에서 커지며 나온다.
// 일정 — 날짜 칸 아래에 종류별 점(하루)과 띠(며칠), 0.3초 머물면 말풍선, 누르면 일정 등록 창, 오른쪽 위 단추로 큰 창(ExpandedCalendar).
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { listEvents, type CalEvent } from '../api/calendar'
import { DayCard } from '../calendar/DayCard'
import { EventDialog } from '../calendar/EventDialog'
import { ExpandedCalendar } from '../calendar/ExpandedCalendar'
import { WEEK, dayEvents, dayKey, dayText, fromKey, layoutWeek, useCalendarLoad, useCalendarSession, useDimSwap, useHeld } from '../calendar/util'
import '../calendar/calendar.css'
import { CalendarIcon, ChevronDown, ChevronLeft, ChevronRight, ExpandIcon } from './Icons'
import { originOf, type Origin } from './Modal'
import { usePresence } from './Select'

const timeFmt = new Intl.DateTimeFormat('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: true })
const dateFmt = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' })

// 분이 바뀔 때마다 한 번 — 모든 시계가 타이머 하나를 같이 쓴다
function subscribeMinute(cb: () => void) {
  let t: ReturnType<typeof setTimeout>
  const tick = () => {
    cb()
    t = setTimeout(tick, 60_000 - (Date.now() % 60_000))
  }
  t = setTimeout(tick, 60_000 - (Date.now() % 60_000))
  return () => clearTimeout(t)
}
const readMinute = () => Math.floor(Date.now() / 60_000) * 60_000

export function ClockCalendar() {
  useCalendarSession()
  const now = useSyncExternalStore(subscribeMinute, readMinute, () => 0)
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const { mounted, shown } = usePresence(open, 440)
  const [pos, setPos] = useState<CSSProperties>({})
  const [dialog, setDialog] = useState<{ date: string; origin: Origin } | null>(null)
  const [big, setBig] = useState<{ origin: Origin } | null>(null)
  const text = now ? `${dateFmt.format(now)} ${timeFmt.format(now)}` : ''
  const clock = useDimSwap(text)

  // 시계 바로 아래, 오른쪽 끝을 맞춰 붙인다. 시계 가운데에서 커지는 것처럼 변형 기준점을 시계 위치로 잡는다
  useLayoutEffect(() => {
    if (!mounted) return
    const place = () => {
      const r = anchor.current?.getBoundingClientRect()
      if (!r) return
      const right = Math.max(8, window.innerWidth - r.right)
      const pw = panel.current?.offsetWidth ?? 300
      setPos({ position: 'fixed', top: r.bottom + 8, right, zIndex: 40, transformOrigin: `${Math.max(0, pw - r.width / 2)}px 0px` })
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [mounted])

  // 바깥 누르기·Esc 로 닫는다. 등록 창·말풍선·알림은 달력의 일부로 본다
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element
      if (anchor.current?.contains(t) || panel.current?.contains(t) || t.closest?.('.overlay, .sel-float, .day-card, .snackbars, .toasts')) return
      setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.querySelector('.overlay:not([aria-hidden]), .sel-float')) return
        setOpen(false)
        anchor.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onDown, true)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown, true)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!now) return null
  const today = dayKey(new Date(now))
  return (
    <>
      <button ref={anchor} type="button" className="clock-btn" aria-expanded={open} aria-haspopup="dialog" aria-label="달력 열기" onClick={() => setOpen((v) => !v)}>
        <CalendarIcon className="ic clock-ic" />
        <time className="clock-text" data-dim={clock.dim} dateTime={new Date(now).toISOString()}>
          {(() => {
            const t = clock.shown || text
            const cut = t.search(/ (오전|오후) /)
            return cut > 0 ? (
              <>
                <span className="clock-date">{t.slice(0, cut)} </span>
                {t.slice(cut + 1)}
              </>
            ) : (
              t
            )
          })()}
        </time>
        <ChevronDown className="ic clock-chev" />
      </button>
      {mounted &&
        createPortal(
          <div ref={panel} className="cal-pop" role="dialog" aria-label="달력" data-shown={shown || undefined} data-closing={!open || undefined} data-behind={dialog || undefined} style={pos}>
            <MonthCalendar
              today={today}
              panel={panel}
              onDay={(date, el) => setDialog({ date, origin: originOf(el) })}
              onExpand={() => {
                setBig({ origin: originOf(anchor.current) })
                setOpen(false)
              }}
            />
          </div>,
          document.body,
        )}
      {dialog && <EventDialog origin={dialog.origin} date={dialog.date} onClose={() => setDialog(null)} />}
      {big && <ExpandedCalendar today={today} origin={big.origin} onClose={() => setBig(null)} />}
    </>
  )
}

interface Tip {
  month: string
  date: string
  events: CalEvent[]
  style: CSSProperties
}

/** 한 달 달력 — 오늘 표시, 앞뒤 달 이동, 이번 주 옅은 띠. 일정은 날짜 칸 아래 점(하루)과 띠(며칠)로, 올리면 말풍선, 누르면 등록 창 */
function MonthCalendar({ today, panel, onDay, onExpand }: { today: string; panel: RefObject<HTMLDivElement | null>; onDay: (date: string, el: HTMLElement) => void; onExpand: () => void }) {
  const [month, setMonth] = useState(() => today.slice(0, 7))
  const first = fromKey(`${month}-01`)
  const start = new Date(first.getFullYear(), first.getMonth(), 1 - first.getDay())
  // 6주 칸 — 그달 1일이 있는 주의 일요일부터
  const days = useMemo(() => Array.from({ length: 42 }, (_, i) => dayKey(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i))), [month]) // eslint-disable-line react-hooks/exhaustive-deps
  const weekOf = (k: string) => Math.floor(days.indexOf(k) / 7)
  const thisWeek = days.includes(today) ? weekOf(today) : -1
  const move = (n: number) => setMonth(dayKey(new Date(first.getFullYear(), first.getMonth() + n, 1)).slice(0, 7))
  const title = useDimSwap(`${first.getFullYear()}년 ${first.getMonth() + 1}월`)

  const { data, failed, retry } = useCalendarLoad(`small:${days[0]}`, () => listEvents(days[0], days[41], 'team'))
  const events = useMemo(() => data ?? [], [data])
  // 며칠짜리는 주마다 한 줄 띠(맨 위 층 하나) — 나머지는 점으로
  const bands = useMemo(
    () =>
      Array.from({ length: 6 }, (_, w) =>
        layoutWeek(
          events.filter((e) => e.startDate !== e.endDate),
          days.slice(w * 7, w * 7 + 7),
        ).filter((s) => s.lane === 0),
      ),
    [events, days],
  )
  const bandOf = useMemo(() => {
    const m = new Map<string, string>()
    bands.forEach((segs, w) => segs.forEach((s) => Array.from({ length: s.span }, (_, i) => m.set(days[w * 7 + s.col + i], s.ev.id))))
    return m
  }, [bands, days])

  // 말풍선 — 칸에 0.3초 머물면 뜨고, 벗어나면 같은 시간에 사라진다. 마우스 올림이 없는 기기는 뜨지 않는다
  const [tipRaw, setTip] = useState<Tip | null>(null)
  // 달을 넘기면 떠 있던 말풍선은 사라진다
  const tip = tipRaw && tipRaw.month === month ? tipRaw : null
  const held = useHeld(tip)
  const { mounted, shown } = usePresence(!!tip, 320)
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const showTip = (el: HTMLElement, date: string, list: CalEvent[]) => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      const c = el.getBoundingClientRect()
      const p = panel.current?.getBoundingClientRect()
      const top = Math.min(Math.max(8, c.top - 6), window.innerHeight - 220)
      // 달력 바깥 왼쪽에 붙이고, 자리가 없으면 오른쪽에
      const style: CSSProperties = p && p.left < 250 ? { position: 'fixed', top, left: p.right + 8 } : { position: 'fixed', top, right: window.innerWidth - (p?.left ?? c.left) + 8 }
      setTip({ month, date, events: list, style })
    }, 300)
  }
  const hideTip = () => {
    window.clearTimeout(timer.current)
    setTip(null)
  }

  return (
    <div className="cal">
      <div className="cal-head">
        <span className="cal-title" data-dim={title.dim}>
          {title.shown}
        </span>
        <button type="button" className="btn btn-sub btn-sm" onClick={() => setMonth(today.slice(0, 7))}>
          오늘
        </button>
        <button type="button" className="btn btn-sub btn-icon" aria-label="이전 달" onClick={() => move(-1)}>
          <ChevronLeft />
        </button>
        <button type="button" className="btn btn-sub btn-icon" aria-label="다음 달" onClick={() => move(1)}>
          <ChevronRight />
        </button>
        <button type="button" className="btn btn-sub btn-icon" aria-label="크게 보기" title="크게 보기" onClick={onExpand}>
          <ExpandIcon />
        </button>
      </div>
      <div className="cal-week-names">
        {WEEK.map((w, i) => (
          <span key={w} className={i === 0 ? 'sun' : ''}>
            {w}
          </span>
        ))}
      </div>
      <div className="cal-grid" key={month} role="grid" aria-label="달력">
        {thisWeek >= 0 && <span className="cal-band" style={{ top: thisWeek * 40 }} aria-hidden />}
        {days.map((k) => {
          const d = fromKey(k)
          const out = k.slice(0, 7) !== month
          const evs = dayEvents(events, k)
          const dots = evs.filter((e) => e.id !== bandOf.get(k))
          const shownDots = dots.length > 3 ? dots.slice(0, 2) : dots
          return (
            <button
              key={k}
              type="button"
              role="gridcell"
              className={`cal-day${out ? ' out' : ''}${d.getDay() === 0 ? ' sun' : ''}${k === today ? ' today' : ''}`}
              aria-current={k === today ? 'date' : undefined}
              aria-label={`${d.getMonth() + 1}월 ${d.getDate()}일 ${WEEK[d.getDay()]}요일${evs.length ? `, 일정 ${evs.length}건` : ''}`}
              aria-describedby={evs.length ? `cal-d-${k}` : undefined}
              onClick={(e) => {
                hideTip()
                onDay(k, e.currentTarget)
              }}
              onPointerEnter={(e) => e.pointerType === 'mouse' && evs.length > 0 && showTip(e.currentTarget, k, evs)}
              onPointerLeave={hideTip}
            >
              <span className="cal-num">{d.getDate()}</span>
              {dots.length > 0 && (
                <span className="cal-dots" aria-hidden>
                  {shownDots.map((e) => (
                    <i key={e.id} className="kdot" data-kind={e.kind} />
                  ))}
                  {dots.length > 3 && <b>+</b>}
                </span>
              )}
              {evs.length > 0 && (
                <span className="sr-only" id={`cal-d-${k}`}>
                  {dayText(k, evs)}
                </span>
              )}
            </button>
          )
        })}
        <div className="cal-marks" data-ready={!!data} aria-hidden>
          {bands.map((segs, w) =>
            segs.map((s) => (
              <span
                key={`${w}-${s.ev.id}`}
                className="cal-strip"
                data-kind={s.ev.kind}
                data-start={!s.fromPrev || undefined}
                data-end={!s.toNext || undefined}
                style={{ top: w * 40 + 34, left: `calc(${s.col} * 100% / 7 + ${s.fromPrev ? 0 : 3}px)`, width: `calc(${s.span} * 100% / 7 - ${(s.fromPrev ? 0 : 3) + (s.toNext ? 0 : 3)}px)` }}
              />
            )),
          )}
        </div>
      </div>
      {failed && (
        <div className="cal-fail" role="alert">
          <span>일정을 불러오지 못했어요</span>
          <button type="button" className="btn btn-sub btn-sm" onClick={retry}>
            다시 시도
          </button>
        </div>
      )}
      {mounted && held && createPortal(<DayCard date={held.date} events={held.events} style={{ ...held.style, zIndex: 41 }} shown={shown} closing={!tip} />, document.body)}
    </div>
  )
}
