// 일정 등록·수정·보기 창 — 날짜를 누르면 그 날짜가 채워져 열리고, 누른 자리에서 커진다(Modal).
// 위쪽에 그날 이미 있는 일정 줄이 있으면 눌러서 고칠 수 있고, 권한이 없는 일정은 읽기만 한다.
import { useState } from 'react'
import { ApiError, errorText } from '../api/client'
import { createEvent, deleteEvent, listEvents, restoreEvent, updateEvent, type CalEvent, type EventIn, type EventKind, type LeaveType, type Visibility } from '../api/calendar'
import { projectLabel, useStore } from '../store'
import { revealInvalid } from '../invalid'
import { useSnackbar, useToast } from '../toast'
import { Combobox } from '../ui/Combobox'
import { Modal, type Origin } from '../ui/Modal'
import { Segmented } from '../ui/Segmented'
import { Select } from '../ui/Select'
import { KINDS, LEAVE_TYPES, eventLabel, kindLabel, md, periodText, useCalendarLoad, dayEvents } from './util'

interface Form {
  kind: EventKind
  leaveType: LeaveType
  title: string
  userId: string
  startDate: string
  endDate: string
  allDay: boolean
  startTime: string
  endTime: string
  projectId: string
  note: string
  visibility: Visibility
}

type Field = 'title' | 'project' | 'date' | 'time'
const FIELD_ORDER: Field[] = ['title', 'project', 'date', 'time']

const VISIBILITY: { value: Visibility; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'org', label: '내 팀' },
  { value: 'self', label: '본인만' },
]

const formOf = (e: CalEvent): Form => ({
  kind: e.kind,
  leaveType: e.leaveType ?? 'annual',
  title: e.title,
  userId: e.userId,
  startDate: e.startDate,
  endDate: e.endDate,
  allDay: e.allDay,
  startTime: e.startTime ?? '09:00',
  endTime: e.endTime ?? '18:00',
  projectId: e.projectId ?? '',
  note: e.note,
  visibility: e.visibility,
})

const bodyOf = (f: Form): EventIn => {
  const half = f.kind === 'leave' && (f.leaveType === 'am' || f.leaveType === 'pm')
  const allDay = f.kind === 'outside' ? f.allDay : true
  return {
    kind: f.kind,
    leaveType: f.kind === 'leave' ? f.leaveType : null,
    title: f.title.trim(),
    startDate: f.startDate,
    endDate: half ? f.startDate : f.endDate,
    allDay,
    startTime: allDay ? null : f.startTime,
    endTime: allDay ? null : f.endTime,
    userId: f.userId,
    projectId: f.projectId || null,
    visibility: f.visibility,
    note: f.kind === 'leave' ? '' : f.note.trim(),
  }
}

function validate(f: Form): Partial<Record<Field, string>> {
  const out: Partial<Record<Field, string>> = {}
  if (f.kind !== 'leave' && !f.title.trim()) out.title = '제목을 입력해 주세요'
  if (f.kind === 'project' && !f.projectId) out.project = '프로젝트를 골라 주세요'
  if (!f.startDate || !f.endDate) out.date = '날짜를 입력해 주세요'
  else if (f.endDate < f.startDate) out.date = '종료일이 시작일보다 빨라요'
  if (f.kind === 'outside' && !f.allDay) {
    if (!f.startTime || !f.endTime) out.time = '시간을 입력해 주세요'
    else if (f.startDate === f.endDate && f.endTime <= f.startTime) out.time = '끝나는 시간이 시작보다 빨라요'
  }
  return out
}

interface Props {
  origin: Origin
  /** 누른 날짜 */
  date: string
  /** 이미 있는 일정을 열 때 */
  event?: CalEvent | null
  onClose: () => void
}

export function EventDialog({ origin, date, event = null, onClose }: Props) {
  const { db, me } = useStore()
  const toast = useToast()
  const snack = useSnackbar()
  const lead = me.roles.some((r) => r !== 'writer')

  const blank = (): Form => ({ kind: 'outside', leaveType: 'annual', title: '', userId: me.id, startDate: date, endDate: date, allDay: true, startTime: '09:00', endTime: '18:00', projectId: '', note: '', visibility: 'all' })
  const [editing, setEditing] = useState<CalEvent | null>(event)
  const [f, setF] = useState<Form>(() => (event ? formOf(event) : blank()))
  const [tried, setTried] = useState(false)
  const [serverErr, setServerErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const day = useCalendarLoad(`dlg:${date}`, () => listEvents(date, date, 'all'))
  const dayList = day.data ? dayEvents(day.data, date) : []

  const set = (patch: Partial<Form>) => {
    setServerErr(null)
    setF((cur) => {
      const next = { ...cur, ...patch }
      // 반차는 하루만, 시작을 뒤로 밀면 종료도 따라간다
      const half = next.kind === 'leave' && (next.leaveType === 'am' || next.leaveType === 'pm')
      if (half || next.endDate < next.startDate) next.endDate = next.startDate
      return next
    })
  }

  const errors = validate(f)
  if (serverErr) errors.date = serverErr
  const shownErr = (k: Field) => (tried || (k === 'date' && serverErr) ? errors[k] : undefined)
  const half = f.kind === 'leave' && (f.leaveType === 'am' || f.leaveType === 'pm')

  // 오류가 있는 칸을 흔들고 첫 칸으로 초점을 옮긴다
  const reveal = () => revealInvalid(document.querySelector('.ev-form') ?? document)

  const pick = (e: CalEvent) => {
    setEditing(e)
    setF(formOf(e))
    setTried(false)
    setServerErr(null)
  }
  const startNew = () => {
    setEditing(null)
    setF(blank())
    setTried(false)
    setServerErr(null)
  }

  async function save() {
    if (busy) return
    if (FIELD_ORDER.some((k) => errors[k])) {
      setTried(true)
      reveal()
      return
    }
    setBusy(true)
    const body = bodyOf(f)
    const before = editing
    try {
      const res = editing ? await updateEvent(editing.id, body) : await createEvent(body)
      onClose()
      snack('일정을 저장했어요', {
        actionLabel: '되돌리기',
        onAction: async () => {
          try {
            if (before) await updateEvent(before.id, bodyOf(formOf(before)))
            else await deleteEvent(res.event.id)
            // 목록이 다시 불러와지기까지 잠깐 이전 내용이 남아 있으니, 끝났다는 것을 먼저 알린다
            toast('되돌렸어요')
          } catch (e) {
            toast(errorText(e), 'bad')
          }
        },
      })
      if (res.warnings.length) toast(`${res.warnings[0]}. 일정은 저장했어요`)
    } catch (e) {
      setBusy(false)
      if (e instanceof ApiError && (e.code === 'LEAVE_OVERLAP' || e.code === 'INVALID_RANGE')) {
        setTried(true)
        setServerErr(e.message)
        reveal()
      } else toast('저장하지 못했어요. 다시 시도해 주세요', 'bad')
    }
  }

  async function remove() {
    if (!editing || busy) return
    setBusy(true)
    const id = editing.id
    try {
      await deleteEvent(id)
      onClose()
      snack('삭제했어요', {
        actionLabel: '되돌리기',
        onAction: async () => {
          try {
            await restoreEvent(id)
            toast('되돌렸어요')
          } catch (e) {
            toast(errorText(e), 'bad')
          }
        },
      })
    } catch {
      setBusy(false)
      toast('삭제하지 못했어요. 다시 시도해 주세요', 'bad')
    }
  }

  const readOnly = !!editing && !editing.editable
  const title = !editing ? '일정 등록' : readOnly ? '일정 보기' : '일정 수정'
  const projects = db.projects.filter((p) => p.status === 'active').map((p) => ({ value: p.id, label: projectLabel(db, p.id) }))
  const people = db.users.filter((u) => u.active || u.id === me.id).map((u) => ({ value: u.id, label: [u.name, u.position].filter(Boolean).join(' ') }))
  const kinds = lead ? KINDS : KINDS.filter((k) => k.value !== 'project')

  const footer = readOnly ? (
    <button type="button" className="btn btn-sub" onClick={onClose}>
      닫기
    </button>
  ) : (
    <>
      {editing && (
        <button type="button" className="btn btn-danger foot-left" disabled={busy} onClick={remove}>
          삭제
        </button>
      )}
      <button type="button" className="btn btn-sub" onClick={onClose}>
        취소
      </button>
      <button type="button" className="btn btn-main" aria-busy={busy} disabled={busy} onClick={save}>
        {busy ? (
          <>
            <span className="cal-spin" aria-hidden />
            저장 중
          </>
        ) : (
          '저장'
        )}
      </button>
    </>
  )

  return (
    <Modal title={title} origin={origin} onClose={onClose} footer={footer}>
      {dayList.length > 0 && (
        <div className="ev-day" aria-label={`${md(date)} 일정`}>
          <div className="ev-day-head">
            <span className="field-label">{md(date)} 일정</span>
            {editing && (
              <button type="button" className="btn btn-sub btn-sm" onClick={startNew}>
                새로 등록
              </button>
            )}
          </div>
          {dayList.map((e) => (
            <button key={e.id} type="button" className="ev-row" aria-current={editing?.id === e.id || undefined} onClick={() => pick(e)}>
              <i className="kdot" data-kind={e.kind} />
              <span className="ev-row-name">{e.kind === 'project' ? kindLabel(e.kind) : e.userName}</span>
              <span className="ev-row-title">{eventLabel(e)}</span>
              <span className="ev-row-period">{periodText(e)}</span>
            </button>
          ))}
        </div>
      )}

      {readOnly && editing ? (
        <>
          <p className="notice">수정할 수 없는 일정이에요</p>
          <dl className="ev-detail">
            <dt>종류</dt>
            <dd>{kindLabel(editing.kind)}</dd>
            <dt>대상</dt>
            <dd>{editing.userName}</dd>
            <dt>제목</dt>
            <dd>{eventLabel(editing)}</dd>
            <dt>기간</dt>
            <dd>{periodText(editing)}</dd>
            {editing.projectId && (
              <>
                <dt>프로젝트</dt>
                <dd>{projectLabel(db, editing.projectId)}</dd>
              </>
            )}
            {editing.note && (
              <>
                <dt>메모</dt>
                <dd>{editing.note}</dd>
              </>
            )}
          </dl>
        </>
      ) : (
        <div className="ev-form">
          <div className="field" data-ev="kind">
            <span className="field-label">종류</span>
            <Segmented aria-label="일정 종류" value={f.kind} options={kinds} onChange={(kind) => set({ kind })} />
          </div>

          {f.kind === 'leave' && (
            <div className="field" data-ev="leave">
              <span className="field-label">휴가 유형</span>
              <Select aria-label="휴가 유형" value={f.leaveType} options={LEAVE_TYPES} onChange={(leaveType) => set({ leaveType })} />
            </div>
          )}

          <div className="field" data-ev="title">
            <label className="field-label" htmlFor="ev-title">
              제목
            </label>
            <input id="ev-title" className={`input${shownErr('title') ? ' is-invalid was-invalid' : ''}`} value={f.title} maxLength={60} placeholder={f.kind === 'leave' ? '유형이 제목이 돼요' : f.kind === 'outside' ? '예: 고객사 미팅' : '예: 중간 점검'} onChange={(e) => set({ title: e.target.value })} />
            {shownErr('title') && <span className="field-error">{shownErr('title')}</span>}
          </div>

          {lead && (
            <div className="field" data-ev="user">
              <span className="field-label">대상자</span>
              <Combobox className="ev-combo" aria-label="대상자" options={people} value={f.userId} onChange={(userId) => userId && set({ userId })} />
            </div>
          )}

          <div className="field" data-ev="date">
            <span className="field-label">기간</span>
            <div className="ev-range">
              <input type="date" aria-label="시작일" className={`input${shownErr('date') ? ' is-invalid was-invalid' : ''}`} value={f.startDate} onChange={(e) => set({ startDate: e.target.value })} />
              <span aria-hidden>~</span>
              <input type="date" aria-label="종료일" className={`input${shownErr('date') ? ' is-invalid was-invalid' : ''}`} value={half ? f.startDate : f.endDate} min={f.startDate} disabled={half} onChange={(e) => set({ endDate: e.target.value })} />
            </div>
            {shownErr('date') && <span className="field-error">{shownErr('date')}</span>}
          </div>

          {f.kind === 'outside' && (
            <div className="field" data-ev="time">
              <label className="check">
                <input type="checkbox" checked={f.allDay} onChange={(e) => set({ allDay: e.target.checked })} />
                종일
              </label>
              {!f.allDay && (
                <div className="ev-range">
                  <input type="time" aria-label="시작 시간" className={`input${shownErr('time') ? ' is-invalid was-invalid' : ''}`} value={f.startTime} onChange={(e) => set({ startTime: e.target.value })} />
                  <span aria-hidden>~</span>
                  <input type="time" aria-label="끝나는 시간" className={`input${shownErr('time') ? ' is-invalid was-invalid' : ''}`} value={f.endTime} onChange={(e) => set({ endTime: e.target.value })} />
                </div>
              )}
              {shownErr('time') && <span className="field-error">{shownErr('time')}</span>}
            </div>
          )}

          {f.kind !== 'leave' && (
            <div className="field" data-ev="project">
              <span className="field-label">프로젝트</span>
              <Combobox className="ev-combo" aria-label="프로젝트" placeholder="프로젝트 검색" options={projects} value={f.projectId} onChange={(projectId) => set({ projectId })} inputClassName={shownErr('project') ? 'is-invalid was-invalid' : ''} />
              {shownErr('project') && <span className="field-error">{shownErr('project')}</span>}
            </div>
          )}

          {f.kind !== 'leave' && (
            <div className="field" data-ev="note">
              <label className="field-label" htmlFor="ev-note">
                메모·장소
              </label>
              <textarea id="ev-note" className="textarea" rows={2} value={f.note} maxLength={200} placeholder="개인정보는 적지 마세요" onChange={(e) => set({ note: e.target.value })} />
            </div>
          )}

          <div className="field" data-ev="visibility">
            <span className="field-label">공개 범위</span>
            <Select aria-label="공개 범위" value={f.visibility} options={VISIBILITY} onChange={(visibility) => set({ visibility })} />
          </div>
        </div>
      )}
    </Modal>
  )
}
