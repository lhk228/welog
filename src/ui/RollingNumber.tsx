// 숫자 굴러가기 — 자리마다 0~9 줄을 세로로 세워 두고, 값이 바뀌면 그 자리까지 굴려 올린다.
// 오른쪽 자리부터 조금씩 늦게(45ms) 출발해 슬롯처럼 보인다. 처음 나타날 때는 0에서 굴러 올라온다.
import { useEffect, useState } from 'react'

export function RollingNumber({ value, className = '' }: { value: number; className?: string }) {
  const text = String(Math.max(0, Math.round(value)))
  // 처음 그릴 땐 0으로 깔았다가 다음 프레임에 실제 값으로 — 들어올 때도 굴러간다
  const [shown, setShown] = useState(() => text.replace(/\d/g, '0'))
  useEffect(() => {
    const raf = requestAnimationFrame(() => setShown(text))
    return () => cancelAnimationFrame(raf)
  }, [text])

  const digits = shown.padStart(text.length, '0').slice(-text.length).split('')
  return (
    <span className={`roll ${className}`}>
      <span className="sr-only">{text}</span>
      {digits.map((d, i) => (
        <span key={digits.length - i} className="roll-col" aria-hidden>
          <span className="roll-strip" style={{ transform: `translateY(-${Number(d) * 10}%)`, transitionDelay: `${(digits.length - 1 - i) * 45}ms` }}>
            {Array.from({ length: 10 }, (_, n) => (
              <span key={n}>{n}</span>
            ))}
          </span>
        </span>
      ))}
    </span>
  )
}
