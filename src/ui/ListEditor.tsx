// 목록을 쓰는 입력 칸. 줄마다 한 칸이고, 마크다운처럼 쓴다.
// 줄 맨 앞 '- ' → 목록 항목 · 엔터 → 같은 깊이 새 항목(빈 항목에서 엔터는 목록 끝내기)
// 탭 → 한 단계 안쪽 · 시프트+탭 → 한 단계 바깥 · 줄 맨 앞 백스페이스 → 한 단계 바깥, 목록이 아니면 윗줄과 합치기
import { useLayoutEffect, useRef } from 'react'
import { MAX_LEVEL, parseText, serialize, type Line } from '../listText'
import { withArrows } from '../arrows'

interface Props {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  readOnly?: boolean
  minLines?: number
  'aria-label'?: string
}

export function ListEditor({ value, onChange, placeholder, readOnly, minLines = 3, 'aria-label': ariaLabel }: Props) {
  const lines = parseText(value)
  const box = useRef<HTMLDivElement>(null)
  const focusReq = useRef<{ index: number; caret: number } | null>(null)

  // 줄 높이를 글에 맞추고, 구조가 바뀐 뒤 고른 줄로 커서를 옮긴다
  useLayoutEffect(() => {
    const areas = box.current?.querySelectorAll<HTMLTextAreaElement>('textarea') ?? []
    areas.forEach((a) => {
      a.style.height = '0px'
      a.style.height = `${a.scrollHeight}px`
    })
    const req = focusReq.current
    if (req) {
      focusReq.current = null
      const a = areas[req.index]
      if (a) {
        a.focus()
        a.setSelectionRange(req.caret, req.caret)
      }
    }
  })

  const commit = (next: Line[], focus?: { index: number; caret: number }) => {
    if (focus) focusReq.current = focus
    onChange(serialize(next))
  }

  const setLine = (i: number, patch: Partial<Line>) => lines.map((l, j) => (j === i ? { ...l, ...patch } : l))

  const onText = (i: number, raw: string, rawCaret: number) => {
    const l = lines[i]
    // '->' 는 화살표 기호로
    const { text, caret } = withArrows(raw, rawCaret)
    // '- ' 로 시작하면 목록 항목으로 바꾼다 (목록 안에서도 '- '를 또 치면 그대로 둔다)
    if (l.level < 0 && /^[-*]\s/.test(text)) {
      commit(setLine(i, { level: 0, text: text.slice(2) }), { index: i, caret: 0 })
      return
    }
    // 여러 줄 붙여넣기는 줄마다 나눈다
    if (text.includes('\n')) {
      const pasted = parseText(text)
      const next = [...lines.slice(0, i), ...pasted.map((p, k) => (k === 0 && l.level >= 0 && p.level < 0 ? { ...p, level: l.level } : p)), ...lines.slice(i + 1)]
      commit(next, { index: i + pasted.length - 1, caret: pasted[pasted.length - 1].text.length })
      return
    }
    commit(setLine(i, { text }), text !== raw ? { index: i, caret } : undefined)
  }

  const onKeyDown = (i: number, e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return
    const l = lines[i]
    const a = e.currentTarget
    const atStart = a.selectionStart === 0 && a.selectionEnd === 0

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (l.level >= 0 && !l.text.trim()) {
        // 빈 항목에서 엔터 — 안쪽이면 한 단계 바깥, 맨 바깥이면 목록을 끝내고 일반 줄로
        commit(setLine(i, { level: l.level > 0 ? l.level - 1 : -1 }), { index: i, caret: 0 })
        return
      }
      const before = l.text.slice(0, a.selectionStart)
      const after = l.text.slice(a.selectionEnd)
      const next = [...lines.slice(0, i), { ...l, text: before }, { level: l.level, text: after }, ...lines.slice(i + 1)]
      commit(next, { index: i + 1, caret: 0 })
      return
    }

    if (e.key === 'Tab') {
      // 탭은 칸 밖으로 나가지 않게 늘 막는다
      e.preventDefault()
      const caret = a.selectionStart
      if (e.shiftKey) {
        if (l.level >= 0) commit(setLine(i, { level: l.level - 1 }), { index: i, caret })
        return
      }
      if (l.level < 0) return
      // 바로 위 줄보다 두 단계 이상 들어가지 않게
      const prev = lines[i - 1]
      const cap = prev && prev.level >= 0 ? Math.min(MAX_LEVEL, prev.level + 1) : 0
      if (l.level < cap) commit(setLine(i, { level: l.level + 1 }), { index: i, caret })
      return
    }

    if (e.key === 'Backspace' && atStart) {
      if (l.level >= 0) {
        e.preventDefault()
        commit(setLine(i, { level: l.level - 1 }), { index: i, caret: 0 })
      } else if (i > 0) {
        e.preventDefault()
        const prev = lines[i - 1]
        const next = [...lines.slice(0, i - 1), { ...prev, text: prev.text + l.text }, ...lines.slice(i + 1)]
        commit(next, { index: i - 1, caret: prev.text.length })
      }
      return
    }

    // 위아래 화살표는 줄 끝에 닿으면 옆 줄로
    const jump = (index: number, caret: number) => {
      const t = box.current?.querySelectorAll('textarea')[index]
      t?.focus()
      t?.setSelectionRange(caret, caret)
    }
    if (e.key === 'ArrowUp' && a.selectionStart === 0 && i > 0) {
      e.preventDefault()
      jump(i - 1, lines[i - 1].text.length)
    } else if (e.key === 'ArrowDown' && a.selectionEnd === l.text.length && i < lines.length - 1) {
      e.preventDefault()
      jump(i + 1, 0)
    }
  }

  const empty = lines.length === 1 && !lines[0].text && lines[0].level < 0

  return (
    <div
      ref={box}
      className={`list-editor${readOnly ? ' readonly' : ''}`}
      role="group"
      aria-label={ariaLabel}
      style={{ minHeight: `${minLines * 1.6 + 1.2}em` }}
      onMouseDown={(e) => {
        // 빈 아래쪽을 눌러도 마지막 줄로
        if (e.target === e.currentTarget && !readOnly) {
          e.preventDefault()
          const areas = box.current?.querySelectorAll('textarea')
          areas?.[areas.length - 1]?.focus()
        }
      }}
    >
      {lines.map((l, i) => (
        <div key={i} className="le-line" data-level={l.level}>
          {l.level >= 0 && <span className="le-bullet" aria-hidden />}
          <textarea
            rows={1}
            className="le-input"
            value={l.text}
            readOnly={readOnly}
            aria-label={`${ariaLabel ?? ''} ${i + 1}번째 줄${l.level >= 0 ? `, 목록 ${l.level + 1}단계` : ''}`}
            placeholder={empty && i === 0 ? placeholder : undefined}
            onChange={(e) => onText(i, e.target.value, e.target.selectionStart)}
            onKeyDown={(e) => onKeyDown(i, e)}
          />
        </div>
      ))}
    </div>
  )
}
