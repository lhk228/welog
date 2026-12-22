// 5-2 조회 — 제출된 보고를 개인별·프로젝트별·주차별로 본다. 한 달 단위로 그 달의 모든 주를 보이고, 필터는 주소에 남는다.
import { useState } from 'react'
import type { Report } from '../types'
import { itemsOf, membersOf, orgName, projectLabel, scopeOf, teamOf, userName, useStore, visibleUsers } from '../store'
import { copyText, reportText } from '../rollup'
import { useRoute } from '../route'
import { useToast } from '../toast'
import { Empty, Fold, ReportBody, matchesAll } from '../components'
import { Select } from '../ui/Select'
import { Segmented } from '../ui/Segmented'
import { RollingNumber } from '../ui/RollingNumber'
import { currentWeekId, monthLabel, monthOf, recentMonths, weekShort, weeksOfMonth } from '../week'

const MODES = [
  { value: 'person', label: '개인별' },
  { value: 'project', label: '프로젝트별' },
  { value: 'period', label: '주차별' },
] as const

export default function BrowsePage() {
  const { db, me } = useStore()
  const { params, setParams } = useRoute()
  const scope = scopeOf(db, me)
  const isLead = scope.kind === 'org'

  const mode = (params.get('mode') ?? (isLead ? 'period' : 'person')) as (typeof MODES)[number]['value']
  const months = recentMonths(6)
  const month = months.includes(params.get('month') ?? '') ? params.get('month')! : monthOf(currentWeekId())
  const weekList = weeksOfMonth(month)
  const q = params.get('q') ?? ''
  const withClosed = params.get('closed') === '1'
  const teamFilter = params.get('team') ?? ''
  const [draftQ, setDraftQ] = useState(q)
  const [jump, setJump] = useState('')

  const teams = scope.kind === 'org' ? db.orgs.filter((o) => o.parentId === scope.orgId) : []
  const people = visibleUsers(db, me).filter((u) => !teamFilter || teamOf(db, u.id)?.id === teamFilter)
  const userId = params.get('user') ?? (people.some((u) => u.id === me.id) ? me.id : people[0]?.id ?? '')
  const projects = db.projects.filter((p) => withClosed || p.status === 'active')
  const projectId = params.get('project') ?? projects[0]?.id ?? ''

  const peopleIds = new Set(people.map((u) => u.id))
  const inMonth = new Set(weekList)
  const reports = db.reports.filter((r) => r.status === 'submitted' && peopleIds.has(r.userId) && inMonth.has(r.weekId))
  const hasHit = (r: Report, pid?: string) =>
    !q ||
    matchesAll(
      itemsOf(db, r.id)
        .filter((i) => !pid || i.projectId === pid)
        .map((i) => i.content)
        .join('\n'),
      q,
    )

  const search = () => setParams({ q: draftQ.trim() || undefined })
  const clearSearch = () => {
    setDraftQ('')
    setParams({ q: undefined })
  }
  const reset = () => {
    setDraftQ('')
    setParams({ month: undefined, q: undefined, team: undefined, closed: undefined })
  }

  // 고른 주 위치까지 부드럽게 내려간다 (움직임 줄이기 설정이면 바로 간다)
  const goWeek = (w: string) => {
    setJump(w)
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document.getElementById(`week-${w}`)?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' })
  }

  return (
    <div className="page">
      <div className="page-top">
        <Segmented aria-label="보는 방식" value={mode} options={MODES} onChange={(v) => setParams({ mode: v })} />
        <section className="sheet sheet-filters">
        <div className="filters">
          <label className="filter">
            <span>월</span>
            <Select aria-label="월" value={month} options={months.map((m) => ({ value: m, label: monthLabel(m) }))} onChange={(v) => setParams({ month: v })} />
          </label>
          <label className="filter">
            <span>주로 이동</span>
            <Select
              aria-label="주로 이동"
              value={jump}
              placeholder={`${weekList.length}개 주 중 고르기`}
              options={weekList.map((w) => {
                const s = weekShort(w)
                return { value: w, label: `${s.nth} ${s.range}` }
              })}
              onChange={goWeek}
            />
          </label>
          {teams.length > 0 && (
            <label className="filter">
              <span>파트</span>
              <Select
                aria-label="파트"
                value={teamFilter}
                options={[{ value: '', label: '전체' }, ...teams.map((t) => ({ value: t.id, label: t.name }))]}
                onChange={(v) => setParams({ team: v || undefined, user: undefined })}
              />
            </label>
          )}
          {mode === 'person' && people.length > 1 && (
            <label className="filter">
              <span>사람</span>
              <Select aria-label="사람" value={userId} options={people.map((u) => ({ value: u.id, label: `${u.name} ${u.position}` }))} onChange={(v) => setParams({ user: v })} />
            </label>
          )}
          {mode === 'project' && (
            <>
              <label className="filter">
                <span>프로젝트</span>
                <Select
                  aria-label="프로젝트"
                  value={projectId}
                  options={projects.map((p) => ({ value: p.id, label: projectLabel(db, p.id), description: p.status === 'closed' ? '종료' : undefined }))}
                  onChange={(v) => setParams({ project: v })}
                />
              </label>
              <label className="check">
                <input type="checkbox" checked={withClosed} onChange={(e) => setParams({ closed: e.target.checked ? '1' : undefined })} />
                종료 포함
              </label>
            </>
          )}
          <form
            className="filter grow search"
            role="search"
            onSubmit={(e) => {
              e.preventDefault()
              search()
            }}
          >
            <label htmlFor="kw">키워드 검색</label>
            <div className="search-row">
              <input id="kw" className="input" value={draftQ} placeholder="띄어 쓰면 모두 들어간 보고만 찾아요" onChange={(e) => setDraftQ(e.target.value)} />
              {q && (
                <button type="button" className="btn btn-sub2" onClick={clearSearch}>
                  지우기
                </button>
              )}
              <button type="submit" className="btn btn-main">
                검색
              </button>
            </div>
          </form>
        </div>
        </section>
      </div>

      <div className="page-body">
      <section className="sheet">
        {q && <p className="hint">'{q}' 검색 결과예요. 찾은 줄은 밑줄로 표시해요</p>}

        {mode === 'person' && <PersonView userId={userId} reports={reports} weekList={weekList} q={q} hasHit={hasHit} onReset={reset} />}
        {mode === 'project' && <ProjectView projectId={projectId} reports={reports} weekList={weekList} q={q} hasHit={hasHit} onReset={reset} />}
        {mode === 'period' && <PeriodView people={people} isLead={isLead} reports={reports} weekList={weekList} q={q} hasHit={hasHit} onReset={reset} />}
      </section>
      <p className="foot-note">작성 중인 보고는 제출하기 전까지 다른 사람에게 보이지 않아요</p>
      </div>
    </div>
  )
}

interface ViewProps {
  reports: Report[]
  weekList: string[]
  q: string
  hasHit: (r: Report, pid?: string) => boolean
  onReset: () => void
}

function NoResult({ onReset }: { onReset: () => void }) {
  return (
    <Empty
      title="이 조건에 맞는 보고가 없어요"
      desc="다른 월을 고르거나 키워드를 지워 보세요"
      action={
        <button className="btn btn-sub" onClick={onReset}>
          필터 초기화
        </button>
      }
    />
  )
}

/** 그 달의 모든 주를 보인다 — 보고가 없는 주도 자리를 남겨 '주로 이동'이 늘 닿게 */
function WeekBlock({ w, meta, children }: { w: string; meta?: React.ReactNode; children: React.ReactNode }) {
  return (
    <article className="tl-item" id={`week-${w}`}>
      <h2 className="tl-week">
        <span>{weekShort(w).nth}</span>
        <span className="tl-range">{weekShort(w).range}</span>
        {meta}
      </h2>
      {children}
    </article>
  )
}

function PersonView({ userId, reports, weekList, q, hasHit, onReset }: ViewProps & { userId: string }) {
  const { db } = useStore()
  const toast = useToast()
  const mine = weekList.map((w) => ({ w, r: reports.find((r) => r.userId === userId && r.weekId === w) }))
  if (q && !mine.some((x) => x.r && hasHit(x.r))) return <NoResult onReset={onReset} />
  return (
    <div className="timeline">
      {mine.map(({ w, r }) => (
        <WeekBlock
          key={w}
          w={w}
          meta={
            r && (
              <>
                <span className="meta">{orgName(db, r.orgId)}</span>
                <button className="btn btn-sub2 btn-sm push" onClick={async () => toast((await copyText(reportText(db, r))) ? '엑셀 칸 형식으로 복사했어요' : '복사하지 못했어요')}>
                  엑셀 형식으로 복사
                </button>
              </>
            )
          }
        >
          {!r ? <p className="faint">제출한 보고가 없어요</p> : hasHit(r) ? <ReportBody db={db} report={r} q={q} /> : <p className="faint">키워드가 들어간 내용이 없어요</p>}
        </WeekBlock>
      ))}
    </div>
  )
}

function ProjectView({ projectId, reports, weekList, q, hasHit, onReset }: ViewProps & { projectId: string }) {
  const { db } = useStore()
  const rows = weekList.map((w) => ({ w, list: reports.filter((r) => r.weekId === w && itemsOf(db, r.id).some((i) => i.projectId === projectId) && hasHit(r, projectId)) }))
  if (q && !rows.some((x) => x.list.length)) return <NoResult onReset={onReset} />
  return (
    <div className="timeline">
      {rows.map(({ w, list }) => (
        <WeekBlock key={w} w={w} meta={<span className="meta">{list.length}명</span>}>
          {!list.length && <p className="faint">이 주에는 이 과제 보고가 없어요</p>}
          {list.map((r) => (
            <div key={r.id} className="person-row">
              <p className="person-name">
                {userName(db, r.userId)} <span className="faint">{orgName(db, r.orgId)}</span>
              </p>
              <ReportBody db={db} report={r} onlyProject={projectId} q={q} />
            </div>
          ))}
        </WeekBlock>
      ))}
    </div>
  )
}

function PeriodView({ people, isLead, reports, weekList, q, hasHit, onReset }: ViewProps & { people: { id: string; name: string }[]; isLead: boolean }) {
  const { db, me } = useStore()
  if (!weekList.length) return <NoResult onReset={onReset} />
  const scope = scopeOf(db, me)
  const total = scope.kind === 'org' ? membersOf(db, scope.orgId).filter((u) => people.some((p) => p.id === u.id)) : people
  if (q && !reports.some((r) => hasHit(r))) return <NoResult onReset={onReset} />
  return (
    <div className="timeline">
      {weekList.map((w) => {
        const list = reports.filter((r) => r.weekId === w)
        const shown = list.filter((r) => hasHit(r))
        const missing = total.filter((u) => !list.some((r) => r.userId === u.id))
        return (
          <WeekBlock
            key={w}
            w={w}
            meta={
              isLead && (
                <span className="meta">
                  제출 <RollingNumber value={list.length} />/<RollingNumber value={total.length} />명
                </span>
              )
            }
          >
            {isLead && missing.length > 0 && (
              <p className="missing">
                <span className="chip chip-bad">미제출</span>
                {missing.map((u) => u.name).join(', ')}
              </p>
            )}
            {shown.length === 0 && <p className="faint">{list.length ? '키워드가 들어간 보고가 없어요' : '아직 제출된 보고가 없어요'}</p>}
            {shown.map((r) => (
              <Fold
                key={r.id}
                defaultOpen={!!q || shown.length === 1}
                head={
                  <span className="fold-title">
                    {userName(db, r.userId)} <span className="faint">{orgName(db, r.orgId)}</span>
                    {itemsOf(db, r.id).some((i) => i.kind === 'etc') && <span className="chip chip-note">기타</span>}
                  </span>
                }
              >
                <ReportBody db={db} report={r} q={q} />
              </Fold>
            ))}
          </WeekBlock>
        )
      })}
    </div>
  )
}
