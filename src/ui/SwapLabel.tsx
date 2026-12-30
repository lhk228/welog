// 글자가 바뀌어도 버튼 크기가 변하지 않는 글자 자리 — 후보 글자를 모두 같은 칸에 겹쳐 두고(안 보이는 것은 숨김) 가장 긴 쪽이 폭을 정한다.
// 숫자로 폭을 박지 않아 글꼴이 바뀌어도 맞는다. 바뀔 때는 글자 층만 0.35까지 흐려졌다가 글자를 바꾸고 다시 올라온다(교차 페이드·빈 순간 없음).
// 움직임 줄이기 설정이면 바로 바꾼다
import { useEffect, useRef, useState, type ReactNode } from 'react'

const HALF_MS = 190

interface Props<K extends string> {
  value: K
  labels: Record<K, ReactNode>
}

export function SwapLabel<K extends string>({ value, labels }: Props<K>) {
  const [shown, setShown] = useState<K>(value)
  const [dim, setDim] = useState(false)
  const timer = useRef(0)

  useEffect(() => {
    if (value === shown) return
    window.clearTimeout(timer.current)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(value)
      return
    }
    setDim(true)
    timer.current = window.setTimeout(() => {
      setShown(value)
      setDim(false)
    }, HALF_MS)
  }, [value, shown])
  useEffect(() => () => window.clearTimeout(timer.current), [])

  return (
    <span className="swap-label" data-dim={dim}>
      {(Object.keys(labels) as K[]).map((k) => (
        <span key={k} className="swap-item" data-on={k === shown} aria-hidden={k !== shown}>
          {labels[k]}
        </span>
      ))}
    </span>
  )
}
