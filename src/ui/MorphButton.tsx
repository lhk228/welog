// 상태가 바뀌는 버튼 — 누르면 같은 자리에서 '도는 표시 → 체크'로 바뀌었다가 원래 글자로 돌아온다.
// 일은 누르는 순간 바로 하고(action), 서버에 다녀오는 일이면 끝날 때까지 도는 표시를 둔다. action 이 false 를 내면 원래대로 돌아온다.
import { useEffect, useRef, useState } from 'react'
import { Check } from './Icons'

type Phase = 'idle' | 'busy' | 'done'

interface Props {
  label: string
  doneLabel: string
  action: () => boolean | void | Promise<boolean | void>
  className?: string
  disabled?: boolean
  busyMs?: number
  /** 이미 끝난 상태(제출함 등) — 못 누르게 두되 체크와 함께 완료로 보인다 */
  finished?: boolean
}

export function MorphButton({ label, doneLabel, action, className = 'btn btn-sub', disabled, busyMs = 450, finished }: Props) {
  const [phase, setPhase] = useState<Phase>('idle')
  const ref = useRef<HTMLButtonElement>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const run = async () => {
    if (phase !== 'idle') return
    const result = action()
    if (result === false) return
    const started = Date.now()
    setPhase('busy')
    if (result instanceof Promise && (await result) === false) {
      setPhase('idle')
      return
    }
    // 금방 끝나도 도는 표시가 깜빡이지 않게 busyMs 는 채운다
    const rest = Math.max(0, busyMs - (Date.now() - started))
    timers.current.push(window.setTimeout(() => setPhase('done'), rest))
    timers.current.push(
      window.setTimeout(() => {
        setPhase('idle')
      }, rest + 1200),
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
    <button ref={ref} className={`${className} morph`} data-phase={phase} disabled={disabled && phase === 'idle'} onClick={run} aria-live="polite">
      {/* 두 글자와 완료 글자 자리(체크 20px 포함)를 겹쳐 두어 가장 긴 쪽이 폭을 정한다 — 글자가 바뀌어도 버튼 크기가 그대로다 */}
      <span className="morph-label">
        <span data-on={phase !== 'done'}>{label}</span>
        <span data-on={phase === 'done'} data-done="true">
          {doneLabel}
        </span>
        <span className="morph-reserve" aria-hidden>
          {doneLabel}
        </span>
      </span>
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
