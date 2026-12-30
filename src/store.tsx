// 서버에서 받은 자료를 담아 두는 저장소. 화면은 여기 담긴 db 를 읽고, 바꿀 때는 아래 동작을 부른다.
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Db, Org, Person, Project, Report, ReportItem, User } from './types'
import * as api from './api/welog'
import { ApiError, currentToken, errorText, onUnauthorized, setToken } from './api/client'
import { shiftWeek } from './week'

interface Session {
  db: Db
  me: User
  scope: api.MeOut['scope']
  canSeeMissing: boolean
  /** 보고를 볼 수 있는 사람 (조회 화면의 사람 칩) */
  people: User[]
  /** 주차별 제출 마감 시각 */
  dueAt: Record<string, string>
}

type SessionState = { status: 'loading' } | { status: 'anon' } | { status: 'error'; message: string } | { status: 'ready'; session: Session }

interface Actions {
  /** 예시 계정으로 들어간다(공개본 로그인) */
  signInAs: (userId: string) => Promise<User>
  /** 개발용 사용자 바꾸기. beforeSwap 은 새 사용자로 바뀌기 직전에 불린다 */
  switchUser: (userId: string, beforeSwap: () => void) => Promise<void>
  signOut: () => void
  retry: () => void
  loadProjects: () => Promise<void>
  /** 저장한 프로젝트의 id 를 돌려준다 */
  saveProject: (id: string | undefined, body: api.ProjectIn) => Promise<string>
  setProjectStatus: (id: string, status: Project['status']) => Promise<void>
  /** 내 보고 — 그 주와, '지난주 계획 불러오기'에 쓸 지난주 */
  loadMyReport: (weekId: string) => Promise<void>
  /** userId 는 쓰던 사람. 그사이 다른 사용자로 바뀌었으면 제출하지 않는다 */
  submitMyReport: (userId: string, weekId: string, items: ReportItem[]) => Promise<void>
  /** 기간 안의 제출된 보고를 담고, 주차별 미제출자를 돌려준다 */
  loadReports: (weekFrom: string, weekTo: string) => Promise<Record<string, Person[]>>
  loadRollup: (orgId: string, weekId: string) => Promise<api.RollupView>
  /** 구성원을 바꾼 뒤 이름·권한·소속을 다시 받는다 */
  refreshPeople: () => Promise<void>
}

const Ctx = createContext<{ state: SessionState; actions: Actions } | null>(null)

/** 제출하려는 사이 로그인한 사용자가 바뀌었다 */
export const SESSION_CHANGED = 'SESSION_CHANGED'

const toProject = (p: api.ProjectOut): Project => ({ ...p, startDate: p.startDate ?? '' })

const toUser = ({ id, name, position, roles, active }: api.Account): User => ({ id, name, position, roles, active })

/** 받은 보고로 바꿔 담는다. drop 에 걸리는 옛 보고는 버린다 */
function mergeReports(db: Db, incoming: api.ReportOut[], drop: (r: Report) => boolean): Db {
  const ids = new Set(incoming.map((r) => r.id))
  const gone = new Set(db.reports.filter((r) => ids.has(r.id) || drop(r)).map((r) => r.id))
  // 지금 팀에 없는 사람의 지난 보고에도 이름이 보이게
  const users = new Map(db.users.map((u) => [u.id, u]))
  for (const r of incoming) if (!users.has(r.userId)) users.set(r.userId, { id: r.userId, name: r.userName, position: r.userPosition, roles: [], active: false })
  return {
    ...db,
    users: [...users.values()],
    reports: [
      ...db.reports.filter((r) => !gone.has(r.id)),
      ...incoming.map(({ id, userId, weekId, orgId, status, submittedAt, updatedAt }) => ({ id, userId, weekId, orgId, status, submittedAt, updatedAt })),
    ],
    items: [...db.items.filter((i) => !gone.has(i.reportId)), ...incoming.flatMap((r) => r.items)],
  }
}

/** 로그인 직후 모든 화면이 함께 쓰는 자료를 받는다 */
async function openSession(token: string): Promise<Session> {
  const [mine, accounts, orgs, projects] = await Promise.all([api.getMe(token), api.getUsers(token), api.getOrgs(token), api.getProjects(token)])
  const me = toUser(mine.user)
  const known = [mine.user, ...accounts.filter((a) => a.id !== me.id)]
  return {
    me,
    scope: mine.scope,
    canSeeMissing: mine.canSeeMissing,
    people: accounts.map(toUser),
    dueAt: {},
    db: {
      users: known.map(toUser),
      orgs,
      memberships: known.flatMap((a) => (a.orgId ? [{ userId: a.id, orgId: a.orgId, startDate: '', endDate: null }] : [])),
      projects: projects.map(toProject),
      reports: [],
      items: [],
    },
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>(() => (currentToken() ? { status: 'loading' } : { status: 'anon' }))
  const [attempt, setAttempt] = useState(0)
  // 지금 로그인한 사람 — 기다리는 사이 사용자가 바뀌면 옛 응답을 버린다
  const userId = useRef<string | null>(null)
  // 제출은 누른 순서대로 하나씩 보낸다 — 먼저 낸 것이 늦게 도착해 나중 것을 덮지 않게
  const writes = useRef<Promise<unknown>>(Promise.resolve())

  const actions = useMemo<Actions>(() => {
    const enter = (token: string, session: Session) => {
      setToken(token)
      userId.current = session.me.id
      setState({ status: 'ready', session })
    }
    const patch = (owner: string | null, fn: (s: Session) => Session) =>
      setState((cur) => (cur.status === 'ready' && cur.session.me.id === owner ? { ...cur, session: fn(cur.session) } : cur))
    const patchDb = (owner: string | null, fn: (db: Db) => Db) => patch(owner, (s) => ({ ...s, db: fn(s.db) }))
    const putProject = (owner: string | null, p: api.ProjectOut) =>
      patchDb(owner, (db) => {
        const next = toProject(p)
        return { ...db, projects: db.projects.some((x) => x.id === next.id) ? db.projects.map((x) => (x.id === next.id ? next : x)) : [...db.projects, next] }
      })
    const putMine = (owner: string | null, list: api.MyReportOut[]) => {
      const weeks = new Set(list.map((x) => x.week.id))
      patch(owner, (s) => ({
        ...s,
        dueAt: { ...s.dueAt, ...Object.fromEntries(list.map((x) => [x.week.id, x.week.dueAt])) },
        db: mergeReports(s.db, list.flatMap((x) => (x.report ? [x.report] : [])), (r) => r.userId === owner && weeks.has(r.weekId)),
      }))
    }
    const loadProjects = async () => {
      const owner = userId.current
      const projects = (await api.getProjects()).map(toProject)
      patchDb(owner, (db) => ({ ...db, projects }))
    }

    return {
      signInAs: async (id) => {
        const { accessToken } = await api.devLogin(id)
        const session = await openSession(accessToken)
        enter(accessToken, session)
        return session.me
      },
      switchUser: async (id, beforeSwap) => {
        const { accessToken } = await api.devLogin(id)
        const session = await openSession(accessToken)
        beforeSwap()
        enter(accessToken, session)
      },
      signOut: () => {
        setToken(null)
        userId.current = null
        setState({ status: 'anon' })
      },
      retry: () => {
        setState({ status: 'loading' })
        setAttempt((n) => n + 1)
      },
      loadProjects,
      saveProject: async (id, body) => {
        const owner = userId.current
        const saved = await (id ? api.updateProject(id, body) : api.createProject(body))
        putProject(owner, saved)
        return saved.id
      },
      setProjectStatus: async (id, status) => {
        const owner = userId.current
        putProject(owner, await (status === 'closed' ? api.closeProject(id) : api.reopenProject(id)))
      },
      loadMyReport: async (weekId) => {
        const owner = userId.current
        await writes.current
        const [now, last] = await Promise.all([api.getMyReport(weekId), api.getMyReport(shiftWeek(weekId, -1)), loadProjects()])
        putMine(owner, [now, last])
      },
      submitMyReport: async (owner, weekId, items) => {
        const body = items.map(({ id, projectId, kind, content, parentItemId, plain }) => ({ id, projectId, kind, content, parentItemId, plain: !!plain }))
        const run = writes.current.then(() => {
          if (userId.current !== owner) throw new ApiError('로그인한 사용자가 바뀌어 제출하지 않았어요', 0, SESSION_CHANGED)
          return api.submitMyReport(weekId, body)
        })
        writes.current = run.catch(() => undefined)
        putMine(owner, [await run])
      },
      loadReports: async (weekFrom, weekTo) => {
        const owner = userId.current
        const [reports, status] = await Promise.all([api.getReports(weekFrom, weekTo), api.getSubmissionStatus(weekFrom, weekTo), loadProjects()])
        patchDb(owner, (db) => mergeReports(db, reports, (r) => r.status === 'submitted' && r.weekId >= weekFrom && r.weekId <= weekTo))
        return Object.fromEntries(status.map((s) => [s.week.id, s.missing]))
      },
      loadRollup: async (orgId, weekId) => {
        const owner = userId.current
        const [view] = await Promise.all([api.getRollup(orgId, weekId), loadProjects()])
        patchDb(owner, (db) => mergeReports(db, view.reports, () => false))
        return view
      },
      refreshPeople: async () => {
        const owner = userId.current
        const token = currentToken()
        if (!token) return
        const next = await openSession(token)
        patch(owner, (s) => {
          const known = new Set(next.db.users.map((u) => u.id))
          // 불러 둔 보고와, 지금 목록에 없는 사람의 이름은 남긴다
          const users = [...next.db.users, ...s.db.users.filter((u) => !known.has(u.id))]
          return { ...next, dueAt: s.dueAt, db: { ...next.db, users, reports: s.db.reports, items: s.db.items } }
        })
      },
    }
  }, [])

  // 새로고침하면 남아 있는 토큰으로 이어서 연다
  useEffect(() => {
    const token = currentToken()
    if (!token) return
    let live = true
    openSession(token).then(
      (session) => {
        if (!live) return
        userId.current = session.me.id
        setState({ status: 'ready', session })
      },
      (e: unknown) => {
        if (!live) return
        if (e instanceof ApiError && e.status === 401) actions.signOut()
        else setState({ status: 'error', message: errorText(e) })
      },
    )
    return () => {
      live = false
    }
  }, [attempt, actions])

  useEffect(() => {
    onUnauthorized(actions.signOut)
    return () => onUnauthorized(null)
  }, [actions])

  const value = useMemo(() => ({ state, actions }), [state, actions])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

/** 로그인 상태 — 로그인 전에도 쓸 수 있다 */
export function useSession() {
  const s = useContext(Ctx)
  if (!s) throw new Error('StoreProvider 밖에서 썼어요')
  return s
}

/** 로그인한 뒤의 화면이 쓰는 자료와 동작 */
export function useStore() {
  const { state, actions } = useSession()
  if (state.status !== 'ready') throw new Error('로그인하기 전에 썼어요')
  return { ...state.session, ...actions }
}

// ---- 조회 도우미 ----

export function teamOf(db: Db, userId: string): Org | undefined {
  const m = db.memberships.find((x) => x.userId === userId && !x.endDate)
  return db.orgs.find((o) => o.id === m?.orgId)
}

/** 이끄는 조직 — 따로 맡은 조직이 없으면 소속 조직을 맡는다. 팀 없이 그룹에 바로 속한 팀장은 맡은 조직이 없다. 서버의 led_org 와 같은 규칙 */
export function ledOrg(db: Db, me: User): Org | undefined {
  const isGroupLead = me.roles.includes('groupLead')
  if (!isGroupLead && !me.roles.includes('teamLead')) return undefined
  const led = db.orgs.find((o) => o.leaderId === me.id)
  if (led) return led
  const org = teamOf(db, me.id)
  return org?.type === 'group' && !isGroupLead ? undefined : org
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

export const isAdmin = (me: User) => me.roles.includes('admin')

/** 취합은 맡은 조직이 있는 팀장·그룹장만 — 관리자는 취합 인원도 취합하는 사람도 아니다 */
export const canRollup = (db: Db, me: User) => !!ledOrg(db, me)

export function canManageProjects(me: User) {
  return me.roles.some((r) => r === 'teamLead' || r === 'groupLead' || r === 'admin')
}

export function roleLabel(me: User) {
  if (me.roles.includes('groupLead')) return '그룹장'
  if (me.roles.includes('teamLead')) return '팀장'
  if (me.roles.includes('admin')) return '관리자'
  return me.roles.includes('writer') ? '작성자' : '권한 없음'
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
