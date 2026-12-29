// 브라우저 저장소(localStorage)에 전체 데이터를 담는 PoC 저장소. 백엔드가 생기면 이 파일만 바꾼다.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Db, Org, Project, Report, ReportItem, User } from './types'
import { makeSeed } from './seed'

// 인원 정리·공통 업무 기간 비움(2026-12-21)으로 판을 올렸다 — 옛 예시 데이터가 남아 있어도 새 예시로 시작한다
const KEY = 'welog-poc-v4'
const USER_KEY = 'welog-poc-user-v3'

// 이미 저장된 데이터 이전 — 그룹장(이사)도 보고를 쓰도록 작성자 역할을 더한다. 다른 사람 보고는 그대로 둔다
function migrate(db: Db): Db {
  if (!db.users.some((u) => u.roles.includes('groupLead') && !u.roles.includes('writer'))) return db
  return { ...db, users: db.users.map((u) => (u.roles.includes('groupLead') && !u.roles.includes('writer') ? { ...u, roles: [...u.roles, 'writer'] } : u)) }
}

function load(): Db {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return migrate(JSON.parse(raw) as Db)
  } catch {
    /* 깨진 값이면 예시 데이터로 */
  }
  return makeSeed()
}

interface Store {
  db: Db
  me: User
  setMe: (id: string) => void
  update: (fn: (db: Db) => Db) => void
  reset: () => void
}

const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<Db>(load)
  const [meId, setMeId] = useState(() => localStorage.getItem(USER_KEY) ?? 'u_jw')

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(db))
  }, [db])
  useEffect(() => {
    localStorage.setItem(USER_KEY, meId)
  }, [meId])

  const update = useCallback((fn: (db: Db) => Db) => setDb(fn), [])
  const reset = useCallback(() => setDb(makeSeed()), [])
  const me = db.users.find((u) => u.id === meId) ?? db.users[0]

  const value = useMemo(() => ({ db, me, setMe: setMeId, update, reset }), [db, me, update, reset])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error('StoreProvider 밖에서 썼어요')
  return s
}

// ---- 조회 도우미 ----

export function teamOf(db: Db, userId: string): Org | undefined {
  const m = db.memberships.find((x) => x.userId === userId && !x.endDate)
  return db.orgs.find((o) => o.id === m?.orgId)
}

export function orgName(db: Db, id: string) {
  return db.orgs.find((o) => o.id === id)?.name ?? '알 수 없는 조직'
}

export function userName(db: Db, id: string) {
  return db.users.find((u) => u.id === id)?.name ?? '알 수 없는 사람'
}

export function projectOf(db: Db, id: string): Project | undefined {
  return db.projects.find((p) => p.id === id)
}

/** 엑셀 표기 그대로 '[발주처] 사업명' */
export function projectLabel(db: Db, id: string) {
  const p = projectOf(db, id)
  if (!p) return '알 수 없는 프로젝트'
  return p.client ? `[${p.client}] ${p.name}` : p.name
}

/** 조직과 그 하위 조직 id 들 */
export function orgTree(db: Db, orgId: string): string[] {
  const kids = db.orgs.filter((o) => o.parentId === orgId).flatMap((o) => orgTree(db, o.id))
  return [orgId, ...kids]
}

/** 조직에 지금 소속된 작성자들 (조직장 본인 포함). 그룹장은 작성자 역할을 함께 가져 여기에 든다 — 취합·조회의 분모에는 그 주 보고를 쓴 경우만 센다(rollup.ts collect, BrowsePage ListView) */
export function membersOf(db: Db, orgId: string): User[] {
  const ids = new Set(orgTree(db, orgId))
  return db.users.filter((u) => u.active && u.roles.includes('writer') && db.memberships.some((m) => m.userId === u.id && !m.endDate && ids.has(m.orgId)))
}

export type Scope = { kind: 'self' } | { kind: 'org'; orgId: string }

/** 권한별로 볼 수 있는 범위 — 작성자는 본인, 팀장은 팀, 그룹장은 그룹 */
export function scopeOf(db: Db, me: User): Scope {
  // 관리자는 전체를 읽기만 한다
  if (isAdmin(me)) {
    const root = db.orgs.find((o) => !o.parentId)
    if (root) return { kind: 'org', orgId: root.id }
  }
  const led = db.orgs.find((o) => o.leaderId === me.id)
  if (led && (me.roles.includes('teamLead') || me.roles.includes('groupLead'))) return { kind: 'org', orgId: led.id }
  return { kind: 'self' }
}

export function visibleUsers(db: Db, me: User): User[] {
  const s = scopeOf(db, me)
  return s.kind === 'self' ? [me] : membersOf(db, s.orgId)
}

export const isAdmin = (me: User) => me.roles.includes('admin')

/** 취합은 팀장·그룹장만 — 관리자는 취합 인원도 취합하는 사람도 아니다 */
export const canRollup = (me: User) => me.roles.some((r) => r === 'teamLead' || r === 'groupLead')

export function canManageProjects(me: User) {
  return me.roles.some((r) => r === 'teamLead' || r === 'groupLead' || r === 'admin')
}

export function roleLabel(me: User) {
  if (me.roles.includes('groupLead')) return '그룹장'
  if (me.roles.includes('teamLead')) return '팀장'
  if (me.roles.includes('admin')) return '관리자'
  return '작성자'
}

export function itemsOf(db: Db, reportId: string): ReportItem[] {
  return db.items.filter((i) => i.reportId === reportId).sort((a, b) => a.sortOrder - b.sortOrder)
}

export function reportOf(db: Db, userId: string, weekId: string): Report | undefined {
  return db.reports.find((r) => r.userId === userId && r.weekId === weekId)
}

/** 프로젝트 정렬 — 목록 순서, 공통 업무는 맨 뒤 */
export function projectOrder(db: Db) {
  const ordered = [...db.projects].sort((a, b) => Number(a.isCommon) - Number(b.isCommon))
  return new Map(ordered.map((p, i) => [p.id, i]))
}
