// 기획서 7장 데이터 구조를 그대로 옮긴 타입. 주차(Week)는 표 대신 week.ts 에서 계산한다.

export type Role = 'writer' | 'teamLead' | 'groupLead' | 'admin'

export interface User {
  id: string
  name: string
  position: string
  roles: Role[]
  active: boolean
}

/** 이름만 알면 되는 사람 — 제출 현황·취합 인원 */
export type Person = Pick<User, 'id' | 'name' | 'position'>

export interface Org {
  id: string
  name: string
  type: 'group' | 'team'
  parentId: string | null
  leaderId: string | null
}

export interface Membership {
  userId: string
  orgId: string
  startDate: string
  endDate: string | null
}

export interface Project {
  id: string
  /** 발주처 — 엑셀에서 '[발주처] 사업명'으로 쓰던 앞부분 */
  client: string
  name: string
  shortName: string
  orgId: string
  startDate: string
  endDate: string | null
  status: 'active' | 'closed'
  isCommon: boolean
}

export interface Report {
  id: string
  userId: string
  weekId: string
  /** 작성 당시 소속 팀 — 조직을 옮겨도 당시 기준을 유지한다 */
  orgId: string
  status: 'draft' | 'submitted'
  submittedAt: string | null
  updatedAt: string
}

/** 엑셀 칸의 [금주실적]·[차주계획]·[기타] 세 구획 */
export type ItemKind = 'done' | 'plan' | 'etc'

export interface ReportItem {
  id: string
  reportId: string
  projectId: string
  kind: ItemKind
  content: string
  parentItemId: string | null
  /** 목록이 아닌 줄. 없으면(옛 글) 목록 항목으로 본다 */
  plain?: boolean
  sortOrder: number
}

export type GroupBy = 'project' | 'person'

export interface Rollup {
  id: string
  orgId: string
  weekId: string
  authorId: string
  groupBy: GroupBy
  showNames: boolean
  excludedItemIds: string[]
  /** 미리보기에서 끌어다 놓아 정한 과제 순서 (프로젝트별 묶기). 없으면 목록 순서 */
  projectOrder?: string[]
  /** 직접 다듬은 텍스트. null 이면 자동 생성 텍스트를 쓴다 */
  text: string | null
  sourceRollupIds: string[]
  savedAt: string
}

export interface Db {
  users: User[]
  orgs: Org[]
  memberships: Membership[]
  projects: Project[]
  reports: Report[]
  items: ReportItem[]
  /** 예시 데이터(seed.ts)에만 있다. 화면은 취합본을 서버에서 바로 받는다 */
  rollups?: Rollup[]
}
