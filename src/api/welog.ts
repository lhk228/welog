// 주간보고 API — 주소와 응답 모양. 백엔드 app/schemas.py 와 같다.
import type { GroupBy, Org, Person, Project, Report, ReportItem, Role, Rollup, User } from '../types'
import { request } from './client'

export interface Account extends User {
  orgId: string | null
  orgName: string | null
}

/** 구성원 관리(관리자)에서만 받는 정보 */
export interface Member extends Account {
  loginId: string | null
  email: string | null
}

export interface MemberIn {
  name: string
  /** 비우면 이메일과 아이디를 그대로 둔다 */
  email: string | null
  position: string
  roles: Role[]
}

export interface MeOut {
  user: Account
  scope: { kind: 'self' | 'org'; orgId: string | null }
  canSeeMissing: boolean
}

export type ProjectOut = Omit<Project, 'startDate'> & { startDate: string | null }
export type ProjectIn = Pick<Project, 'client' | 'name' | 'shortName' | 'orgId' | 'startDate' | 'endDate'>

export interface ProjectImport {
  rows: { line: number; client: string; name: string; result: 'new' | 'exists' | 'error'; message: string | null }[]
  saved: boolean
}

export interface WeekOut {
  id: string
  dueAt: string
}

export interface ReportOut extends Report {
  userName: string
  userPosition: string
  items: ReportItem[]
}

export interface MyReportOut {
  week: WeekOut
  report: ReportOut | null
}

export type ReportItemIn = Pick<ReportItem, 'id' | 'projectId' | 'kind' | 'content' | 'parentItemId' | 'plain'>

export interface RollupIn {
  groupBy: GroupBy
  showNames: boolean
  excludedItemIds: string[]
  projectOrder: string[] | null
  text: string | null
  loadedAt: string
}

export interface RollupView {
  loadedAt: string
  reports: ReportOut[]
  members: Person[]
  missing: Person[]
  childTeams: { orgId: string; name: string; rollupId: string | null }[]
  saved: (Omit<Rollup, 'projectOrder'> & { projectOrder: string[] | null }) | null
  stale: boolean
  inheritedExcludedItemIds: string[]
}

const PAGE_SIZE = 200

export const getAccounts = () => request<Account[]>('/auth/dev-accounts', { token: null })
export const login = (loginId: string, password: string) => request<{ accessToken: string }>('/auth/login', { method: 'POST', body: { loginId, password }, token: null })
export const devLogin = (userId: string) => request<{ accessToken: string }>('/auth/dev-login', { method: 'POST', body: { userId }, token: null })

export const changePassword = (currentPassword: string | null, newPassword: string) =>
  request<{ accessToken: string }>('/auth/password', { method: 'POST', body: { currentPassword, newPassword } })

export const getMe = (token: string) => request<MeOut>('/me', { token })
export const getUsers = (token: string) => request<Account[]>('/users', { token })
export const getOrgs = (token: string) => request<Org[]>('/orgs', { token })

export const getProjects = (token?: string) => request<ProjectOut[]>('/projects?includeClosed=true', { token })
export const createProject = (body: ProjectIn) => request<ProjectOut>('/projects', { method: 'POST', body })
export const updateProject = (id: string, body: ProjectIn) => request<ProjectOut>(`/projects/${id}`, { method: 'PUT', body })
export const closeProject = (id: string) => request<ProjectOut>(`/projects/${id}/close`, { method: 'POST' })
export const reopenProject = (id: string) => request<ProjectOut>(`/projects/${id}/reopen`, { method: 'POST' })
export const checkProjectFile = (file: Blob) => request<ProjectImport>('/projects/import', { method: 'POST', body: file })
export const importProjectFile = (file: Blob) => request<ProjectImport>('/projects/import?save=true', { method: 'POST', body: file })
export const getParticipants = (id: string) => request<Person[]>(`/projects/${id}/participants`)

export const getMembers = () => request<Member[]>('/members')
export const createMember = (body: MemberIn & { password: string }) => request<Member>('/members', { method: 'POST', body })
export const updateMember = (id: string, body: MemberIn) => request<Member>(`/members/${id}`, { method: 'PUT', body })
export const setMemberActive = (id: string, active: boolean) => request<Member>(`/members/${id}/${active ? 'activate' : 'deactivate'}`, { method: 'POST' })
export const resetMemberPassword = (id: string, password: string) => request<void>(`/members/${id}/reset-password`, { method: 'POST', body: { password } })

export const getMyReport = (weekId: string) => request<MyReportOut>(`/me/reports/${weekId}`)
export const submitMyReport = (weekId: string, items: ReportItemIn[]) => request<MyReportOut>(`/me/reports/${weekId}/submit`, { method: 'POST', body: { items } })

/** 기간 안의 제출된 보고 전부 */
export async function getReports(weekFrom: string, weekTo: string) {
  const out: ReportOut[] = []
  for (let page = 1; ; page++) {
    const res = await request<{ items: ReportOut[]; total: number }>(`/reports?weekFrom=${weekFrom}&weekTo=${weekTo}&size=${PAGE_SIZE}&page=${page}`)
    out.push(...res.items)
    if (!res.items.length || page * PAGE_SIZE >= res.total) return out
  }
}

export const getSubmissionStatus = (weekFrom: string, weekTo: string) =>
  request<{ week: WeekOut; missing: Person[] }[]>(`/submission-status?weekFrom=${weekFrom}&weekTo=${weekTo}`)

export const getRollup = (orgId: string, weekId: string) => request<RollupView>(`/rollups/${orgId}/${weekId}`)
export const saveRollup = (orgId: string, weekId: string, body: RollupIn) => request<RollupView>(`/rollups/${orgId}/${weekId}`, { method: 'PUT', body })
