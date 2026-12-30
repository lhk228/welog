// 일정 데이터 접근 층 — 화면은 일정 데이터를 이 파일 하나로만 읽고 쓴다.
// 지금은 박선임이 서버 쪽을 만들기 전이라 브라우저 안 가짜 데이터(USE_MOCK)로 동작한다. 예시 이름·예시 일정뿐이고 실제 사원 정보는 없다.
// 서버가 준비되면 USE_MOCK 을 false 로 바꾸면 된다. 주소·요청·응답 모양은 docs/설계/일정관리_서버연결_규격.md 와 같다.
import type { Project, Role } from '../types'
import { ApiError, request } from './client'

const USE_MOCK = true

export type EventKind = 'leave' | 'outside' | 'project'
export type LeaveType = 'annual' | 'am' | 'pm' | 'sick' | 'etc'
export type Visibility = 'all' | 'org' | 'self'
/** 보이는 범위 — 내 팀 일정·전체·본인만 */
export type ViewScope = 'team' | 'all' | 'self'

export interface CalEvent {
  id: string
  kind: EventKind
  /** 휴가일 때만. 병가 같은 민감 유형은 권한이 없는 사람에게 서버가 null 로 가린다 */
  leaveType: LeaveType | null
  title: string
  startDate: string
  endDate: string
  allDay: boolean
  startTime: string | null
  endTime: string | null
  userId: string
  userName: string
  createdBy: string
  projectId: string | null
  visibility: Visibility
  note: string
  /** 지금 사용자가 고치거나 지울 수 있는지 — 서버가 권한을 판정해 내려 준다 */
  editable: boolean
  /** 마일스톤이면 채워진다 — 하루짜리 '프로젝트' 종류 항목이고 id 는 마일스톤 id 다. 원본은 마일스톤 하나뿐(별도 사본 없음) */
  milestone?: { done: boolean; /** 프로젝트 약칭 */ label: string }
}

export type EventIn = Pick<CalEvent, 'kind' | 'leaveType' | 'title' | 'startDate' | 'endDate' | 'allDay' | 'startTime' | 'endTime' | 'userId' | 'projectId' | 'visibility' | 'note'>

export interface SaveResult {
  event: CalEvent
  /** 저장은 됐지만 알려 줄 것(휴가와 외근이 겹침) */
  warnings: string[]
}

export interface Milestone {
  id: string
  projectId: string
  name: string
  date: string
  done: boolean
  /** 지금 로그인한 사람이 고치거나 지울 수 있는지 — 서버가 판정해 내려 준다(만든 사람, 팀장·그룹장·관리자) */
  editable: boolean
}

export type MilestoneIn = Pick<Milestone, 'projectId' | 'name' | 'date' | 'done'>

export interface GanttData {
  milestones: Milestone[]
  /** 프로젝트 id → 참여자 */
  participants: Record<string, { id: string; name: string }[]>
}

// ---- 바뀜 알림 — 저장·삭제가 끝나면 열려 있는 달력들이 다시 불러온다 ----
const listeners = new Set<() => void>()
export function onCalendarChange(cb: () => void) {
  listeners.add(cb)
  return () => void listeners.delete(cb)
}
const changed = () => listeners.forEach((cb) => cb())

// ---- 공개 함수 ----
export async function listEvents(from: string, to: string, scope: ViewScope): Promise<CalEvent[]> {
  if (USE_MOCK) return mock.list(from, to, scope)
  return request<CalEvent[]>(`/calendar/events?from=${from}&to=${to}&scope=${scope}`)
}

export async function createEvent(body: EventIn): Promise<SaveResult> {
  const res = USE_MOCK ? await mock.create(body) : await request<SaveResult>('/calendar/events', { method: 'POST', body })
  changed()
  return res
}

export async function updateEvent(id: string, body: EventIn): Promise<SaveResult> {
  const res = USE_MOCK ? await mock.update(id, body) : await request<SaveResult>(`/calendar/events/${id}`, { method: 'PUT', body })
  changed()
  return res
}

/** 기간만 바꾼다 — 큰 창 월 보기에서 띠를 끌어 옮기거나 끝을 잡아 늘이고 줄일 때. 겹침 검사는 등록·수정과 같다 */
export async function moveEvent(id: string, startDate: string, endDate: string): Promise<SaveResult> {
  const res = USE_MOCK ? await mock.move(id, startDate, endDate) : await request<SaveResult>(`/calendar/events/${id}/period`, { method: 'PUT', body: { startDate, endDate } })
  changed()
  return res
}

/** 삭제는 숨김 처리 — 되돌리기를 위해 restoreEvent 로 살릴 수 있다 */
export async function deleteEvent(id: string): Promise<void> {
  if (USE_MOCK) await mock.remove(id, true)
  else await request<void>(`/calendar/events/${id}`, { method: 'DELETE' })
  changed()
}

export async function restoreEvent(id: string): Promise<void> {
  if (USE_MOCK) await mock.remove(id, false)
  else await request<void>(`/calendar/events/${id}/restore`, { method: 'POST' })
  changed()
}

/** 마일스톤 — 추가는 로그인한 누구나, 수정·삭제는 만든 사람과 팀장·그룹장·관리자(서버가 판정) */
export async function createMilestone(body: MilestoneIn): Promise<Milestone> {
  const res = USE_MOCK ? await mock.addMs(body) : await request<Milestone>('/calendar/milestones', { method: 'POST', body })
  changed()
  return res
}

export async function updateMilestone(id: string, body: MilestoneIn): Promise<Milestone> {
  const res = USE_MOCK ? await mock.editMs(id, body) : await request<Milestone>(`/calendar/milestones/${id}`, { method: 'PUT', body })
  changed()
  return res
}

/** 삭제는 숨김 처리 — 되돌리기를 위해 restoreMilestone 으로 살릴 수 있다 */
export async function deleteMilestone(id: string): Promise<void> {
  if (USE_MOCK) await mock.hideMs(id, true)
  else await request<void>(`/calendar/milestones/${id}`, { method: 'DELETE' })
  changed()
}

export async function restoreMilestone(id: string): Promise<void> {
  if (USE_MOCK) await mock.hideMs(id, false)
  else await request<void>(`/calendar/milestones/${id}/restore`, { method: 'POST' })
  changed()
}

export async function getGantt(): Promise<GanttData> {
  if (USE_MOCK) return mock.gantt()
  return request<GanttData>('/calendar/gantt')
}

/** 주간보고 작성 화면용 — 그 주(월요일 기준)의 내 휴가·외근 */
export async function getWeekEvents(weekId: string): Promise<CalEvent[]> {
  if (USE_MOCK) return mock.week(weekId)
  return request<CalEvent[]>(`/me/calendar/week/${weekId}`)
}

// ---- 브라우저 안 가짜 데이터 ----
export interface MockSession {
  me: { id: string; name: string; roles: Role[] }
  people: { id: string; name: string }[]
  projects: Project[]
}

/** 화면이 로그인 사용자와 프로젝트를 알려 준다 — 서버가 붙으면 필요 없다 */
export function bindMock(s: MockSession) {
  mock.bind(s)
}

const pad = (n: number) => String(n).padStart(2, '0')
const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const plus = (k: string, n: number) => {
  const d = new Date(`${k}T00:00:00`)
  d.setDate(d.getDate() + n)
  return keyOf(d)
}
// 시험용 — 화면에서 불러오는 중·오류 상태를 보려고 세션 저장소 값으로 지연(ms)과 간트 실패를 만든다. 서버가 붙으면 쓰이지 않는다
const probe = (k: string) => {
  try {
    return sessionStorage.getItem(k)
  } catch {
    return null
  }
}
const delay = () => new Promise((r) => setTimeout(r, Number(probe('welog-mock-delay')) || 180))

interface Stored extends Omit<CalEvent, 'editable'> {
  /** 내 팀 사람인지 */
  team: boolean
  deleted: boolean
}

// 예시 일정의 사람 자리 — key 로 부르고, 실제 구성원이 있으면 실행할 때 그 사람으로 바꿔 끼운다(코드에는 이름을 적지 않는다)
const EX = [
  { key: 'ex_garam', id: 'ex_garam', name: '예시 가람', team: true },
  { key: 'ex_narae', id: 'ex_narae', name: '예시 나래', team: true },
  { key: 'ex_daon', id: 'ex_daon', name: '예시 다온', team: false },
  { key: 'ex_raon', id: 'ex_raon', name: '예시 라온', team: true },
]

const mock = (() => {
  let session: MockSession | null = null
  let events: Stored[] = []
  interface StoredMs extends Omit<Milestone, 'editable'> {
    createdBy: string
    deleted: boolean
  }
  let milestones: StoredMs[] = []
  let cast = EX
  let seq = 0

  const lead = () => !!session && session.me.roles.some((r) => r !== 'writer')
  const admin = () => !!session?.me.roles.includes('admin')
  const nameOf = (id: string) => cast.find((p) => p.id === id)?.name ?? session?.people.find((p) => p.id === id)?.name ?? session?.me.name ?? ''

  function seed() {
    const me = session!.me.id
    const t = keyOf(new Date())
    const proj = session!.projects.filter((p) => p.status === 'active' && !p.isCommon)
    // 로그인한 사람을 뺀 구성원이 있으면 예시 사람 자리에 차례로 배정한다
    const others = session!.people.filter((x) => x.id !== me)
    cast = EX.map((x, i) => (others[i] ? { ...x, id: others[i].id, name: others[i].name } : x))
    const add = (userKey: string, kind: EventKind, title: string, s: number, e: number, extra: Partial<Stored> = {}) => {
      const ex = cast.find((p) => p.key === userKey)
      const userId = ex?.id ?? userKey
      events.push({
        id: `mock_${++seq}`,
        kind,
        leaveType: kind === 'leave' ? 'annual' : null,
        title,
        startDate: plus(t, s),
        endDate: plus(t, e),
        allDay: true,
        startTime: null,
        endTime: null,
        userId,
        userName: nameOf(userId),
        createdBy: userId,
        projectId: null,
        visibility: 'all',
        note: '',
        team: ex ? ex.team : true,
        deleted: false,
        ...extra,
      })
    }
    add(me, 'outside', '예시 고객사 방문', 1, 1, { allDay: false, startTime: '10:00', endTime: '15:00', note: '예시 장소' })
    add(me, 'leave', '', 7, 9)
    add(me, 'leave', '', -12, -12, { leaveType: 'pm' })
    add('ex_garam', 'leave', '', -1, 1)
    add('ex_garam', 'outside', '예시 현장 점검', 5, 5)
    add('ex_narae', 'leave', '', 2, 2, { leaveType: 'am' })
    add('ex_narae', 'project', '예시 중간 점검', 3, 4, { projectId: proj[0]?.id ?? null })
    add('ex_daon', 'leave', '', 5, 6, { leaveType: 'sick' })
    add('ex_raon', 'outside', '예시 교육 참석', 0, 1)
    add('ex_raon', 'leave', '', 14, 16)
    add('ex_garam', 'project', '예시 착수 회의', 1, 1, { projectId: proj[1]?.id ?? proj[0]?.id ?? null })
    add('ex_narae', 'outside', '예시 협의', 1, 1)
    add('ex_raon', 'leave', '', 1, 1, { leaveType: 'pm' })
    add(me, 'project', '예시 개발 서버 설치', 20, 22, { projectId: proj[0]?.id ?? null })
    add('ex_narae', 'leave', '', 28, 30)
    add('ex_garam', 'outside', '예시 정기 점검', -20, -19)
  }

  /** 처음 한 번 — 진행 중 프로젝트마다 예시 마일스톤(다른 사람이 만든 것) */
  function seedMs() {
    const t = keyOf(new Date())
    const proj = session!.projects.filter((p) => p.status === 'active' && !p.isCommon && p.startDate)
    proj.forEach((p, i) => {
      if (i >= 6) return
      milestones.push({ id: `ms_${p.id}_1`, projectId: p.id, name: '예시 중간 점검', date: plus(t, 14 + i * 9), done: false, createdBy: 'seed', deleted: false })
      milestones.push({ id: `ms_${p.id}_0`, projectId: p.id, name: '예시 착수 보고', date: plus(t, -25 - i * 4), done: true, createdBy: 'seed', deleted: false })
    })
  }
  const msEditable = (m: StoredMs) => m.createdBy === session!.me.id || lead() || admin()
  const msView = (m: StoredMs): Milestone => ({ id: m.id, projectId: m.projectId, name: m.name, date: m.date, done: m.done, editable: msEditable(m) })

  /** 프로젝트 참여자 — 간트와 월·목록의 사람 거르기가 같은 자료를 본다 */
  function parts() {
    const proj = (session?.projects ?? []).filter((p) => p.status === 'active' && !p.isCommon && p.startDate)
    const participants: GanttData['participants'] = {}
    proj.forEach((p, i) => {
      const me = session!.me
      const who = [cast[i % cast.length], cast[(i + 1) % cast.length]].map((x) => ({ id: x.id, name: x.name }))
      participants[p.id] = i % 2 === 0 ? [{ id: me.id, name: me.name }, ...who] : who
    })
    return participants
  }
  /** 마일스톤을 달력 항목 모양으로 — 저장소의 마일스톤을 그대로 비춘 것이라 따로 저장하지 않는다 */
  const msEvent = (m: StoredMs): CalEvent => ({
    id: m.id,
    kind: 'project',
    leaveType: null,
    title: m.name,
    startDate: m.date,
    endDate: m.date,
    allDay: true,
    startTime: null,
    endTime: null,
    userId: '',
    userName: '',
    createdBy: m.createdBy,
    projectId: m.projectId,
    visibility: 'all',
    note: '',
    editable: msEditable(m),
    milestone: { done: m.done, label: session!.projects.find((p) => p.id === m.projectId)?.shortName ?? '' },
  })

  const canSee = (e: Stored) => {
    if (e.userId === session!.me.id || admin()) return true
    if (e.visibility === 'self') return lead() && e.team
    if (e.visibility === 'org') return e.team
    return true
  }
  const view = (e: Stored): CalEvent => {
    const mine = e.userId === session!.me.id
    const privileged = mine || admin() || (lead() && e.team)
    const { team: _team, deleted: _deleted, ...rest } = e
    void _team
    void _deleted
    return { ...rest, leaveType: e.kind === 'leave' && e.leaveType === 'sick' && !privileged ? null : e.leaveType, editable: privileged }
  }

  function check(body: EventIn, selfId?: string) {
    const s = session!
    if (body.endDate < body.startDate) throw new ApiError('종료일이 시작일보다 빨라요', 400, 'INVALID_RANGE')
    if (body.userId !== s.me.id && !lead()) throw new ApiError('다른 사람의 일정은 등록할 수 없어요', 403, 'FORBIDDEN')
    if (body.kind === 'project' && !lead()) throw new ApiError('프로젝트 일정은 팀장 이상만 등록할 수 있어요', 403, 'FORBIDDEN')
    const same = events.filter((e) => !e.deleted && e.id !== selfId && e.userId === body.userId && e.startDate <= body.endDate && e.endDate >= body.startDate)
    if (body.kind === 'leave' && same.some((e) => e.kind === 'leave')) throw new ApiError('이미 휴가가 있는 날짜와 겹쳐요', 409, 'LEAVE_OVERLAP')
    const warnings: string[] = []
    if (body.kind === 'leave' && same.some((e) => e.kind === 'outside')) warnings.push('같은 날 외근과 겹쳐요')
    if (body.kind === 'outside' && same.some((e) => e.kind === 'leave')) warnings.push('같은 날 휴가와 겹쳐요')
    return warnings
  }

  return {
    bind(s: MockSession) {
      const fresh = !session || session.me.id !== s.me.id
      session = s
      if (fresh) {
        events = []
        milestones = []
        seed()
        seedMs()
      } else {
        // 프로젝트가 뒤늦게 들어와도 이름이 맞게
        for (const e of events) e.userName = nameOf(e.userId)
      }
    },
    async list(from: string, to: string, scope: ViewScope) {
      await delay()
      if (!session) return []
      const mine = session.me.id
      const people = parts()
      const ms = milestones.filter((m) => !m.deleted && m.date >= from && m.date <= to && (scope !== 'self' || (people[m.projectId] ?? []).some((x) => x.id === mine))).map(msEvent)
      const list = events
        .filter((e) => !e.deleted && e.startDate <= to && e.endDate >= from && canSee(e))
        .filter((e) => (scope === 'all' ? true : scope === 'team' ? e.team || e.userId === mine : e.userId === mine))
        .map(view)
      return [...list, ...ms]
    },
    async create(body: EventIn): Promise<SaveResult> {
      await delay()
      const warnings = check(body)
      const e: Stored = { ...body, id: `mock_${++seq}`, userName: nameOf(body.userId), createdBy: session!.me.id, team: true, deleted: false }
      events.push(e)
      return { event: view(e), warnings }
    },
    async update(id: string, body: EventIn): Promise<SaveResult> {
      await delay()
      const cur = events.find((e) => e.id === id && !e.deleted)
      if (!cur) throw new ApiError('일정을 찾을 수 없어요', 404, 'NOT_FOUND')
      if (!view(cur).editable) throw new ApiError('수정할 수 없는 일정이에요', 403, 'FORBIDDEN')
      const warnings = check(body, id)
      Object.assign(cur, body, { userName: nameOf(body.userId) })
      return { event: view(cur), warnings }
    },
    async move(id: string, startDate: string, endDate: string): Promise<SaveResult> {
      await delay()
      const cur = events.find((e) => e.id === id && !e.deleted)
      if (!cur) throw new ApiError('일정을 찾을 수 없어요', 404, 'NOT_FOUND')
      if (!view(cur).editable) throw new ApiError('수정할 수 없는 일정이에요', 403, 'FORBIDDEN')
      if (cur.kind === 'leave' && (cur.leaveType === 'am' || cur.leaveType === 'pm') && endDate !== startDate) throw new ApiError('반차는 하루만 쓸 수 있어요', 400, 'INVALID_RANGE')
      const warnings = check({ ...cur, startDate, endDate }, id)
      Object.assign(cur, { startDate, endDate })
      return { event: view(cur), warnings }
    },
    async remove(id: string, deleted: boolean) {
      await delay()
      const cur = events.find((e) => e.id === id)
      if (!cur || !view(cur).editable) throw new ApiError('수정할 수 없는 일정이에요', 403, 'FORBIDDEN')
      cur.deleted = deleted
    },
    async gantt(): Promise<GanttData> {
      await delay()
      if (probe('welog-mock-fail') === 'gantt') throw new ApiError('간트 자료를 불러오지 못했어요', 500, 'MOCK_FAIL')
      const participants = parts()
      return { milestones: milestones.filter((m) => !m.deleted).map(msView), participants }
    },
    async addMs(body: MilestoneIn): Promise<Milestone> {
      await delay()
      if (!body.name.trim()) throw new ApiError('이름을 입력해 주세요', 400, 'INVALID_NAME')
      const m: StoredMs = { ...body, name: body.name.trim(), id: `ms_${++seq}`, createdBy: session!.me.id, deleted: false }
      milestones.push(m)
      return msView(m)
    },
    async editMs(id: string, body: MilestoneIn): Promise<Milestone> {
      await delay()
      const m = milestones.find((x) => x.id === id && !x.deleted)
      if (!m) throw new ApiError('마일스톤을 찾을 수 없어요', 404, 'NOT_FOUND')
      if (!msEditable(m)) throw new ApiError('수정할 수 없는 마일스톤이에요', 403, 'FORBIDDEN')
      if (!body.name.trim()) throw new ApiError('이름을 입력해 주세요', 400, 'INVALID_NAME')
      Object.assign(m, { name: body.name.trim(), date: body.date, done: body.done })
      return msView(m)
    },
    async hideMs(id: string, deleted: boolean) {
      await delay()
      const m = milestones.find((x) => x.id === id)
      if (!m || !msEditable(m)) throw new ApiError('수정할 수 없는 마일스톤이에요', 403, 'FORBIDDEN')
      m.deleted = deleted
    },
    async week(weekId: string) {
      const to = plus(weekId, 6)
      const mine = await this.list(weekId, to, 'self')
      return mine.filter((e) => e.kind !== 'project')
    },
  }
})()
