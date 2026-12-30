// 브라우저 안 가짜 서버 — 공개본에는 백엔드가 없어서, 사내 버전의 서버 API(app/routers)와 같은 주소·요청·응답을 이 파일이 흉내 낸다.
// 자료는 localStorage 에 담는다. 사람·조직·프로젝트·업무는 모두 지어낸 예시(seed.ts)다. 규칙은 백엔드 services/ 를 따라 옮겼다.
import type { Db, Org, Project, Report, ReportItem, Role, User } from '../types'
import { makeSeed, uid } from '../seed'
import { currentWeekId, dueAt, parseWeek, shiftWeek, toIsoDate } from '../week'

type Res = { ok: true; data: unknown } | { ok: false; status: number; message: string; code: string }

class Fail extends Error {
  readonly status: number
  readonly code: string
  constructor(status: number, message: string, code: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

interface RollupRow {
  id: string
  orgId: string
  weekId: string
  authorId: string
  groupBy: 'project' | 'person'
  showNames: boolean
  excludedItemIds: string[]
  projectOrder: string[] | null
  text: string | null
  sourceRollupIds: string[]
  sourceAt: string
  savedAt: string
}

interface Server {
  seededWeek: string
  db: Db
  /** 구성원 관리에 보이는 아이디·이메일 — 예시 도메인만 쓴다 */
  contacts: Record<string, { loginId: string; email: string }>
  rollups: RollupRow[]
}

const KEY = 'welog-poc-server-v5'
const DOMAIN = 'example.com'
const DAY = 86_400_000
const POSITIONS = ['이사', '수석', '선임', '주임']
const LEAD: Role[] = ['teamLead', 'groupLead']

const SEED_LOGIN: Record<string, string> = { u_ms: 'minsu', u_yh: 'yeongho', u_jw: 'jiwoo', u_sj: 'seojun', u_yj: 'yujin', u_admin: 'admin' }

function fresh(): Server {
  const db = makeSeed()
  const contacts = Object.fromEntries(db.users.map((u) => [u.id, { loginId: SEED_LOGIN[u.id] ?? u.id, email: `${SEED_LOGIN[u.id] ?? u.id}@${DOMAIN}` }]))
  return { seededWeek: currentWeekId(), db, contacts, rollups: [] }
}

function load(): Server {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const s = JSON.parse(raw) as Server
      // 예시 업무는 이번 주 기준으로 만들어 두므로, 주가 바뀌면 새 예시로 시작한다
      if (s.seededWeek === currentWeekId()) return s
    }
  } catch {
    /* 깨진 값이면 예시 데이터로 */
  }
  return fresh()
}

let S = load()

const persist = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(S))
  } catch {
    /* 저장소를 못 쓰면 이 탭에서만 유지 */
  }
}

/** 예시 데이터로 되돌린다 */
export function resetDemo() {
  S = fresh()
  persist()
}

/** 로그인 화면의 예시 계정 목록 */
export const demoAccountId = (id: string) => `demo:${id}`

// ---- 조회 도우미 (백엔드 services/access.py) ----

const addDays = (k: string, n: number) => {
  const d = parseWeek(k)
  return toIsoDate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n))
}
const weekEnd = (w: string) => addDays(w, 6)

function personCmp(a: User, b: User) {
  const ia = POSITIONS.indexOf(a.position)
  const ib = POSITIONS.indexOf(b.position)
  return (ia < 0 ? POSITIONS.length : ia) - (ib < 0 ? POSITIONS.length : ib) || a.name.localeCompare(b.name, 'ko') || a.id.localeCompare(b.id)
}

const isLead = (u: User) => u.roles.some((r) => LEAD.includes(r))
const isManager = (u: User) => isLead(u) || u.roles.includes('admin')
const orgById = (id: string) => S.db.orgs.find((o) => o.id === id)
const rootOrg = () => S.db.orgs.find((o) => !o.parentId)

function currentOrg(userId: string): Org | undefined {
  const m = S.db.memberships.find((x) => x.userId === userId && !x.endDate)
  return orgById(m?.orgId ?? '')
}

function orgTree(orgId: string): string[] {
  return [orgId, ...S.db.orgs.filter((o) => o.parentId === orgId).flatMap((o) => orgTree(o.id))]
}

function ledOrg(user: User): Org | undefined {
  if (!isLead(user)) return undefined
  const led = S.db.orgs.find((o) => o.leaderId === user.id)
  if (led) return led
  const org = currentOrg(user.id)
  return org?.type === 'group' && !user.roles.includes('groupLead') ? undefined : org
}

interface Scope {
  orgId: string | null
  orgIds: Set<string>
  canSeeMissing: boolean
}

function scopeOf(user: User): Scope {
  let org: Org | undefined
  let privileged = true
  if (user.roles.includes('admin')) org = rootOrg()
  else if (ledOrg(user)) org = ledOrg(user)
  else {
    privileged = false
    org = currentOrg(user.id)
  }
  return org ? { orgId: org.id, orgIds: new Set(orgTree(org.id)), canSeeMissing: privileged } : { orgId: null, orgIds: new Set(), canSeeMissing: false }
}

function membersOf(orgIds: Set<string>, weekId: string): User[] {
  const end = weekEnd(weekId)
  return S.db.users
    .filter(
      (u) =>
        u.active &&
        u.roles.includes('writer') &&
        S.db.memberships.some((m) => m.userId === u.id && orgIds.has(m.orgId) && (m.startDate || '') <= end && (!m.endDate || m.endDate >= weekId)),
    )
    .sort(personCmp)
}

/** 제출 현황에 셀 사람. 그룹장을 겸하는 작성자는 그 주 보고를 제출한 경우에만 센다 */
const counted = (members: User[], done: Set<string>) => members.filter((u) => !u.roles.includes('groupLead') || done.has(u.id))

const person = ({ id, name, position }: User) => ({ id, name, position })

function account(u: User) {
  const org = currentOrg(u.id)
  return { id: u.id, name: u.name, position: u.position, roles: [...u.roles], active: u.active, orgId: org?.id ?? null, orgName: org?.name ?? null }
}

const weekOut = (id: string) => ({ id, dueAt: dueAt(id).toISOString() })

function reportOut(r: Report) {
  const u = S.db.users.find((x) => x.id === r.userId)
  const org = orgById(r.orgId)
  return {
    ...r,
    userName: u?.name ?? '',
    userPosition: u?.position ?? '',
    orgName: org?.name ?? '',
    late: r.status === 'submitted' && !!r.submittedAt && new Date(r.submittedAt) > dueAt(r.weekId),
    items: S.db.items.filter((i) => i.reportId === r.id).sort((a, b) => a.sortOrder - b.sortOrder),
  }
}

const submittedIn = (orgIds: Set<string>, weekId: string) =>
  S.db.reports
    .filter((r) => r.weekId === weekId && r.status === 'submitted' && orgIds.has(r.orgId))
    .sort((a, b) => personCmp(S.db.users.find((u) => u.id === a.userId)!, S.db.users.find((u) => u.id === b.userId)!))

// ---- 프로젝트 (services/projects.py, project_import.py) ----

const nameKey = (client: string, name: string) => `${client}|${name}`.replace(/\s/g, '')

interface ProjectBody {
  client: string
  name: string
  shortName: string
  orgId: string
  startDate: string | null
  endDate: string | null
}

const projectOut = (p: Project) => ({ ...p, startDate: p.startDate || null })

function applyProject(target: Project | null, body: ProjectBody): Project {
  const name = body.name.trim()
  const client = body.client.trim()
  const start = body.startDate || ''
  const end = body.endDate || null
  if (!name) throw new Fail(422, '입력한 내용이 너무 길거나 형식이 맞지 않아요', 'VALIDATION')
  if (start && end && end < start) throw new Fail(400, '종료일을 시작일 뒤로 골라 주세요.', 'INVALID_PERIOD')
  if (!orgById(body.orgId)) throw new Fail(400, '담당 조직을 찾을 수 없습니다.', 'ORG_NOT_FOUND')
  const key = nameKey(client, name)
  const dup = S.db.projects.find((p) => nameKey(p.client, p.name) === key && p.id !== target?.id)
  if (dup) {
    throw new Fail(409, dup.status === 'closed' ? `'${dup.name}'은(는) 종료된 프로젝트로 이미 있습니다. 다시 진행으로 바꿔 주세요.` : `'${dup.name}'이(가) 이미 있습니다.`, 'PROJECT_DUPLICATED')
  }
  const next: Project = target ?? { id: uid('p'), client, name, shortName: '', orgId: body.orgId, startDate: '', endDate: null, status: 'active', isCommon: false }
  Object.assign(next, { client, name, shortName: body.shortName.trim(), orgId: body.orgId, startDate: start, endDate: end })
  if (!target) S.db.projects.push(next)
  return next
}

function editable(me: User, id: string): Project {
  if (!isManager(me)) throw new Fail(403, '프로젝트를 관리할 권한이 없습니다.', 'PROJECT_FORBIDDEN')
  const p = S.db.projects.find((x) => x.id === id)
  if (!p) throw new Fail(404, '프로젝트를 찾을 수 없습니다.', 'PROJECT_NOT_FOUND')
  if (p.isCommon) throw new Fail(409, '공통 업무는 고정 항목이라 바꿀 수 없습니다.', 'PROJECT_FIXED')
  return p
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') (cell += '"', i++)
      else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === ',') (row.push(cell), (cell = ''))
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += c
  }
  if (cell || row.length) (row.push(cell), rows.push(row))
  return rows
}

const COLUMNS: Record<string, string[]> = {
  client: ['발주처', '고객사', 'client'],
  name: ['사업명', '프로젝트명', '프로젝트', 'name'],
  shortName: ['약칭', 'short_name', 'shortname'],
  org: ['담당조직', '담당', 'org'],
  startDate: ['시작일', 'start_date', 'startdate'],
  endDate: ['종료일', 'end_date', 'enddate'],
  status: ['상태', 'status'],
}

function csvDate(text: string, label: string): string {
  if (!text) return ''
  const m = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})\.?$/.exec(text.replace(/\s/g, ''))
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    if (d.getMonth() === Number(m[2]) - 1) return toIsoDate(d)
  }
  throw new Error(`${label}을 2026-01-05처럼 적어 주세요.`)
}

function importProjects(me: User, csv: string, save: boolean) {
  if (!isManager(me)) throw new Fail(403, '프로젝트를 관리할 권한이 없습니다.', 'PROJECT_FORBIDDEN')
  const table = parseCsv(csv.replace(/^﻿/, ''))
  const header = (table[0] ?? []).map((h) => h.replace(/\s/g, '').toLowerCase())
  const index = Object.fromEntries(Object.entries(COLUMNS).map(([k, names]) => [k, header.findIndex((h) => names.includes(h))])) as Record<string, number>
  if (index.name < 0) throw new Fail(400, "첫 줄에 '사업명' 칸이 있어야 합니다.", 'IMPORT_FILE_INVALID')
  const orgs = new Map(S.db.orgs.map((o) => [o.name.replace(/\s/g, ''), o.id]))
  const existing = new Set(S.db.projects.map((p) => nameKey(p.client, p.name)))
  const seen = new Map<string, number>()
  const rows: { line: number; client: string; name: string; result: 'new' | 'exists' | 'error'; message: string | null }[] = []
  const fresh: Project[] = []
  table.slice(1).forEach((cells, i) => {
    if (!cells.some((c) => c.trim())) return
    const line = i + 2
    const v = Object.fromEntries(Object.entries(index).map(([k, at]) => [k, at >= 0 ? (cells[at] ?? '').trim() : ''])) as Record<string, string>
    const row = { line, client: v.client, name: v.name, result: 'new' as 'new' | 'exists' | 'error', message: null as string | null }
    rows.push(row)
    const key = nameKey(v.client, v.name)
    try {
      if (!v.name) throw new Error('사업명이 비어 있습니다.')
      const orgName = v.org.replace(/\s/g, '')
      const orgId = orgName ? orgs.get(orgName) : rootOrg()?.id
      if (!orgId) throw new Error(`담당 조직 '${v.org}'을(를) 찾을 수 없습니다.`)
      const statusText = v.status.replace(/\s/g, '').toLowerCase()
      const status = ['', '진행', '진행중', 'active'].includes(statusText) ? 'active' : ['종료', '완료', 'closed'].includes(statusText) ? 'closed' : null
      if (!status) throw new Error("상태는 '진행 중'이나 '종료'로 적어 주세요.")
      const startDate = csvDate(v.startDate, '시작일')
      const endDate = csvDate(v.endDate, '종료일')
      if (startDate && endDate && endDate < startDate) throw new Error('종료일이 시작일보다 빠릅니다.')
      if (seen.has(key)) throw new Error(`${seen.get(key)}번째 줄과 같은 프로젝트입니다.`)
      seen.set(key, line)
      if (existing.has(key)) {
        row.result = 'exists'
        return
      }
      fresh.push({ id: uid('p'), client: v.client, name: v.name, shortName: v.shortName, orgId, startDate, endDate: endDate || null, status, isCommon: false })
    } catch (e) {
      row.result = 'error'
      row.message = e instanceof Error ? e.message : String(e)
    }
  })
  if (!rows.length) throw new Fail(400, '추가할 프로젝트가 없습니다.', 'IMPORT_FILE_INVALID')
  if (save) {
    if (rows.some((r) => r.result === 'error')) throw new Fail(400, '잘못된 줄이 있어 추가하지 않았습니다.', 'IMPORT_HAS_ERRORS')
    S.db.projects.push(...fresh)
  }
  return { rows, saved: save }
}

// ---- 보고 (services/reports.py) ----

interface ItemBody {
  id: string
  projectId: string
  kind: ReportItem['kind']
  content: string
  parentItemId: string | null
  plain?: boolean
}

const MAX_DEPTH = 3

function myReport(me: User, weekId: string) {
  if (!me.roles.includes('writer')) throw new Fail(403, '보고를 쓰는 역할이 아닙니다.', 'WRITE_FORBIDDEN')
  if (parseWeek(weekId).getDay() !== 1) throw new Fail(400, '주차는 그 주 월요일 날짜로 보내 주세요.', 'INVALID_WEEK')
  const report = S.db.reports.find((r) => r.userId === me.id && r.weekId === weekId)
  const locked = !!report && report.status === 'submitted' && Date.now() >= dueAt(weekId).getTime()
  return { week: weekOut(weekId), readOnly: locked, report: report ? reportOut(report) : null }
}

function submitReport(me: User, weekId: string, body: ItemBody[]) {
  myReport(me, weekId)
  if (weekId > shiftWeek(currentWeekId(), 1)) throw new Fail(400, '다음 주 보고까지만 쓸 수 있습니다.', 'WEEK_TOO_FAR')
  if (!body.length) throw new Fail(400, '금주 실적이나 차주 계획을 입력해 주세요.', 'EMPTY_REPORT')
  let report = S.db.reports.find((r) => r.userId === me.id && r.weekId === weekId)
  if (report && report.status === 'submitted' && Date.now() >= dueAt(weekId).getTime()) throw new Fail(409, '마감이 지난 제출본은 고칠 수 없습니다.', 'REPORT_LOCKED')
  if (!report) {
    const org = currentOrg(me.id)
    if (!org) throw new Fail(400, '소속 조직이 없어 보고를 쓸 수 없습니다.', 'NO_MEMBERSHIP')
    report = { id: uid('r'), userId: me.id, weekId, orgId: org.id, status: 'draft', submittedAt: null, updatedAt: new Date().toISOString() }
    S.db.reports.push(report)
  }
  const reportId = report.id
  const old = S.db.items.filter((i) => i.reportId === reportId).sort((a, b) => a.sortOrder - b.sortOrder)
  const before = new Set(old.map((i) => i.projectId))
  for (const id of new Set(body.map((i) => i.projectId))) {
    const p = S.db.projects.find((x) => x.id === id)
    if (!p) throw new Fail(400, '목록에 없는 프로젝트가 있습니다.', 'PROJECT_NOT_FOUND')
    if (p.status === 'closed' && !before.has(id)) throw new Fail(409, `'${p.name}'은(는) 종료된 프로젝트입니다.`, 'PROJECT_CLOSED')
  }

  // 내용이 그대로인 줄은 번호를 지킨다. 번호가 바뀌면 팀장이 취합에서 뺀 표시가 풀린다
  const reusable = new Map<string, ReportItem[]>()
  for (const row of old) {
    const k = JSON.stringify([row.projectId, row.kind, row.parentItemId, !!row.plain, row.content])
    reusable.set(k, [...(reusable.get(k) ?? []), row])
  }
  const saved = new Map<string, { row: ReportItem; depth: number }>()
  const next: ReportItem[] = []
  body.forEach((item, order) => {
    if (saved.has(item.id)) throw new Fail(400, '항목 번호가 겹칩니다.', 'INVALID_ITEMS')
    const content = item.content.trim()
    if (!content) throw new Fail(422, '입력한 내용이 너무 길거나 형식이 맞지 않아요', 'VALIDATION')
    let parentId: string | null = null
    let depth = 1
    if (item.parentItemId !== null) {
      const parent = saved.get(item.parentItemId)
      if (!parent) throw new Fail(400, '바깥 항목은 안쪽 항목보다 먼저 보내 주세요.', 'INVALID_ITEMS')
      if (parent.row.projectId !== item.projectId || parent.row.kind !== item.kind) throw new Fail(400, '안쪽 항목은 바깥 항목과 프로젝트·구분이 같아야 합니다.', 'INVALID_ITEMS')
      if (item.plain || parent.row.plain || parent.depth >= MAX_DEPTH) throw new Fail(400, '목록은 세 단계까지만 쓸 수 있습니다.', 'INVALID_ITEMS')
      parentId = parent.row.id
      depth = parent.depth + 1
    }
    const k = JSON.stringify([item.projectId, item.kind, parentId, !!item.plain, content])
    const same = reusable.get(k)?.shift()
    const row: ReportItem = same ?? { id: uid('i'), reportId, projectId: item.projectId, kind: item.kind, content, parentItemId: parentId, plain: !!item.plain, sortOrder: order }
    row.sortOrder = order
    next.push(row)
    saved.set(item.id, { row, depth })
  })
  S.db.items = [...S.db.items.filter((i) => i.reportId !== reportId), ...next]
  const now = new Date().toISOString()
  report.status = 'submitted'
  report.updatedAt = now
  report.submittedAt = now
  return myReport(me, weekId)
}

function searchReports(me: User, scope: Scope, q: URLSearchParams) {
  const from = q.get('weekFrom')
  const to = q.get('weekTo')
  const page = Number(q.get('page') ?? 1)
  const size = Number(q.get('size') ?? 100)
  const orgId = q.get('orgId')
  const userId = q.get('userId')
  const projectId = q.get('projectId')
  const words = (q.get('q') ?? '').split(/\s+/).filter(Boolean)
  const asc = q.get('sort') === 'old'
  if (orgId && !scope.orgIds.has(orgId)) throw new Fail(403, '이 조직의 보고를 볼 권한이 없습니다.', 'ORG_FORBIDDEN')
  const tree = orgId ? new Set(orgTree(orgId)) : null
  const rows = S.db.reports.filter((r) => {
    if (r.status !== 'submitted' || !(r.userId === me.id || scope.orgIds.has(r.orgId))) return false
    if ((from && r.weekId < from) || (to && r.weekId > to) || (tree && !tree.has(r.orgId)) || (userId && r.userId !== userId)) return false
    const items = S.db.items.filter((i) => i.reportId === r.id)
    if (projectId && !items.some((i) => i.projectId === projectId)) return false
    const pool = projectId ? items.filter((i) => i.projectId === projectId) : items
    return words.every((w) => pool.some((i) => i.content.toLowerCase().includes(w.toLowerCase())))
  })
  rows.sort((a, b) => (asc ? 1 : -1) * a.weekId.localeCompare(b.weekId) || personCmp(S.db.users.find((u) => u.id === a.userId)!, S.db.users.find((u) => u.id === b.userId)!))
  return { items: rows.slice((page - 1) * size, page * size).map(reportOut), total: rows.length, page, size }
}

function submissionStatus(me: User, scope: Scope, q: URLSearchParams) {
  const from = q.get('weekFrom') ?? ''
  const to = q.get('weekTo') ?? ''
  const orgId = q.get('orgId')
  if (!from || !to || parseWeek(from).getDay() !== 1 || parseWeek(to).getDay() !== 1) throw new Fail(400, '주차는 그 주 월요일 날짜로 보내 주세요.', 'INVALID_WEEK')
  if (to < from || (parseWeek(to).getTime() - parseWeek(from).getTime()) / DAY >= 60 * 7) throw new Fail(400, '기간은 60주까지 조회할 수 있습니다.', 'INVALID_PERIOD')
  if (orgId && !scope.orgIds.has(orgId)) throw new Fail(403, '이 조직의 보고를 볼 권한이 없습니다.', 'ORG_FORBIDDEN')
  const orgIds = orgId ? new Set(orgTree(orgId)) : scope.orgIds
  const out = []
  for (let w = to; w >= from; w = addDays(w, -7)) {
    const done = new Set(S.db.reports.filter((r) => r.status === 'submitted' && r.weekId === w).map((r) => r.userId))
    const members = orgIds.size ? counted(membersOf(orgIds, w), done) : [me]
    const missing = members.filter((u) => !done.has(u.id))
    out.push({ week: weekOut(w), memberCount: members.length, submittedCount: members.length - missing.length, missing: scope.canSeeMissing ? missing.map(person) : [] })
  }
  return out
}

// ---- 취합 (services/rollups.py) ----

function requireOrg(me: User, orgId: string): Org {
  const led = ledOrg(me)
  if (!led || !orgTree(led.id).includes(orgId)) throw new Fail(403, '이 조직을 취합할 권한이 없습니다.', 'ROLLUP_FORBIDDEN')
  const org = orgById(orgId)
  if (!org) throw new Fail(404, '조직을 찾을 수 없습니다.', 'ORG_NOT_FOUND')
  return org
}

const rollupOut = ({ sourceAt: _sourceAt, ...r }: RollupRow) => {
  void _sourceAt
  return r
}

function rollupView(me: User, orgId: string, weekId: string) {
  if (parseWeek(weekId).getDay() !== 1) throw new Fail(400, '주차는 그 주 월요일 날짜로 보내 주세요.', 'INVALID_WEEK')
  const org = requireOrg(me, orgId)
  const loadedAt = new Date().toISOString()
  const tree = new Set(orgTree(orgId))
  const reports = submittedIn(tree, weekId)
  const done = new Set(reports.map((r) => r.userId))
  const members = counted(membersOf(tree, weekId), done)
  const children = S.db.orgs
    .filter((o) => o.parentId === orgId)
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'))
    .map((o) => ({ org: o, rollup: S.rollups.find((r) => r.orgId === o.id && r.weekId === weekId) }))
  const saved = S.rollups.find((r) => r.orgId === orgId && r.weekId === weekId)
  const changed = S.db.reports.filter((r) => r.weekId === weekId && tree.has(r.orgId) && r.submittedAt).map((r) => r.updatedAt).sort().pop()
  return {
    org,
    week: weekOut(weekId),
    loadedAt,
    reports: reports.map(reportOut),
    members: members.map(person),
    missing: members.filter((u) => !done.has(u.id)).map(person),
    childTeams: children.map((c) => ({ orgId: c.org.id, name: c.org.name, rollupId: c.rollup?.id ?? null })),
    saved: saved ? rollupOut(saved) : null,
    stale: !!(saved && changed && changed > saved.sourceAt),
    inheritedExcludedItemIds: [...new Set(children.flatMap((c) => c.rollup?.excludedItemIds ?? []))].sort(),
  }
}

interface RollupBody {
  groupBy: 'project' | 'person'
  showNames: boolean
  excludedItemIds: string[]
  projectOrder: string[] | null
  text: string | null
  loadedAt: string | null
}

function saveRollup(me: User, orgId: string, weekId: string, body: RollupBody) {
  requireOrg(me, orgId)
  const now = new Date().toISOString()
  const tree = new Set(orgTree(orgId))
  const valid = new Set(submittedIn(tree, weekId).flatMap((r) => S.db.items.filter((i) => i.reportId === r.id).map((i) => i.id)))
  const prev = S.rollups.find((r) => r.orgId === orgId && r.weekId === weekId)
  const row: RollupRow = {
    id: prev?.id ?? uid('ru'),
    orgId,
    weekId,
    authorId: me.id,
    groupBy: body.groupBy,
    showNames: body.showNames,
    // 그사이 작성자가 고쳐 없어진 줄이나 다른 조직의 줄은 담지 않는다
    excludedItemIds: body.excludedItemIds.filter((id) => valid.has(id)),
    projectOrder: body.projectOrder,
    text: body.text,
    sourceRollupIds: S.db.orgs.filter((o) => o.parentId === orgId).flatMap((o) => S.rollups.filter((r) => r.orgId === o.id && r.weekId === weekId).map((r) => r.id)),
    sourceAt: body.loadedAt && body.loadedAt < now ? body.loadedAt : now,
    savedAt: now,
  }
  S.rollups = [...S.rollups.filter((r) => r !== prev), row]
  return rollupView(me, orgId, weekId)
}

// ---- 구성원 관리 (services/members.py) ----

interface MemberBody {
  name: string
  email: string | null
  position: string
  roles: Role[]
  password?: string
}

const memberOut = (u: User) => ({ ...account(u), loginId: S.contacts[u.id]?.loginId ?? null, email: S.contacts[u.id]?.email ?? null })

function requireOtherAdmin(user: User) {
  if (!user.roles.includes('admin') || !user.active) return
  if (!S.db.users.some((u) => u.id !== user.id && u.active && u.roles.includes('admin'))) throw new Fail(409, '관리자는 한 명 이상 있어야 합니다.', 'LAST_ADMIN')
}

function applyMember(user: User, body: MemberBody) {
  const name = body.name.trim()
  if (!name || !body.roles.length) throw new Fail(422, '입력한 내용이 너무 길거나 형식이 맞지 않아요', 'VALIDATION')
  if (body.email !== null) {
    const email = body.email.trim().toLowerCase()
    const loginId = email.split('@')[0]
    const taken = S.db.users.some((u) => u.id !== user.id && (S.contacts[u.id]?.email === email || S.contacts[u.id]?.loginId === loginId))
    if (taken) throw new Fail(409, '같은 이메일이나 아이디를 쓰는 구성원이 있습니다.', 'MEMBER_DUPLICATED')
    S.contacts[user.id] = { loginId, email }
  }
  user.name = name
  user.position = body.position.trim()
  user.roles = [...body.roles]
}

function memberAction(me: User, method: string, parts: string[], body: unknown) {
  if (!me.roles.includes('admin')) throw new Fail(403, '관리자만 할 수 있습니다.', 'ADMIN_ONLY')
  const [id, action] = parts
  if (!id) {
    if (method === 'GET') return [...S.db.users].sort((a, b) => Number(b.active) - Number(a.active) || personCmp(a, b)).map(memberOut)
    const b = body as MemberBody
    const org = rootOrg()
    if (!org) throw new Fail(404, '소속으로 넣을 조직이 없습니다.', 'ORG_NOT_FOUND')
    const user: User = { id: uid('u'), name: '', position: '', roles: [], active: true }
    applyMember(user, b)
    S.db.users.push(user)
    // 이번 주부터 미제출자에 잡히도록 월요일부터 소속으로 본다
    S.db.memberships.push({ userId: user.id, orgId: org.id, startDate: currentWeekId(), endDate: null })
    return memberOut(user)
  }
  const user = S.db.users.find((u) => u.id === id)
  if (!user) throw new Fail(404, '구성원을 찾을 수 없습니다.', 'MEMBER_NOT_FOUND')
  if (method === 'PUT') {
    const b = body as MemberBody
    if (!b.roles.includes('admin')) requireOtherAdmin(user)
    applyMember(user, b)
    return memberOut(user)
  }
  if (action === 'deactivate') requireOtherAdmin(user)
  if (action === 'activate' || action === 'deactivate') {
    user.active = action === 'activate'
    return memberOut(user)
  }
  if (action === 'reset-password') return undefined
  throw new Fail(404, '찾을 수 없는 주소입니다.', 'NOT_FOUND')
}

// ---- 길 찾기 ----

function route(method: string, path: string, auth: string | null, body: unknown): unknown {
  const [pathname, query = ''] = path.split('?')
  const q = new URLSearchParams(query)
  const parts = pathname.split('/').filter(Boolean)

  if (parts[0] === 'auth') {
    if (parts[1] === 'dev-accounts') return S.db.users.filter((u) => u.active).map(account)
    if (parts[1] === 'dev-login') {
      const user = S.db.users.find((u) => u.id === (body as { userId: string }).userId && u.active)
      if (!user) throw new Fail(401, '예시 계정을 골라 들어가 주세요.', 'INVALID_CREDENTIALS')
      return { accessToken: demoAccountId(user.id) }
    }
    if (parts[1] === 'password') return { accessToken: auth ?? '' }
    throw new Fail(401, '예시 계정을 골라 들어가 주세요.', 'INVALID_CREDENTIALS')
  }

  const me = S.db.users.find((u) => auth === demoAccountId(u.id) && u.active)
  if (!me) throw new Fail(401, '로그인이 필요합니다.', 'LOGIN_REQUIRED')
  const scope = scopeOf(me)

  switch (parts[0]) {
    case 'me':
      if (!parts[1]) return { user: account(me), scope: { kind: scope.orgId ? 'org' : 'self', orgId: scope.orgId }, canWrite: me.roles.includes('writer'), canRollup: !!ledOrg(me), canManageProjects: isManager(me), canSeeMissing: scope.canSeeMissing }
      if (parts[1] === 'reports') {
        if (parts[3] === 'submit' && method === 'POST') return submitReport(me, parts[2], (body as { items: ItemBody[] }).items)
        return myReport(me, parts[2])
      }
      break
    case 'users':
      return (scope.orgId ? membersOf(scope.orgIds, currentWeekId()) : [me]).map(account)
    case 'orgs':
      return [...S.db.orgs].sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name, 'ko'))
    case 'projects': {
      if (!parts[1]) {
        if (method === 'POST') return projectOut(applyProject(null, body as ProjectBody))
        const closed = q.get('includeClosed') === 'true'
        return [...S.db.projects]
          .filter((p) => closed || p.status === 'active')
          .sort((a, b) => Number(a.isCommon) - Number(b.isCommon) || a.status.localeCompare(b.status) || a.client.localeCompare(b.client, 'ko') || a.name.localeCompare(b.name, 'ko'))
          .map(projectOut)
      }
      if (parts[1] === 'import') return importProjects(me, String(body ?? ''), q.get('save') === 'true')
      if (parts[2] === 'participants') {
        const ids = new Set(S.db.reports.filter((r) => S.db.items.some((i) => i.reportId === r.id && i.projectId === parts[1])).map((r) => r.userId))
        return S.db.users.filter((u) => ids.has(u.id) && (!u.roles.includes('admin') || u.roles.includes('writer'))).sort(personCmp).map(person)
      }
      const p = editable(me, parts[1])
      if (parts[2] === 'close' || parts[2] === 'reopen') {
        p.status = parts[2] === 'close' ? 'closed' : 'active'
        return projectOut(p)
      }
      return projectOut(applyProject(p, body as ProjectBody))
    }
    case 'members':
      return memberAction(me, method, parts.slice(1), body)
    case 'reports':
      return searchReports(me, scope, q)
    case 'submission-status':
      return submissionStatus(me, scope, q)
    case 'rollups':
      return method === 'PUT' ? saveRollup(me, parts[1], parts[2], body as RollupBody) : rollupView(me, parts[1], parts[2])
  }
  throw new Fail(404, '찾을 수 없는 주소입니다.', 'NOT_FOUND')
}

/** 요청 하나를 처리한다. 서버처럼 잠깐 걸리고, 결과는 복사본으로 돌려 화면이 저장소를 직접 건드리지 못하게 한다 */
export async function handle(method: string, path: string, auth: string | null, body: unknown): Promise<Res> {
  await new Promise((r) => setTimeout(r, 60))
  try {
    const data = route(method, path, auth, body)
    if (method !== 'GET') persist()
    return { ok: true, data: data === undefined ? undefined : structuredClone(data) }
  } catch (e) {
    if (e instanceof Fail) return { ok: false, status: e.status, message: e.message, code: e.code }
    throw e
  }
}
