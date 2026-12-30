// 목록을 쓰는 입력 칸. 줄마다 한 칸이고, 마크다운처럼 쓴다.
// 줄 맨 앞 '- ' → 목록 항목 · 엔터 → 같은 깊이 새 항목(빈 항목에서 엔터는 목록 끝내기)
// 탭 → 목록 항목이면 한 단계 안쪽(더 못 들어가거나 목록이 아니면 다음 칸으로) · 시프트+탭 → 목록 항목이면 한 단계 바깥, 아니면 이전 칸으로 · 줄 맨 앞 백스페이스 → 한 단계 바깥, 목록이 아니면 윗줄과 합치기
// ⌘A(Ctrl+A) → 칸 전체 선택. 줄마다 칸이 나뉘어 있어 잠깐 한 칸짜리 글('- 항목' 꼴)로 바꿔 모두 고른다.
//   복사·잘라내기·삭제·붙여넣기·입력은 브라우저 기본대로 하고, 선택이 풀리거나 칸을 벗어나면 다시 목록으로 읽어 들인다
import { useLayoutEffect, useRef, useState } from 'react'
import { MAX_LEVEL, parseText, serialize, type Line } from '../listText'
import { withArrows } from '../arrows'

interface Props {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  readOnly?: boolean
  minLines?: number
  'aria-label'?: string
  className?: string
  /** 칸 밖으로 탭이 넘어갈 때 어디로 갈지 — 칸 요소를 주면 거기로, null 이면 그 자리에 머물고, undefined 면 기본(앞뒤 칸) */
  tabOut?: (dir: 1 | -1, from: HTMLElement) => HTMLElement | null | undefined
}

const TABBABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** 이 목록 칸 밖의 앞뒤 칸으로 초점을 옮긴다. 줄마다 칸이 나뉘어 있어 기본 탭으로는 칸 안의 다음 줄로 가기 때문이다. 옮겼으면 true */
function focusOutside(box: HTMLElement | null, dir: 1 | -1) {
  if (!box) return false
  const all = [...document.querySelectorAll<HTMLElement>(TABBABLE)].filter((el) => !box.contains(el) && el.getClientRects().length > 0 && el.tabIndex >= 0 && !el.closest('[inert], [aria-hidden="true"]'))
  const target = dir === 1 ? all.find((el) => box.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) : [...all].reverse().find((el) => box.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING)
  if (!target) return false
  target.focus({ preventScroll: true })
  // 칸이 화면 밖이면 부드럽게 스크롤해 보이게 한다
  target.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  return true
}

export function ListEditor({ value, onChange, placeholder, readOnly, minLines = 3, className = '', tabOut, 'aria-label': ariaLabel }: Props) {
  const lines = parseText(value)
  const box = useRef<HTMLDivElement>(null)
  const focusReq = useRef<{ index: number; caret: number } | null>(null)
  // 전체 선택 중 — 목록 전체를 한 칸짜리 글로 들고 있다
  const [whole, setWhole] = useState<string | null>(null)
  const wholeRef = useRef<HTMLTextAreaElement>(null)
  const composing = useRef(false)

  // 줄 높이를 글에 맞추고, 구조가 바뀐 뒤 고른 줄로 커서를 옮긴다
  useLayoutEffect(() => {
    const w = wholeRef.current
    if (w) {
      w.style.height = '0px'
      w.style.height = `${w.scrollHeight}px`
      return
    }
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

  // 되돌리기·다시 하기 — 줄마다 칸이 나뉘고 값을 코드로 바꾸기 때문에 브라우저 기록이 끊긴다. 이 칸 자체의 기록을 둔다.
  // 글자를 칠 때는 같은 줄에서 1초 안에 이어 치는 것을 묶어 한 번에, 자동 목록 변환·들여쓰기·줄바꿈·붙여넣기는 한 번에 한 칸씩 되돌린다
  type Snap = { value: string; index: number; caret: number }
  const hist = useRef<{ past: Snap[]; future: Snap[]; last: { index: number; at: number } | null; expect: string }>({ past: [], future: [], last: null, expect: value })
  const caretNow = (): { index: number; caret: number } => {
    const areas = [...(box.current?.querySelectorAll('textarea') ?? [])]
    const at = areas.indexOf(document.activeElement as HTMLTextAreaElement)
    return at >= 0 ? { index: at, caret: areas[at].selectionStart } : { index: 0, caret: 0 }
  }
  // 밖에서 값이 바뀌면(불러오기·되돌리기 등) 기록을 비운다
  useLayoutEffect(() => {
    if (value !== hist.current.expect) hist.current = { past: [], future: [], last: null, expect: value }
  }, [value])

  const commit = (next: Line[], focus?: { index: number; caret: number }, typing?: { index: number; before: { index: number; caret: number } }) => {
    if (focus) focusReq.current = focus
    const out = serialize(next)
    const h = hist.current
    if (out !== value) {
      const now = Date.now()
      const merge = typing && h.last && h.last.index === typing.index && now - h.last.at < 1000
      if (!merge) {
        h.past.push({ value, index: (typing?.before ?? caretNow()).index, caret: (typing?.before ?? caretNow()).caret })
        if (h.past.length > 200) h.past.shift()
      }
      h.future = []
      h.last = typing ? { index: typing.index, at: now } : null
      h.expect = out
    }
    onChange(out)
  }

  const step = (dir: 'undo' | 'redo') => {
    const h = hist.current
    const from = dir === 'undo' ? h.past : h.future
    const snap = from.pop()
    if (!snap) return
    const to = dir === 'undo' ? h.future : h.past
    const here = caretNow()
    to.push({ value, index: here.index, caret: here.caret })
    h.last = null
    h.expect = snap.value
    focusReq.current = { index: snap.index, caret: snap.caret }
    onChange(snap.value)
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
    commit(setLine(i, { text }), text !== raw ? { index: i, caret } : undefined, { index: i, before: { index: i, caret: Math.max(0, Math.min(l.text.length, rawCaret - (raw.length - l.text.length))) } })
  }

  /** 전체 선택 시작 — 한 칸짜리 글로 바꾸고 모두 고른다 */
  const selectAll = () => {
    const text = serialize(lines)
    setWhole(text)
    requestAnimationFrame(() => {
      const w = wholeRef.current
      if (!w) return
      w.focus()
      w.setSelectionRange(0, text.length)
    })
  }

  /** 전체 선택 끝 — 글을 다시 목록으로 읽고, 커서가 있던 줄·자리로 돌아간다 */
  const endWhole = (focus: boolean) => {
    const w = wholeRef.current
    if (whole === null || !w) return
    const text = w.value
    const next = parseText(text)
    setWhole(null)
    let target: { index: number; caret: number } | undefined
    if (focus) {
      const before = text.slice(0, w.selectionStart)
      const index = Math.min(next.length - 1, before.split('\n').length - 1)
      const rawLine = before.slice(before.lastIndexOf('\n') + 1)
      const prefix = rawLine.match(/^\s*[-*]\s/)?.[0].length ?? 0
      target = { index, caret: Math.max(0, Math.min(next[index]?.text.length ?? 0, rawLine.length - prefix)) }
    }
    commit(next, target)
  }

  /** 칸 밖으로 나간다. 넘기지 않아야 하는 자리(마지막 칸)면 머물고 true 를 돌려 기본 탭 이동을 막는다 */
  const leave = (dir: 1 | -1) => {
    const el = box.current
    if (!el) return false
    const to = tabOut?.(dir, el)
    if (to === null) return true
    if (to) {
      to.focus({ preventScroll: true })
      to.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
      return true
    }
    return focusOutside(el, dir)
  }

  const onKeyDown = (i: number, e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return
    const l = lines[i]
    const a = e.currentTarget

    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'a' && lines.length > 1) {
      e.preventDefault()
      selectAll()
      return
    }
    // 되돌리기 ⌘Z·Ctrl+Z, 다시 하기 ⌘⇧Z·Ctrl+⇧Z·Ctrl+Y
    if ((e.metaKey || e.ctrlKey) && !e.altKey) {
      const k = e.key.toLowerCase()
      if (k === 'z' || k === 'y') {
        e.preventDefault()
        step(k === 'y' || e.shiftKey ? 'redo' : 'undo')
        return
      }
    }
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
      const caret = a.selectionStart
      if (e.shiftKey) {
        // 목록 항목이면 한 단계 바깥, 아니면 이전 칸으로
        if (l.level >= 0) {
          e.preventDefault()
          commit(setLine(i, { level: l.level - 1 }), { index: i, caret })
        } else if (leave(-1)) e.preventDefault()
        return
      }
      // 목록 항목이고 더 들여 쓸 수 있으면 한 단계 안쪽, 아니면(목록이 아니거나 이미 가장 안쪽) 다음 칸으로
      if (l.level >= 0) {
        // 바로 위 줄보다 두 단계 이상 들어가지 않게
        const prev = lines[i - 1]
        const cap = prev && prev.level >= 0 ? Math.min(MAX_LEVEL, prev.level + 1) : 0
        if (l.level < cap) {
          e.preventDefault()
          commit(setLine(i, { level: l.level + 1 }), { index: i, caret })
          return
        }
      }
      if (leave(1)) e.preventDefault()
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
      className={`list-editor${readOnly ? ' readonly' : ''}${className}`}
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
      {whole !== null ? (
        <textarea
          ref={wholeRef}
          className="le-input le-whole"
          value={whole}
          aria-label={`${ariaLabel ?? ''} 전체`}
          spellCheck={false}
          onChange={(e) => {
            setWhole(e.target.value)
            // 고른 글을 지우거나 바꿨으면(한글 조합 중이 아닐 때) 바로 목록으로 돌아간다
            if (!composing.current && !(e.nativeEvent as InputEvent).isComposing) requestAnimationFrame(() => endWhole(true))
          }}
          onCompositionStart={() => (composing.current = true)}
          onCompositionEnd={() => {
            composing.current = false
            requestAnimationFrame(() => endWhole(true))
          }}
          onSelect={(e) => {
            // 화살표·클릭으로 선택이 풀리면 목록으로
            const t = e.currentTarget
            if (!composing.current && t.selectionStart === t.selectionEnd) endWhole(true)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault()
              endWhole(true)
            }
          }}
          onBlur={() => endWhole(false)}
        />
      ) : lines.map((l, i) => (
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
            onBeforeInput={(e) => {
              const t = (e.nativeEvent as InputEvent).inputType
              if (t === 'historyUndo' || t === 'historyRedo') {
                e.preventDefault()
                step(t === 'historyUndo' ? 'undo' : 'redo')
              }
            }}
          />
        </div>
      ))}
    </div>
  )
}
