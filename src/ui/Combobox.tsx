// 콤보박스 — 글자를 쳐서 목록을 좁히며 고르는 선택 칸. 마에스트로 아틀라스 118(셀렉트)의 콤보박스 형태를 위로그 토큰과 선택 상자 목록 면에 맞게 옮겼다.
// 키보드: ↑↓ 이동 · Home/End · Enter 고르기 · Esc 닫고 되돌리기 · Tab 열려 있으면 강조 항목을 고르고 다음 칸으로. value 가 빈 문자열이면 고른 게 없는 상태(안내 문구).
// 여러 개 고르기(multiple): 항목마다 체크 상자, 체크해도 목록은 그대로 열려 있다. Enter·(검색어가 비었을 때) 스페이스로 체크·해제, Esc·바깥 누르기·Tab 으로 닫는다.
// 글자로 좁혀도 체크 상태는 values 에 그대로 남고, 목록 위 '전체 선택/해제' 는 지금 보이는 항목에만 건다. 닫힌 칸에는 고른 이름(하나) 또는 summary 글자가 보인다.
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAnchored, usePresence } from './Select'

export interface ComboOption {
  value: string
  label: string
  /** 종료된 항목처럼 흐리게 */
  dim?: boolean
  /** 목록에서 이름 아래 작게 */
  description?: string
}

/** 목록 맨 아래에 따로 붙는 동작 항목 — 글자로 좁혀도 빠지지 않는다 */
export interface ComboAction {
  label: string
  onSelect: () => void
  disabled?: boolean
  /** 이름 아래 작게 */
  description?: string
}

interface BaseProps {
  options: ComboOption[]
  placeholder?: string
  emptyText?: string
  'aria-label': string
  className?: string
  /** 입력 칸에 붙는 클래스(입력 확인 오류 표시 등) */
  inputClassName?: string
  disabled?: boolean
  action?: ComboAction
}
interface SingleProps extends BaseProps {
  multiple?: false
  value: string
  onChange: (value: string) => void
}
interface MultiProps extends BaseProps {
  multiple: true
  values: string[]
  onChangeMany: (values: string[]) => void
  /** 닫힌 칸에 보일 글자 — 고른 항목들을 받아 돌려준다. 기본은 하나면 그 이름, 여럿이면 'N개' */
  summary?: (picked: ComboOption[]) => string
  /** 아무것도 안 골랐을 때 닫힌 칸의 안내 글자 */
  idleText?: string
}
type Props = SingleProps | MultiProps

const Chevron = () => (
  <svg className="combo-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="m6 9 6 6 6-6" />
  </svg>
)
const BoxCheck = () => (
  <span className="combo-check" aria-hidden>
    <svg width="12" height="12" viewBox="0 0 24 24">
      <path d="M20 6 9 17l-5-5" pathLength="1" />
    </svg>
  </span>
)
const Check = () => (
  <svg className="sel-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M20 6 9 17l-5-5" />
  </svg>
)

export function Combobox(props: Props) {
  const { options, placeholder = '검색해서 고르기', emptyText = '맞는 항목이 없어요', className = '', inputClassName = '', disabled, action } = props
  const multi = props.multiple === true
  const value = props.multiple ? '' : props.value
  const values = props.multiple ? props.values : []
  const picked = multi ? options.filter((o) => values.includes(o.value)) : []
  const selected = multi ? picked[0] : options.find((o) => o.value === value)
  // 여러 개 고르기에서는 칸의 글자가 검색어 — 고른 이름은 닫혀 있을 때만 summary 로 보인다
  const label = multi ? '' : (selected?.label ?? '')
  const summary = props.multiple ? (picked.length ? (props.summary ? props.summary(picked) : picked.length === 1 ? picked[0].label : `${picked.length}개`) : '') : ''
  const onChange = props.multiple ? () => {} : props.onChange
  const [popId, setPopId] = useState<string | null>(null)
  const [q, setQ] = useState(label)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const wrap = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const id = useId()
  const { mounted, shown } = usePresence(open, 440)
  const { style, side } = useAnchored(open, wrap)

  // 바깥에서 고른 값이 바뀌면(전체 단추로 되돌릴 때 등) 칸의 글자도 따라간다
  useEffect(() => setQ(label), [label])

  // 칸 글자가 고른 항목 이름 그대로면 전부 보이고, 고쳐 치면 그 글자로 좁힌다
  const filtering = q.trim() !== '' && q !== label
  const hits = filtering ? options.filter((o) => o.label.toLowerCase().includes(q.trim().toLowerCase())) : options

  // 동작 항목은 목록 맨 끝 번호를 받는다
  const count = hits.length + (action ? 1 : 0)
  const onAction = active === hits.length
  const runAction = () => {
    if (!action || action.disabled) return
    setOpen(false)
    setQ(label)
    input.current?.blur()
    action.onSelect()
  }

  const show = (index: number) => {
    setActive(index)
    setOpen(true)
    requestAnimationFrame(() => list.current?.querySelector(`[data-index="${index}"]`)?.scrollIntoView({ block: 'nearest' }))
  }
  const close = (revert: boolean) => {
    setOpen(false)
    if (revert) setQ(label)
  }
  /** 체크 상자 켜고 끄기 — 목록은 그대로 열어 둔다. 켤 때만 둘레 고리가 한 번 번진다 */
  const toggle = (o: ComboOption) => {
    if (!props.multiple) return
    const on = values.includes(o.value)
    props.onChangeMany(on ? values.filter((v) => v !== o.value) : [...values, o.value])
    if (!on) {
      setPopId(o.value)
      window.setTimeout(() => setPopId((cur) => (cur === o.value ? null : cur)), 600)
    }
  }
  const allHit = hits.length > 0 && hits.every((o) => values.includes(o.value))
  const toggleAll = () => {
    if (!props.multiple || !hits.length) return
    const ids = new Set(hits.map((o) => o.value))
    props.onChangeMany(allHit ? values.filter((v) => !ids.has(v)) : [...values, ...hits.map((o) => o.value).filter((v) => !values.includes(v))])
  }
  const pick = (o: ComboOption) => {
    if (multi) return toggle(o)
    onChange(o.value)
    setQ(o.label)
    setOpen(false)
    input.current?.blur()
  }

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (wrap.current?.contains(t) || list.current?.contains(t)) return
      close(true)
    }
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  })

  const firstOn = () => Math.max(0, hits.findIndex((o) => (multi ? values.includes(o.value) : o.value === value)))
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) return show(firstOn())
      if (!count) return
      show((active + (e.key === 'ArrowDown' ? 1 : -1) + count) % count)
    } else if (e.key === 'Home' || e.key === 'End') {
      if (!open || !count) return
      e.preventDefault()
      show(e.key === 'Home' ? 0 : count - 1)
    } else if (e.key === 'Enter') {
      if (open && action && onAction) {
        e.preventDefault()
        runAction()
      } else if (open && hits[active]) {
        e.preventDefault()
        pick(hits[active])
      }
    } else if (e.key === ' ' && multi) {
      // 검색어가 비어 있을 때만 체크 — 글자를 치는 중의 띄어쓰기는 그대로 둔다
      if (q !== '') return
      e.preventDefault()
      if (!open) return show(firstOn())
      if (hits[active]) toggle(hits[active])
    } else if (e.key === 'Escape') {
      if (open) {
        e.preventDefault()
        close(true)
      }
    } else if (e.key === 'Tab') {
      // 열려 있으면 지금 강조된 항목을 고르고 닫은 뒤 그대로 다음 칸으로 간다. 닫혀 있으면 그냥 간다
      if (open && !multi && !onAction && hits[active]) {
        onChange(hits[active].value)
        setQ(hits[active].label)
        setOpen(false)
      } else close(true)
    }
  }

  return (
    <>
      <div ref={wrap} className={`combo${selected ? ' has-value' : ''}${open ? ' open' : ''} ${className}`}>
        <input
          ref={input}
          className={`input combo-input${inputClassName ? ` ${inputClassName}` : ''}`}
          disabled={disabled}
          role="combobox"
          aria-expanded={open}
          aria-controls={id}
          aria-autocomplete="list"
          aria-activedescendant={open && active < count ? `${id}-${active}` : undefined}
          aria-label={props['aria-label']}
          value={multi && !open ? summary : q}
          placeholder={multi && !open ? (props.multiple ? (props.idleText ?? '전체') : '') : placeholder}
          onFocus={(e) => {
            e.currentTarget.select()
            show(multi ? firstOn() : Math.max(0, options.findIndex((o) => o.value === value)))
          }}
          onChange={(e) => {
            setQ(e.target.value)
            setActive(0)
            setOpen(true)
          }}
          onClick={() => !open && show(multi ? firstOn() : Math.max(0, options.findIndex((o) => o.value === value)))}
          onKeyDown={onKeyDown}
        />
        <Chevron />
      </div>
      {mounted &&
        createPortal(
          <div ref={list} style={style} data-shown={shown || undefined} data-side={side} className="sel-float sm">
            {multi && (
              <div className="combo-head">
                <span className="combo-count">{values.length ? `${values.length}개 선택` : '고른 것 없음'}</span>
                <button
                  type="button"
                  className="btn btn-sub btn-sm"
                  disabled={!hits.length}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    toggleAll()
                  }}
                >
                  {allHit ? '전체 해제' : '전체 선택'}
                </button>
              </div>
            )}
            <ul id={id} role="listbox" aria-multiselectable={multi || undefined} aria-label={props['aria-label']} className="sel-list">
              {hits.length === 0 && <li className="combo-empty">{emptyText}</li>}
              {hits.map((o, i) => (
                <li key={o.value} role="presentation">
                  {/* 누르는 순간에 고른다 — click 이면 칸의 blur 가 먼저 와 목록이 닫혀 버린다 */}
                  <div
                    id={`${id}-${i}`}
                    role="option"
                    aria-selected={multi ? values.includes(o.value) : o.value === value}
                    data-index={i}
                    data-active={i === active || undefined}
                    className={`sel-option${o.dim ? ' dim' : ''}${multi ? ' multi' : ''}`}
                    data-pop={popId === o.value || undefined}
                    onPointerMove={() => setActive(i)}
                    onMouseDown={(e) => {
                      e.preventDefault()
                      pick(o)
                    }}
                  >
                    {multi && <BoxCheck />}
                    <span className="sel-text">
                      <span>{o.label}</span>
                      {o.description && <span className="sel-desc">{o.description}</span>}
                    </span>
                    {!multi && <Check />}
                  </div>
                </li>
              ))}
            </ul>
            {action && (
              <div
                id={`${id}-${hits.length}`}
                role="option"
                aria-selected={false}
                aria-disabled={action.disabled || undefined}
                data-index={hits.length}
                data-active={(onAction && !action.disabled) || undefined}
                className="sel-option combo-action"
                onPointerMove={() => setActive(hits.length)}
                onMouseDown={(e) => {
                  e.preventDefault()
                  runAction()
                }}
              >
                <span className="sel-text">
                  <span>{action.label}</span>
                  {action.description && <span className="sel-desc">{action.description}</span>}
                </span>
              </div>
            )}
          </div>,
          document.body,
        )}
    </>
  )
}
