// 보고 작성 화면 위쪽 '이번 주 내 일정' 줄 — 휴가·외근을 칩으로 보여 주고, 줄 끝의 '기타에 넣기'를 눌러야 기타 칸에 한 줄이 들어간다.
// 칩은 일정 정보만 담는다. 일정이 하나면 그 일정을 바로 넣고, 여럿이면 칩을 눌러 고른 것들을 한 번에 넣는다.
// 주차를 옮겨도 줄의 자리(높이)는 그대로다: 불러오는 동안은 같은 높이의 자리표시, 일정이 없으면 같은 높이의 짧은 문구를 두고,
// 내용이 바뀔 때는 글자 층만 0.35까지 흐려졌다가 바꾸고 다시 올라온다(교차 페이드·빈 순간 없음). 움직임 줄이기 설정이면 바로 바꾼다.
import { useEffect, useMemo, useState } from 'react'
import { getWeekEvents, type CalEvent } from '../api/calendar'
import { currentWeekId } from '../week'
import { etcLine, useCalendarLoad, useCalendarSession } from '../calendar/util'

const HALF_MS = 350

type View = { kind: 'loading' } | { kind: 'failed' } | { kind: 'empty' } | { kind: 'chips'; events: CalEvent[] }

/** 보여 줄 내용이 바뀌면 글자 층만 흐려졌다가 바꾼다. 움직임 줄이기 설정이면 바로 바꾼다 */
function useSettled(next: View) {
  const [shown, setShown] = useState(next)
  const [seen, setSeen] = useState(next)
  const [dim, setDim] = useState(false)
  if (seen !== next) {
    setSeen(next)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setShown(next)
    else setDim(true)
  }
  useEffect(() => {
    if (!dim) return
    const id = window.setTimeout(() => {
      setShown(next)
      setDim(false)
    }, HALF_MS)
    return () => window.clearTimeout(id)
  }, [dim, next])
  return { shown, dim }
}

export function WeekEvents({ weekId, onInsert }: { weekId: string; onInsert: (events: CalEvent[]) => void }) {
  useCalendarSession()
  const { data, failed, retry } = useCalendarLoad(`week:${weekId}`, () => getWeekEvents(weekId))
  const next = useMemo<View>(() => (failed ? { kind: 'failed' } : !data ? { kind: 'loading' } : data.length ? { kind: 'chips', events: data } : { kind: 'empty' }), [data, failed])
  const { shown, dim } = useSettled(next)
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const toggle = (id: string) =>
    setPicked((cur) => {
      const n = new Set(cur)
      if (!n.delete(id)) n.add(id)
      return n
    })
  const label = `${weekId === currentWeekId() ? '이번' : '이'} 주 내 일정`

  return (
    <div className="wk wk-fixed" role="group" aria-label={label} aria-busy={shown.kind === 'loading'}>
      <div className="wk-layer" data-dim={dim}>
        <span className="wk-label">{label}</span>
        {shown.kind === 'loading' && <i className="wk-skel" aria-hidden />}
        {shown.kind === 'empty' && <span className="wk-none">등록한 일정이 없어요</span>}
        {shown.kind === 'failed' && (
          <>
            <span className="wk-none">일정을 불러오지 못했어요</span>
            <button type="button" className="btn btn-sub btn-sm" onClick={retry}>
              다시 시도
            </button>
          </>
        )}
        {shown.kind === 'chips' && <Chips events={shown.events} picked={picked} onToggle={toggle} onInsert={(list) => (onInsert(list), setPicked(new Set()))} />}
      </div>
    </div>
  )
}

function Chips({ events, picked, onToggle, onInsert }: { events: CalEvent[]; picked: ReadonlySet<string>; onToggle: (id: string) => void; onInsert: (events: CalEvent[]) => void }) {
  const many = events.length > 1
  const chosen = events.filter((e) => picked.has(e.id))
  return (
    <>
      {events.map((e) => {
        const body = (
          <>
            <i className="kdot" data-kind={e.kind} />
            <span>{etcLine(e)}</span>
          </>
        )
        return many ? (
          <button key={e.id} type="button" className="wk-chip wk-pick" aria-pressed={picked.has(e.id)} onClick={() => onToggle(e.id)}>
            {body}
          </button>
        ) : (
          <span key={e.id} className="wk-chip">
            {body}
          </span>
        )
      })}
      {many && !chosen.length && <span className="wk-none">넣을 일정을 눌러 골라 주세요</span>}
      <i className="wk-link" aria-hidden data-off={(many && !chosen.length) || undefined} />
      <button type="button" className="btn btn-main wk-put" disabled={many && !chosen.length} onClick={() => onInsert(many ? chosen : events)}>
        기타에 넣기
      </button>
    </>
  )
}
