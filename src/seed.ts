// 예시 데이터 — 사람·조직·프로젝트·업무는 모두 지어낸 가상 데이터다.
// 관리자는 시제품용 임시 계정이다.
import type { Db, Report, ReportItem } from './types'
import { currentWeekId, shiftWeek, dueAt } from './week'

let seq = 0
export function uid(prefix: string) {
  seq += 1
  return `${prefix}_${Date.now().toString(36)}${seq.toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

type Plan = Record<string, { done: string[]; plan: string[]; etc?: string[] }>

// 줄 앞에 띄어쓰기 두 칸이 있으면 세부 항목
const OLD_WORK: Record<string, Plan[]> = {
  u_kim: [
    { p_logi: { done: ['관제 대시보드 지도 화면 개발', '  차량 위치 표시·새로고침 주기 설정'], plan: ['관제 대시보드 경보 목록 개발'] } },
    { p_logi: { done: ['관제 대시보드 경보 목록 개발'], plan: ['경보 상세 창 개발', '고객사 중간 점검 자료 준비'] } },
    { p_logi: { done: ['경보 상세 창 개발', '고객사 중간 점검 자료 준비'], plan: ['중간 점검 지적 사항 반영'] }, p_common: { done: ['신규 입사자 개발 환경 세팅 지원'], plan: [], etc: ['12/24(목) 오후 반차'] } },
  ],
  u_park: [
    { p_welog: { done: ['주간보고 엑셀 양식 분석'], plan: ['1단계 기획서 초안 작성'] } },
    { p_welog: { done: ['1단계 기획서 초안 작성', '  작성·조회·취합 화면 구성 정리'], plan: ['기획서 검토 회의'] } },
    { p_welog: { done: ['기획서 검토 회의', 'PoC 화면 시안 작성'], plan: ['PoC 사내 시연'] }, p_logi: { done: ['관제 화면 문구 검수'], plan: [] } },
  ],
  u_choi: [
    { p_logi: { done: ['차량 위치 수집 API 개발'], plan: ['경보 규칙 처리 개발'] } },
    { p_logi: { done: ['경보 규칙 처리 개발'], plan: ['경보 규칙 시험', '  야간 대량 데이터 시험'] } },
    { p_logi: { done: ['경보 규칙 시험', '  야간 대량 데이터 시험 — 처리 지연 2건 발견'], plan: ['처리 지연 원인 분석'], etc: ['처리 지연 원인에 따라 일정이 1주 밀릴 수 있음'] } },
  ],
  u_seo: [
    { p_logi: { done: ['고객사 주간 회의'], plan: ['중간 점검 일정 조율'] }, p_welog: { done: ['킥오프 회의 진행'], plan: [] } },
    { p_logi: { done: ['중간 점검 일정 조율'], plan: ['중간 점검 참석'] } },
    { p_logi: { done: ['중간 점검 참석'], plan: ['2차 개발 범위 협의'] }, p_welog: { done: ['기획서 검토'], plan: ['PoC 시연 참석'] } },
  ],
  u_jung: [
    { p_bot: { done: ['상담 시나리오 30종 정리'], plan: ['답변 품질 평가 기준 작성'] } },
    { p_bot: { done: ['답변 품질 평가 기준 작성'], plan: ['1차 품질 평가'] } },
    { p_bot: { done: ['1차 품질 평가', '  정답률 82%, 오답 유형 분류'], plan: ['오답 유형별 개선안 작성'], etc: ['고객사 담당자 변경 — 새 담당자 연락처 받는 중'] } },
  ],
  u_oh: [
    { p_doc: { done: ['분류 대상 문서 샘플 수집'], plan: ['분류 기준표 작성'] } },
    { p_doc: { done: ['분류 기준표 작성'], plan: ['분류 모델 시험'] }, p_common: { done: ['정보보안 교육 이수'], plan: [] } },
    { p_doc: { done: ['분류 모델 시험'], plan: ['시험 결과 보고서 작성'] } },
  ],
  u_yoon: [
    { p_bot: { done: ['고객사 요구사항 회의'], plan: ['개발 일정 확정'] } },
    { p_bot: { done: ['개발 일정 확정'], plan: ['품질 평가 결과 검토'], etc: ['요구사항 감리 예정(12/15~12/17)'] }, p_doc: { done: ['PoC 범위 협의'], plan: [] } },
    { p_bot: { done: ['품질 평가 결과 검토'], plan: ['개선안 고객사 보고'] } },
  ],
}

// 예전 아홉 명 몫의 업무를 새 작성자 네 명에게 나눠 옮긴다 (같은 주·같은 과제는 이어 붙인다)
const MOVE: Record<string, string[]> = {
  u_yh: ['u_seo', 'u_yoon'],
  u_jw: ['u_park'],
  u_sj: ['u_kim', 'u_choi'],
  u_yj: ['u_jung', 'u_oh'],
}

function merge(plans: Plan[][]): Plan[] {
  return [0, 1, 2].map((w) => {
    const out: Plan = {}
    for (const p of plans) {
      for (const [pid, v] of Object.entries(p[w] ?? {})) {
        const cur = (out[pid] ??= { done: [], plan: [], etc: [] })
        cur.done.push(...v.done)
        cur.plan.push(...v.plan)
        cur.etc!.push(...(v.etc ?? []))
      }
    }
    return out
  })
}

const WORK: Record<string, Plan[]> = Object.fromEntries(Object.entries(MOVE).map(([to, from]) => [to, merge(from.map((f) => OLD_WORK[f]))]))

const TEAM = 'o_team'

// 이번 주 상태 — 제출 / 작성 중 / 미작성
const THIS_WEEK: Record<string, 'submitted' | 'draft' | 'none'> = {
  u_yh: 'submitted', u_jw: 'submitted', u_sj: 'draft', u_yj: 'none',
}

function addLines(items: ReportItem[], reportId: string, projectId: string, kind: 'done' | 'plan' | 'etc', lines: string[], start: number) {
  let order = start
  let parent: string | null = null
  for (const line of lines) {
    const sub = /^\s+/.test(line)
    const id = uid('i')
    items.push({ id, reportId, projectId, kind, content: line.trim(), parentItemId: sub ? parent : null, sortOrder: order++ })
    if (!sub) parent = id
  }
  return order
}

export function makeSeed(): Db {
  const now = currentWeekId()
  const weeks = [shiftWeek(now, -2), shiftWeek(now, -1), now]
  const reports: Report[] = []
  const items: ReportItem[] = []

  for (const [userId, plans] of Object.entries(WORK)) {
    plans.forEach((plan, i) => {
      const weekId = weeks[i]
      const state = i < 2 ? 'submitted' : THIS_WEEK[userId]
      if (state === 'none') return
      const due = dueAt(weekId)
      const at = new Date(Math.min(due.getTime() - 3_600_000 * (i + 2), Date.now() - 60_000)).toISOString()
      const id = uid('r')
      reports.push({
        id, userId, weekId, orgId: TEAM, status: state,
        submittedAt: state === 'submitted' ? at : null, updatedAt: at,
      })
      let order = 0
      for (const [projectId, v] of Object.entries(plan)) {
        order = addLines(items, id, projectId, 'done', v.done, order)
        order = addLines(items, id, projectId, 'plan', v.plan, order)
        order = addLines(items, id, projectId, 'etc', v.etc ?? [], order)
      }
    })
  }

  return {
    users: [
      { id: 'u_ms', name: '정민수', position: '이사', roles: ['groupLead', 'writer'], active: true },
      { id: 'u_yh', name: '최영호', position: '수석', roles: ['teamLead', 'writer'], active: true },
      { id: 'u_jw', name: '김지우', position: '선임', roles: ['writer'], active: true },
      { id: 'u_sj', name: '이서준', position: '선임', roles: ['writer'], active: true },
      { id: 'u_yj', name: '한유진', position: '주임', roles: ['writer'], active: true },
      // 시제품용 임시 관리자 — 보고를 쓰지 않고 취합 인원에도 들지 않는다
      { id: 'u_admin', name: '관리자', position: '', roles: ['admin'], active: true },
    ],
    orgs: [
      { id: 'o_grp', name: '서비스사업부', type: 'group', parentId: null, leaderId: 'u_ms' },
      { id: TEAM, name: '서비스개발팀', type: 'team', parentId: 'o_grp', leaderId: 'u_yh' },
    ],
    memberships: [
      { userId: 'u_ms', orgId: 'o_grp', startDate: '2024-01-01', endDate: null },
      ...Object.keys(MOVE).map((userId) => ({ userId, orgId: TEAM, startDate: '2025-01-01', endDate: null })),
    ],
    projects: [
      { id: 'p_logi', client: '한빛물류공사', name: '스마트물류 관제 플랫폼 구축', shortName: '물류관제', orgId: TEAM, startDate: '2026-09-01', endDate: '2027-03-31', status: 'active', isCommon: false },
      { id: 'p_welog', client: '사내', name: '서비스사업부 주간보고', shortName: '주간보고', orgId: TEAM, startDate: '2026-12-01', endDate: null, status: 'active', isCommon: false },
      { id: 'p_bot', client: '누리시민센터', name: '민원 상담 챗봇 고도화', shortName: '상담챗봇', orgId: TEAM, startDate: '2026-07-01', endDate: '2027-02-28', status: 'active', isCommon: false },
      { id: 'p_doc', client: '한빛기록원', name: '문서 자동분류 시범 구축', shortName: '문서분류', orgId: TEAM, startDate: '2026-11-01', endDate: '2027-01-31', status: 'active', isCommon: false },
      { id: 'p_old', client: '한빛데이터진흥원', name: '2026 상반기 데이터 정비', shortName: '데이터정비', orgId: TEAM, startDate: '2026-01-05', endDate: '2026-06-30', status: 'closed', isCommon: false },
      { id: 'p_common', client: '', name: '공통 업무', shortName: '공통', orgId: 'o_grp', startDate: '', endDate: null, status: 'active', isCommon: true },
    ],
    reports,
    items,
    rollups: [],
  }
}
