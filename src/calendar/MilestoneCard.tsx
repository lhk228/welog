// 간트 마일스톤 입력 카드 — 행의 빈 자리·'마일스톤 추가'를 누르면 날짜가 채워져 뜨고, 깃발을 누르면 같은 카드가 수정 모드로 뜬다.
// 정보 카드(말풍선)와 같은 유리 카드 형식이고, 닫힐 때는 페이드만 한다. Enter 저장, Esc 닫기.
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Milestone } from '../api/calendar'
import { projectTitle, md } from './util'
import type { Project } from '../types'
import { Combobox } from '../ui/Combobox'

export interface MilestoneDraft {
  name: string
  date: string
  done: boolean
}

interface Props {
  /** 프로젝트가 정해져 있지 않으면(null) 카드 안에서 고른다 — projects 에서 */
  project: Project | null
  projects?: Project[]
  /** 있으면 수정 모드 */
  milestone?: Milestone
  date: string
  /** 저장·삭제 — 실패하면 false 를 돌려 카드를 닫지 않는다 */
  onSave: (d: MilestoneDraft, projectId?: string) => Promise<boolean>
  onDelete?: () => Promise<boolean>
  onClose: () => void
  style?: CSSProperties
  shown?: boolean
  closing?: boolean
}

export function MilestoneCard({ project, projects = [], milestone, date, onSave, onDelete, onClose, style, shown, closing }: Props) {
  const [name, setName] = useState(milestone?.name ?? '')
  const [day, setDay] = useState(milestone?.date ?? date)
  const [done, setDone] = useState(milestone?.done ?? false)
  const [pid, setPid] = useState('')
  const [busy, setBusy] = useState(false)
  const [tried, setTried] = useState(false)
  const card = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const readOnly = !!milestone && !milestone.editable

  const fixed = !!project
  useEffect(() => {
    if (!readOnly && fixed) input.current?.focus()
  }, [readOnly, fixed])

  // Esc 로 닫기 — 카드 안에 초점이 있을 때만(바깥 누르기는 간트가 처리한다)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])

  const nameErr = tried && !name.trim() ? '이름을 입력해 주세요' : ''
  const pidErr = tried && !project && !pid ? '프로젝트를 골라 주세요' : ''
  const dateErr = tried && !day ? '날짜를 입력해 주세요' : ''

  async function save() {
    setTried(true)
    if (!name.trim() || !day || (!project && !pid) || busy) return
    setBusy(true)
    const ok = await onSave({ name: name.trim(), date: day, done }, pid)
    if (!ok) setBusy(false)
  }

  return (
    <div ref={card} className="day-card live ms-card" role="dialog" aria-label={milestone ? '마일스톤 수정' : '마일스톤 추가'} data-shown={shown || undefined} data-closing={closing || undefined} style={style} onKeyDown={(e) => e.key === 'Enter' && !readOnly && (e.target as HTMLElement).tagName === 'INPUT' && (e.preventDefault(), void save())}>
      <div className="day-card-head ms-head">
        {milestone ? '마일스톤' : '마일스톤 추가'}
        {project && <span className="ms-proj">{projectTitle(project)}</span>}
      </div>
      {readOnly ? (
        <>
          <p className="ms-note">수정할 수 없는 마일스톤이에요</p>
          <dl className="pj-dl">
            <dt>이름</dt>
            <dd>{milestone.name}</dd>
            <dt>날짜</dt>
            <dd>{md(milestone.date)}</dd>
            <dt>상태</dt>
            <dd>{milestone.done ? '완료' : '예정'}</dd>
          </dl>
          <div className="ms-foot">
            <button type="button" className="btn btn-sub btn-sm" onClick={onClose}>
              닫기
            </button>
          </div>
        </>
      ) : (
        <>
          {!project && (
            <div className="field">
              <span className="field-label">프로젝트</span>
              <Combobox aria-label="프로젝트" className="ev-combo" placeholder="프로젝트 검색" emptyText="맞는 프로젝트가 없어요" inputClassName={pidErr ? 'is-invalid was-invalid' : ''} options={projects.map((p) => ({ value: p.id, label: projectTitle(p) }))} value={pid} onChange={setPid} />
              {pidErr && <span className="field-error">{pidErr}</span>}
            </div>
          )}
          <div className="field">
            <label className="field-label" htmlFor="ms-name">
              이름
            </label>
            <input ref={input} id="ms-name" className={`input${nameErr ? ' is-invalid was-invalid' : ''}`} value={name} maxLength={40} placeholder="예: 중간 점검" autoComplete="off" onChange={(e) => setName(e.target.value)} />
            {nameErr && <span className="field-error">{nameErr}</span>}
          </div>
          <div className="field">
            <label className="field-label" htmlFor="ms-date">
              날짜
            </label>
            <input id="ms-date" className={`input${dateErr ? ' is-invalid was-invalid' : ''}`} type="date" value={day} onChange={(e) => setDay(e.target.value)} />
            {dateErr && <span className="field-error">{dateErr}</span>}
          </div>
          <label className="check">
            <input type="checkbox" checked={done} onChange={(e) => setDone(e.target.checked)} />
            완료
          </label>
          <div className="ms-foot">
            {milestone && onDelete && (
              <button type="button" className="btn btn-danger btn-sm foot-left" disabled={busy} onClick={async () => (setBusy(true), (await onDelete()) || setBusy(false))}>
                삭제
              </button>
            )}
            <button type="button" className="btn btn-sub btn-sm" onClick={onClose}>
              닫기
            </button>
            <button type="button" className="btn btn-main btn-sm" aria-busy={busy} disabled={busy} onClick={() => void save()}>
              {milestone ? '저장' : '추가'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
