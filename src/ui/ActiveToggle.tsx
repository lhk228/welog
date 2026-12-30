// 활성/비활성 토글 단추 — 지금 상태를 이름으로 보여 주고, 누르면 반대 상태로 바뀐다.
// 마우스를 올리거나 키보드 초점이 오면 '누르면 이렇게 된다'를 미리 보여 준다: 아이콘이 체크↔일시 정지로 모양이 변하고 글자가 '비활성화'·'활성화'로 바뀐다(면 색은 그대로, 한 단계 진해지기만).
// 누르면: 새 상태의 면(민트 또는 화이트)이 누른 자리에서 원으로 번지고, 아이콘은 미리보기로 바뀐 채 유지되며, 글자는 새 상태 이름으로 흐렸다 바뀐다.
// 서버에 저장하는 동안은 아이콘 자리에 돌기 표시를 보이고, 실패하면 원래 상태로 되돌린다. 폭은 네 글자 중 가장 긴 쪽으로 고정된다.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'

interface Props {
  active: boolean
  /** 서버에 저장한다. 실패하면 던진다 — 던지면 원래 상태로 돌아간다 */
  onSet: (next: boolean) => Promise<void>
  /** 못 바꾸는 이유 — 있으면 진짜 비활성(회색)으로 두고 마우스를 올리면 알려 준다 */
  lockedReason?: string
  'aria-label': string
  /** 상태 이름 — 기본은 활성/비활성(구성원). 프로젝트는 진행 중/종료처럼 바꿔 쓴다 */
  labels?: Toggle
}

export interface Toggle {
  /** 켜진 상태 이름 */
  on: string
  /** 꺼진 상태 이름 */
  off: string
  /** 올렸을 때(켜진 상태에서) — 누르면 꺼진다는 미리 보기 */
  toOff: string
  /** 올렸을 때(꺼진 상태에서) — 누르면 켜진다는 미리 보기 */
  toOn: string
}

type Icon = 'check' | 'pause'
const MEMBER_LABELS: Toggle = { on: '활성', off: '비활성', toOff: '비활성화', toOn: '활성화' }

/** 체크와 일시 정지는 같은 모양의 선 둘(M L M L)이라 CSS 로 부드럽게 변형된다 */
function Glyph({ icon }: { icon: Icon }) {
  return (
    <svg className="atg-glyph" data-icon={icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path pathLength={1} />
    </svg>
  )
}

function Layer({ icon, label, busy }: { icon: Icon; label: string; busy: boolean }) {
  return (
    <>
      <span className="atg-ic" aria-hidden>
        <Glyph icon={icon} />
        <span className="atg-sparks">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
            <i key={a} style={{ '--a': `${a}deg` } as CSSProperties} />
          ))}
        </span>
        <svg className="atg-spin" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" data-show={busy}>
          <path d="M12 3a9 9 0 1 0 9 9" />
        </svg>
      </span>
      <span className="atg-label">{label}</span>
    </>
  )
}

export function ActiveToggle({ active, onSet, lockedReason, labels = MEMBER_LABELS, ...rest }: Props) {
  const LABELS = [labels.on, labels.off, labels.toOn, labels.toOff]
  const [view, setView] = useState(active)
  const [busy, setBusy] = useState(false)
  // 저장이 끝나면 잠깐 '완료' 모양(체크가 그려지고 불꽃이 퍼짐)을 거쳐 새 상태 모양으로 돌아온다 — 디자인시스템 상태 바뀜 단추와 같은 방식
  const [done, setDone] = useState(false)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const [fx, setFx] = useState(false)
  // 올림·초점 미리보기. 누른 뒤에는 포인터를 뗄 때까지 미리보기를 쉰다(방금 바뀐 모양을 그대로 보이게)
  const [hover, setHover] = useState(false)
  const [rested, setRested] = useState(false)
  // 바깥 값을 따라간다. 저장 중에는 낙관적으로 바꾼 모양을 지키고, 저장이 끝난 뒤에는 바깥 값이 이미 새 값이어야 한다(부모가 저장 성공 즉시 바꿔 준다)
  useEffect(() => {
    if (!busy) setView(active)
  }, [active, busy])

  const locked = !!lockedReason
  const preview = hover && !rested && !busy && !done && !locked
  const icon: Icon = locked || done ? 'check' : preview ? (view ? 'pause' : 'check') : view ? 'check' : 'pause'
  const targetLabel = locked ? labels.on : preview ? (view ? labels.toOff : labels.toOn) : view ? labels.on : labels.off

  // 글자는 0.35까지 흐려졌다가 바뀌어 다시 올라온다(교차 페이드·빈 순간 없음). 움직임 줄이기면 바로 바뀐다
  const [shownLabel, setShownLabel] = useState(targetLabel)
  const [dim, setDim] = useState(false)
  const timer = useRef(0)
  const measure = useRef<HTMLSpanElement>(null)
  const [lw, setLw] = useState<number | null>(null)
  useLayoutEffect(() => {
    if (measure.current) setLw(measure.current.offsetWidth)
  }, [shownLabel])
  useEffect(() => {
    if (targetLabel === shownLabel) return
    window.clearTimeout(timer.current)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShownLabel(targetLabel)
      return
    }
    setDim(true)
    timer.current = window.setTimeout(() => {
      setShownLabel(targetLabel)
      setDim(false)
    }, 170)
  }, [targetLabel, shownLabel])
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const run = async () => {
    if (busy || locked) return
    const next = !view
    setFx(true)
    setView(next)
    setBusy(true)
    setRested(true)
    const started = Date.now()
    try {
      await onSet(next)
    } catch {
      setView(!next)
      setBusy(false)
      return
    }
    // 금방 끝나도 돌기 표시가 깜빡이지 않게 450ms 는 채운다
    await new Promise((r) => setTimeout(r, Math.max(0, 450 - (Date.now() - started))))
    setBusy(false)
    setDone(true)
    timers.current.push(window.setTimeout(() => setDone(false), 1200))
  }

  const on = locked ? true : view
  return (
    <span title={lockedReason}>
      <button
        type="button"
        className="btn btn-sm atg"
        data-on={on}
        data-busy={busy}
        data-phase={busy ? 'busy' : done ? 'done' : 'idle'}
        data-fx={fx}
        data-pv={preview}
        data-dim={dim}
        style={lw === null ? undefined : ({ '--lw': `${lw}px` } as CSSProperties)}
        disabled={locked}
        aria-label={`${rest['aria-label']}, 지금 ${view ? labels.on : labels.off}`}
        aria-pressed={view}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => (setHover(false), setRested(false))}
        onFocus={(e) => e.currentTarget.matches(':focus-visible') && setHover(true)}
        onBlur={() => (setHover(false), setRested(false))}
        onClick={(e) => {
          // 줄 전체가 수정 창을 여는 누름 영역이라, 토글은 줄로 번지지 않게 한다
          e.stopPropagation()
          void run()
        }}
        onKeyDown={(e) => e.stopPropagation()}
      >
        {/* 크기 층 — 아이콘 자리와 네 글자 중 가장 긴 글자로 단추 폭을 고정한다(숫자로 박지 않음). 보이지 않는다 */}
        <span className="atg-sizer" aria-hidden>
          <span className="atg-ic" />
          <span className="atg-label">
            {LABELS.map((t) => (
              <span key={t}>{t}</span>
            ))}
          </span>
        </span>
        {/* 글자 폭 재기 — 지금 글자의 폭을 --lw 로 넘겨, 글자가 바뀌어도 아이콘+글자 묶음의 가운데가 튀지 않고 부드럽게 옮겨 가게 한다 */}
        <span className="atg-measure" ref={measure} aria-hidden>
          {shownLabel}
        </span>
        {/* 바탕 층 — 화이트 면에 흐린 글자(비활성 모양). 잠긴 단추는 회색으로 둔다 */}
        <span className="atg-base">
          <Layer icon={icon} label={shownLabel} busy={busy && !view} />
        </span>
        {/* 새 상태 층 — 민트 면에 흰 글자(활성 모양). 누른 자리에서 원으로 번진다 */}
        {!locked && (
          <span className="atg-new" aria-hidden>
            <Layer icon={icon} label={shownLabel} busy={busy && view} />
          </span>
        )}
      </button>
    </span>
  )
}
