// 끌기 중에 따라다니는 것들 — 떠 있는 복사본(옮기기)과 바뀔 날짜 작은 글자. 위치는 포인터를 따라 직접 바꾸므로 훅이 ref 를 쥔다.
import { useEffect, type CSSProperties, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import type { CalEvent } from '../api/calendar'
import type { DragView } from './useBarDrag'
import { eventLine, md } from './util'

const dateText = (a: string, b: string) => (a === b ? md(a) : `${md(a)}~${md(b)}`)

export function BarDragLayer({ drag, ghost, tip, pieces }: { drag: DragView | null; ghost: RefObject<HTMLDivElement | null>; tip: RefObject<HTMLDivElement | null>; pieces: ((el: HTMLDivElement | null) => void)[] }) {
  if (!drag) return null
  return createPortal(
    <>
      {drag.mode === 'move' ? <Ghost elRef={ghost} ev={drag.ev} rect={drag.rect} phase={drag.phase} blocked={drag.blocked} outside={drag.outside} /> : <Preview drag={drag} pieces={pieces} />}
      {drag.phase === 'drag' && !drag.outside && (
        <div ref={tip} className="cx-dtip" data-blocked={drag.blocked || undefined} role="status">
          {dateText(drag.start, drag.end)}
          {drag.blocked && ' · 휴가가 겹쳐요'}
          {drag.warn && ' · 외근과 겹쳐요'}
        </div>
      )}
    </>,
    document.body,
  )
}

/** 포인터를 따라오다가, 막히면 transform 을 0 으로 돌려 원래 자리로 날아 돌아간다 */
function Ghost({ elRef, ev, rect, phase, blocked, outside }: { elRef: RefObject<HTMLDivElement | null>; ev: CalEvent; rect: DOMRect; phase: DragView['phase']; blocked: boolean; outside: boolean }) {
  useEffect(() => {
    if (phase === 'return' && elRef.current) elRef.current.style.transform = 'translate(0px, 0px)'
  }, [phase, elRef])
  const style: CSSProperties = { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
  return (
    <div ref={elRef} className="cx-ghost" data-kind={ev.kind} data-return={phase === 'return' || undefined} data-blocked={blocked || undefined} data-outside={(outside && phase === 'drag') || undefined} style={style} aria-hidden>
      {eventLine(ev)}
    </div>
  )
}

/** 끝을 잡아 늘이고 줄이는 동안의 미리보기 띠 — 여섯 주 줄마다 조각 하나를 만들어 두고, 자리·크기는 훅이 포인터를 따라 매 프레임 직접 쓴다.
 *  잡은 끝은 포인터 가로 위치 그대로(연속), 놓으면 0.34초 동안 날짜 칸 경계로 붙고, 막히면 원래 길이로 돌아간다. 실제 띠는 제자리에서 흐리게만 둔다 */
function Preview({ drag, pieces }: { drag: DragView; pieces: ((el: HTMLDivElement | null) => void)[] }) {
  return (
    <>
      {pieces.map((ref, w) => (
        <div
          key={w}
          ref={ref}
          className="cx-prev"
          data-kind={drag.ev.kind}
          data-blocked={drag.blocked || undefined}
          data-warn={drag.warn || undefined}
          data-outside={(drag.outside && drag.phase === 'drag') || undefined}
          data-return={drag.phase === 'return' || undefined}
          data-settle={drag.phase === 'settle' || drag.phase === 'done' || undefined}
          aria-hidden
        >
          {eventLine(drag.ev)}
        </div>
      ))}
    </>
  )
}
