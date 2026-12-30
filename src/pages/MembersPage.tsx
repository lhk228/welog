// 구성원 관리 — 관리자만 쓴다(서버도 막는다). 지난 보고가 남아야 해서 삭제 없이 비활성화만 한다.
import { useLayoutEffect, useRef, useState } from 'react'
import type { Role } from '../types'
import { useStore } from '../store'
import { useSnackbar, useToast } from '../toast'
import { Collapse, Empty, LoadNotice, matchesAll } from '../components'
import { createMember, getMembers, resetMemberPassword, setMemberActive, updateMember, type Member } from '../api/welog'
import { ApiError, errorText } from '../api/client'
import { useLoad } from '../useLoad'
import { Modal, originOf, type Origin } from '../ui/Modal'
import { staggerIn } from '../stagger'
import { useFlag } from '../useFlag'
import { ActiveToggle } from '../ui/ActiveToggle'
import { Select } from '../ui/Select'
import { HelpTip } from '../ui/HelpTip'

const ROLES: { role: Role; label: string; desc: string }[] = [
  { role: 'writer', label: '작성자', desc: '본인 보고 작성' },
  { role: 'teamLead', label: '팀장', desc: '소속 팀 보고 취합, 미제출자 열람 및 프로젝트 관리' },
  { role: 'groupLead', label: '그룹장', desc: '그룹 보고 취합, 미제출자 열람 및 프로젝트 관리' },
  { role: 'admin', label: '관리자', desc: '구성원·프로젝트 관리와 전체 보고 열람' },
]
const POSITIONS = ['주임', '선임', '수석', '이사']
const CUSTOM = '__custom__'
const POSITION_OPTIONS = [...POSITIONS.map((p) => ({ value: p, label: p })), { value: CUSTOM, label: '직접 입력' }]
const MIN_PASSWORD = 4

const nameOf = (m: { name: string; position: string }) => [m.name, m.position].filter(Boolean).join(' ')

function memberError(e: unknown) {
  if (e instanceof ApiError && e.code === 'MEMBER_DUPLICATED') return '다른 구성원이 쓰는 이메일이나 아이디예요'
  if (e instanceof ApiError && e.code === 'LAST_ADMIN') return '관리자는 한 명 이상 있어야 해요. 다른 구성원에게 관리자 권한을 먼저 주세요'
  return errorText(e)
}

type Draft = { id?: string; name: string; email: string; position: string; roles: Role[]; password: string; hadEmail: boolean; loginId: string | null }
const NEW: Draft = { name: '', email: '', position: '', roles: ['writer'], password: '', hadEmail: false, loginId: null }
type Open = { kind: 'edit'; draft: Draft; member?: Member }

export default function MembersPage() {
  const { me, refreshPeople } = useStore()
  const toast = useToast()
  const snack = useSnackbar()
  const [members, setMembers] = useState<Member[]>([])
  const load = async () => setMembers(await getMembers())
  const { state, retry } = useLoad('members', load)
  const [q, setQ] = useState('')
  const [onlyActive, setOnlyActive] = useState(true)
  // 방금 상태를 바꾼 구성원 — '활성만 보기'에서 비활성으로 바꿔도 상태 바뀜 움직임이 끝날 때까지 줄을 남겨 둔다
  const [lingering, setLingering] = useState<ReadonlySet<string>>(new Set())
  const [opened, setOpened] = useState<Open | null>(null)
  // 창은 누른 단추 자리에서 커져 열린다
  const [origin, setOrigin] = useState<Origin>(null)
  const open = (el: Element, next: Open) => {
    setOrigin(originOf(el))
    setOpened(next)
  }
  const close = () => setOpened(null)

  const list = members.filter((m) => (!onlyActive || m.active || lingering.has(m.id)) && matchesAll(`${m.name} ${m.position} ${m.loginId ?? ''} ${m.email ?? ''}`, q))

  // 순차 등장(아틀라스 120) — 처음 열 때와 비활성 구성원을 펼칠 때 새로 생긴 줄이 하나씩 차례로
  const tbody = useRef<HTMLTableSectionElement>(null)
  const seen = useRef<Set<string> | null>(null)
  const ids = list.map((m) => m.id).join(',')
  useLayoutEffect(() => {
    if (!tbody.current) return
    const rows = [...tbody.current.rows]
    const prev = seen.current
    seen.current = new Set(rows.map((r) => r.dataset.id ?? ''))
    staggerIn(prev ? rows.filter((r) => !prev.has(r.dataset.id ?? '')) : rows)
  }, [ids])

  /** 저장은 이미 끝났으니, 새로 받지 못해도 저장 실패로 알리지 않는다 */
  const refresh = (canSeeList = true) => Promise.all([canSeeList && load(), refreshPeople()]).catch(() => toast('바꾼 내용은 저장했지만 목록을 새로 불러오지 못했어요. 새로고침해 주세요', 'bad'))

  /** 활성/비활성 — 서버에 저장하고, 실패하면 던져 단추가 원래 상태로 돌아가게 한다. 비활성으로 바꾸면 되돌리기 스낵바를 남긴다 */
  async function setActive(m: Member, active: boolean) {
    try {
      await setMemberActive(m.id, active)
    } catch (e) {
      toast(memberError(e), 'bad')
      throw e
    }
    // 저장이 끝나자마자 목록 값도 바꿔, 단추가 저장 전 옛 값으로 되돌아갔다 다시 바뀌는 일이 없게 한다. 서버에서 새로 받는 것은 움직임이 끝난 뒤
    setMembers((l) => l.map((x) => (x.id === m.id ? { ...x, active } : x)))
    setLingering((s0) => new Set(s0).add(m.id))
    window.setTimeout(() => {
      setLingering((s0) => {
        const n = new Set(s0)
        n.delete(m.id)
        return n
      })
      void refresh()
    }, 1900)
    if (active) toast(`${nameOf(m)} 계정을 다시 활성화했어요`)
    else
      snack(`${nameOf(m)} 계정을 비활성화했어요. 로그인만 막히고 지난 보고는 그대로 남아요`, {
        actionLabel: '되돌리기',
        onAction: async () => {
          try {
            await setMemberActive(m.id, true)
            setMembers((l) => l.map((x) => (x.id === m.id ? { ...x, active: true } : x)))
            toast(`${nameOf(m)} 계정을 다시 활성화했어요`)
            await refresh()
          } catch (e) {
            toast(memberError(e), 'bad')
          }
        },
      })
  }

  const openEdit = (el: Element, m: Member) => open(el, { kind: 'edit', member: m, draft: { id: m.id, name: m.name, email: m.email ?? '', position: m.position, roles: m.roles, password: '', hadEmail: !!m.email, loginId: m.loginId } })

  return (
    <div className="page">
      <div className="page-body panes">
        <section className="sheet pane">
          <div className="pane-head filters">
            <label className="filter grow">
              <span>키워드 검색</span>
              <input className="input" value={q} placeholder="이름, 직급, 아이디, 이메일" onChange={(e) => setQ(e.target.value)} />
            </label>
            <label className="check">
              <input type="checkbox" checked={onlyActive} onChange={(e) => setOnlyActive(e.target.checked)} />
              활성만 보기
            </label>
            <button className="btn btn-main" onClick={(e) => open(e.currentTarget, { kind: 'edit', draft: NEW })}>
              구성원 추가
            </button>
          </div>

          <div className="pane-scroll table-scroll">
            {state.status !== 'ready' ? (
              <LoadNotice state={state} onRetry={retry} />
            ) : list.length === 0 ? (
              <Empty title="찾는 구성원이 없어요" desc={onlyActive ? "비활성 구성원까지 찾으려면 '활성만 보기'를 꺼 주세요" : undefined} />
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>이름 · 아이디</th>
                    <th>직급</th>
                    <th>권한</th>
                    <th>소속</th>
                    <th className="c-state">상태</th>
                  </tr>
                </thead>
                <tbody ref={tbody}>
                  {list.map((m) => (
                    <tr
                      key={m.id}
                      data-id={m.id}
                      className={`row-link${m.active ? '' : ' dim'}`}
                      tabIndex={0}
                      aria-label={`${nameOf(m)} 수정`}
                      onClick={(e) => openEdit(e.currentTarget, m)}
                      onKeyDown={(e) => {
                        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault()
                          openEdit(e.currentTarget, m)
                        }
                      }}
                    >
                      <td className="strong nowrap">
                        {m.name}
                        {m.id === me.id && <span className="chip chip-note">나</span>}
                        {m.loginId && <span className="login-id">{m.loginId}</span>}
                      </td>
                      <td className="nowrap">{m.position || '-'}</td>
                      <td>
                        <div className="chips">
                          {ROLES.filter((r) => m.roles.includes(r.role)).map((r) => (
                            <span key={r.role} className="chip">
                              {r.label}
                            </span>
                          ))}
                          {!m.roles.length && <span className="chip chip-bad">권한 없음</span>}
                        </div>
                      </td>
                      <td className="nowrap">{m.orgName ?? '-'}</td>
                      <td className="c-state">
                        {/* 상태는 이 단추 한 곳에서만 보여 준다. 내 계정을 비활성화하면 바로 로그아웃되고 스스로 되돌릴 수 없어 잠근다 */}
                        <ActiveToggle active={m.active} aria-label={nameOf(m)} lockedReason={m.id === me.id ? '내 계정은 비활성화할 수 없어요' : undefined} onSet={(next) => setActive(m, next)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>

      {opened?.kind === 'edit' && (
        <MemberDialog
          draft={opened.draft}
          member={opened.member}
          origin={origin}
          onClose={close}
          onDone={(msg, leaving) => {
            toast(msg)
            close()
            // 내 관리자 권한을 뺐으면 목록을 더 볼 수 없다
            void refresh(!leaving)
          }}
        />
      )}
    </div>
  )
}

type Key = 'name' | 'email' | 'password' | 'position'

function MemberDialog({ draft, member, origin, onClose, onDone }: { draft: Draft; member?: Member; origin: Origin; onClose: () => void; onDone: (msg: string, leaving: boolean) => void }) {
  const { me } = useStore()
  const toast = useToast()
  const { flag, clear, cls } = useFlag<Key>()
  const [d, setD] = useState(draft)
  // 직급 선택 — 네 보기 중 하나면 그 보기, 비어 있지 않은 다른 값이면 '직접 입력'(입력 칸에 그 값), 비어 있으면 고르지 않은 상태
  const [pickPos, setPickPos] = useState<string>(() => (!draft.position ? '' : POSITIONS.includes(draft.position) ? draft.position : CUSTOM))
  const customInput = useRef<HTMLInputElement>(null)
  const onPickPos = (v: string) => {
    setPickPos(v)
    clear('position')
    if (v === CUSTOM) {
      // 처음 고른 칸이면 비워서 직접 쓰게 하고, 펼쳐지는 동안 초점을 옮긴다
      if (POSITIONS.includes(d.position)) setD((x) => ({ ...x, position: '' }))
      window.setTimeout(() => customInput.current?.focus(), 120)
    } else setD((x) => ({ ...x, position: v }))
  }
  const [saving, setSaving] = useState(false)
  // 비밀번호 초기화 확인 창 — 수정 창 위에 한 번 더 확인을 받는다
  const [resetOrigin, setResetOrigin] = useState<Origin | undefined>(undefined)
  const email = d.email.trim().toLowerCase()
  const loginId = email ? email.split('@')[0] : d.loginId
  const losingAdmin = d.id === me.id && !d.roles.includes('admin')

  const submit = async () => {
    const name = d.name.trim()
    if (!name) return flag('name', '이름을 입력해 주세요')
    if (!email && (!d.id || d.hadEmail)) return flag('email', '이메일을 입력해 주세요')
    if (email && !/^[^@\s]+@[^@\s]+$/.test(email)) return flag('email', '이메일을 name@example.com 형식으로 입력해 주세요')
    if (pickPos === CUSTOM && !d.position.trim()) return flag('position', '직급을 직접 입력해 주세요')
    if (!d.roles.length) return toast('권한을 하나 이상 골라 주세요', 'bad')
    if (!d.id && d.password.length < MIN_PASSWORD) return flag('password', `비밀번호를 ${MIN_PASSWORD}자 이상 입력해 주세요`)
    const body = { name, email: email || null, position: d.position.trim(), roles: d.roles }
    setSaving(true)
    try {
      if (d.id) await updateMember(d.id, body)
      else await createMember({ ...body, password: d.password })
    } catch (e) {
      setSaving(false)
      if (e instanceof ApiError && e.code === 'MEMBER_DUPLICATED') flag('email', memberError(e))
      else toast(memberError(e), 'bad')
      return
    }
    onDone(d.id ? `${nameOf(body)} 정보를 수정했어요` : `${nameOf(body)} 계정을 추가했어요. 아이디 '${loginId}'와 비밀번호를 본인에게 알려 주세요`, losingAdmin)
  }

  return (
    <Modal
      title={d.id ? '구성원 수정' : '구성원 추가'}
      origin={origin}
      onClose={() => resetOrigin === undefined && onClose()}
      footer={
        <>
          {/* 창 안 단추 묶음 — 비밀번호 초기화 레드, 닫기 화이트, 저장 네이비 */}
          {d.id && member && (
            <button className="btn btn-danger foot-left" onClick={(e) => setResetOrigin(originOf(e.currentTarget))}>
              비밀번호 초기화
            </button>
          )}
          <button className="btn btn-sub" onClick={onClose}>
            닫기
          </button>
          <button className="btn btn-main" disabled={saving} onClick={submit}>
            {d.id ? '저장' : '추가'}
          </button>
        </>
      }
    >
      <div className="two-col">
        <label className="field">
          <span className="field-label">이름</span>
          <input className={`input${cls('name')}`} autoFocus autoComplete="off" maxLength={50} value={d.name} onChange={(e) => (setD({ ...d, name: e.target.value }), clear('name'))} />
        </label>
        <div className="field">
          <span className="field-label" id="position-label">
            직급 (선택)
          </span>
          <Select aria-label="직급" options={POSITION_OPTIONS} value={pickPos} placeholder="직급 선택" onChange={onPickPos} />
        </div>
      </div>
      {/* 직접 입력 — 고르면 아래로 부드럽게 펼쳐지고 초점이 옮겨 간다. 다른 보기를 고르면 접힌다 */}
      <div className={`pos-wrap${pickPos === CUSTOM ? ' open' : ''}`}>
      <Collapse open={pickPos === CUSTOM}>
        <div className="pos-custom">
          <input
            ref={customInput}
            className={`input${cls('position')}`}
            aria-label="직급 직접 입력"
            tabIndex={pickPos === CUSTOM ? 0 : -1}
            autoComplete="off"
            maxLength={50}
            value={d.position}
            placeholder="예: 팀장"
            onChange={(e) => (setD({ ...d, position: e.target.value }), clear('position'))}
          />
        </div>
      </Collapse>
      </div>
      <label className="field">
        <span className="field-label">{d.id && !d.hadEmail ? '이메일 (선택)' : '이메일'}</span>
        <input className={`input${cls('email')}`} type="email" autoComplete="off" maxLength={255} value={d.email} placeholder="예: name@example.com" onChange={(e) => (setD({ ...d, email: e.target.value }), clear('email'))} />
        <span className="field-hint">
          {!loginId
            ? '이메일의 @ 앞부분이 로그인 아이디가 돼요'
            : d.id && loginId !== d.loginId
              ? `저장하면 로그인 아이디가 '${d.loginId ?? '없음'}'에서 '${loginId}'로 바뀌어요`
              : `로그인 아이디: ${loginId}`}
        </span>
      </label>
      {!d.id && (
        <div className="field">
          <div className="label-row">
            <label className="field-label" htmlFor="member-temp-pw">
              임시 비밀번호
            </label>
            <HelpTip label="임시 비밀번호 도움말" text="처음 로그인할 때 본인이 새 비밀번호를 정해요" />
          </div>
          <input id="member-temp-pw" className={`input${cls('password')}`} autoComplete="off" maxLength={200} value={d.password} placeholder={`${MIN_PASSWORD}자 이상`} onChange={(e) => (setD({ ...d, password: e.target.value }), clear('password'))} />
        </div>
      )}
      <div className="field" role="group" aria-label="권한">
        <span className="field-label">권한 (여러 개 선택 가능)</span>
        <div className="role-list">
          {ROLES.map((r) => (
            <label key={r.role} className="check">
              <input type="checkbox" checked={d.roles.includes(r.role)} onChange={(e) => setD({ ...d, roles: e.target.checked ? [...d.roles, r.role] : d.roles.filter((x) => x !== r.role) })} />
              <span className="role-name">{r.label}</span>
              <span className="role-desc">{r.desc}</span>
            </label>
          ))}
        </div>
        {losingAdmin && <p className="field-error">저장하면 내 관리자 권한이 빠져서 이 화면을 더 쓸 수 없어요</p>}
      </div>
      {resetOrigin !== undefined && member && <PasswordConfirm member={member} origin={resetOrigin} onCancel={() => setResetOrigin(undefined)} onDone={onClose} />}
    </Modal>
  )
}

/** 비밀번호 초기화 확인 — 임시 비밀번호를 받고 '초기화'를 눌러야 서버에 보낸다. 취소 화이트, 초기화 레드 */
function PasswordConfirm({ member, origin, onCancel, onDone }: { member: Member; origin: Origin; onCancel: () => void; onDone: () => void }) {
  const toast = useToast()
  const { flag, clear, cls } = useFlag<Key>()
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const submit = async () => {
    if (password.length < MIN_PASSWORD) return flag('password', `비밀번호를 ${MIN_PASSWORD}자 이상 입력해 주세요`)
    setSaving(true)
    try {
      await resetMemberPassword(member.id, password)
    } catch (e) {
      setSaving(false)
      return toast(errorText(e), 'bad')
    }
    toast(`${nameOf(member)} 비밀번호를 바꿨어요. 임시 비밀번호를 본인에게 알려 주세요`)
    onDone()
  }
  return (
    <Modal
      title="비밀번호를 초기화할까요?"
      origin={origin}
      onClose={onCancel}
      footer={
        <>
          <button className="btn btn-sub" onClick={onCancel}>
            취소
          </button>
          <button className="btn btn-danger" disabled={saving} onClick={submit}>
            초기화
          </button>
        </>
      }
    >
      <div className="field">
        <div className="label-row">
          <label className="field-label" htmlFor="member-reset-pw">
            {nameOf(member)}의 임시 비밀번호
          </label>
          <HelpTip label="임시 비밀번호 도움말" text="초기화하면 바로 로그아웃되고, 다음 로그인 때 본인이 새 비밀번호를 정해요" />
        </div>
        <input id="member-reset-pw" className={`input${cls('password')}`} autoFocus autoComplete="off" maxLength={200} value={password} placeholder={`${MIN_PASSWORD}자 이상`} onChange={(e) => (setPassword(e.target.value), clear('password'))} />
      </div>
    </Modal>
  )
}
