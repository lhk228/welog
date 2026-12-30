// 날짜 하나의 일정 목록을 보여 주는 떠 있는 유리 카드 — 작은 달력의 말풍선(올림 전용)과 월 보기의 '+N건' 목록(누를 수 있음)이 함께 쓴다.
import { forwardRef, type CSSProperties } from 'react'
import type { CalEvent } from '../api/calendar'
import { FlagIcon } from '../ui/Icons'
import { dayTitle, eventLabel, kindLabel, periodText } from './util'

interface Props {
  date: string
  events: CalEvent[]
  /** 줄을 눌러 열 수 있는지 — 말풍선은 아니다 */
  onPick?: (e: CalEvent, el: HTMLElement) => void
  /** 보여 줄 최대 줄 수 — 넘치면 '외 N건' */
  max?: number
  style?: CSSProperties
  shown?: boolean
  closing?: boolean
  id?: string
}

export const DayCard = forwardRef<HTMLDivElement, Props>(function DayCard({ date, events, onPick, max = 5, style, shown, closing, id }, ref) {
  const list = events.slice(0, max)
  const rest = events.length - list.length
  return (
    <div ref={ref} id={id} className={`day-card${onPick ? ' live' : ''}`} role={onPick ? 'dialog' : 'tooltip'} aria-label={`${dayTitle(date)} 일정`} data-shown={shown || undefined} data-closing={closing || undefined} style={style}>
      <div className="day-card-head">{dayTitle(date)}</div>
      {list.map((e) => {
        const body = (
          <>
            {e.milestone ? <FlagIcon className="kflag" /> : <i className="kdot" data-kind={e.kind} />}
            <span className="dc-name">{e.kind === 'project' ? kindLabel(e.kind) : e.userName}</span>
            <span className="dc-title">{eventLabel(e)}</span>
            {e.startDate !== e.endDate || !e.allDay ? <span className="dc-period">{periodText(e).replace(/\(.\)/g, '')}</span> : null}
          </>
        )
        return onPick ? (
          <button key={e.id} type="button" className="dc-row" data-ms={e.milestone ? (e.milestone.done ? 'done' : 'open') : undefined} onClick={(ev) => onPick(e, ev.currentTarget)}>
            {body}
          </button>
        ) : (
          <div key={e.id} className="dc-row" data-ms={e.milestone ? (e.milestone.done ? 'done' : 'open') : undefined}>
            {body}
          </div>
        )
      })}
      {rest > 0 && <div className="dc-more">외 {rest}건</div>}
    </div>
  )
})

