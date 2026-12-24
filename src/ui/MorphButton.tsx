// 상태가 바뀌는 버튼 — 누르면 같은 자리에서 '도는 표시 → 체크'로 바뀌었다가 원래 글자로 돌아온다.
// 일은 누르는 순간 바로 하고(action), 바뀌는 모양은 결과를 알아보게 하는 짧은 표시다. action 이 false 를 내면 바뀌지 않는다.
import { useEffect, useRef, useState } from 'react'
import { Check } from './Icons'

type Phase = 'idle' | 'busy' | 'done'

interface Props {
  label: string
  doneLabel: string
  action: () => boolean | void
  className?: string
  disabled?: boolean
  busyMs?: number
  /** 이미 끝난 상태(제출함 등) — 못 누르게 두되 체크와 함께 완료로 보인다 */
  finished?: boolean
}

export function MorphButton({ label, doneLabel, action, className = 'btn btn-sub', disabled, busyMs = 450, finished }: Props) {
  const [phase, setPhase] = useState<Phase>('idle')
  const [width, setWidth] = useState<number | undefined>()
  const ref = useRef<HTMLButtonElement>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const run = () => {
    if (phase !== 'idle') return
    if (action() === false) return
    // 글자가 바뀌어도 버튼 폭이 튀지 않게 지금 폭을 붙잡는다
    setWidth(ref.current?.offsetWidth)
    setPhase('busy')
    timers.current.push(window.setTimeout(() => setPhase('done'), busyMs))
    timers.current.push(
      window.setTimeout(() => {
        setPhase('idle')
        setWidth(undefined)
      }, busyMs + 1200),
    )
  }

  if (finished && phase === 'idle') {
    return (
      <button ref={ref} className={`${className} is-done`} disabled aria-live="polite">
        <Check />
        {label}
      </button>
    )
  }

  return (
    <button ref={ref} className={`${className} morph`} data-phase={phase} disabled={disabled && phase === 'idle'} style={{ minWidth: width }} onClick={run} aria-live="polite">
      <span className="morph-label">{phase === 'done' ? doneLabel : label}</span>
      <span className="morph-icon" aria-hidden>
        <svg className="morph-spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
          <path d="M12 3a9 9 0 1 0 9 9" />
        </svg>
        {/* 보조 동작(아틀라스 384) — 체크가 주 동작이고, 조금 늦게 작은 반짝임이 퍼진다 */}
        <span className="morph-sparks">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
            <i key={a} style={{ '--a': `${a}deg` } as React.CSSProperties} />
          ))}
        </span>
        <svg className="morph-check" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12.5 10 17.5 19 7" />
        </svg>
      </span>
    </button>
  )
}
