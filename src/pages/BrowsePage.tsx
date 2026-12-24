// 5-2 조회 — 제출된 보고를 개인별·프로젝트별·주차별로 본다. 기본은 한 주씩(좌우 단추로 넘김), '월별로 보기'면 그 달의 모든 주를 한눈에.
// 주·사람을 넘기면 넘긴 방향으로 본문이 미끄러져 들어온다. 필터는 주소에 남는다.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Report } from '../types'
import { itemsOf, membersOf, orgName, scopeOf, teamOf, userName, useStore, visibleUsers } from '../store'
import { copyExcelCell, reportText } from '../rollup'
import { useRoute } from '../route'
import { useToast } from '../toast'
import { Collapse, Empty, Fold, FoldAll, ReportBody, matchesAll, useFoldState } from '../components'
import { ChipFilter } from '../ui/ChipFilter'
import { IN_DELAY, swipeBack } from '../swipe'
import { staggerIn } from '../stagger'
import { Select } from '../ui/Select'
import { Segmented } from '../ui/Segmented'
import { RollingNumber } from '../ui/RollingNumber'
import { currentWeekId, monthOf, recentMonths, shiftWeek, weekShort, weeksOfMonth } from '../week'
import { ChevronLeft, ChevronRight, CollapseAll, Copy, ExpandAll } from '../ui/Icons'

const MODES = [
  { value: 'person', label: '개인별' },
  { value: 'project', label: '프로젝트별' },
  { value: 'period', label: '주차별' },
] as const

const VIEWS = [
  { value: 'week', label: '주별' },
  { value: 'month', label: '월별' },
] as const

export default function BrowsePage() {
  const { db, me } = useStore()
  const { params, setParams } = useRoute()
  const scope = scopeOf(db, me)
  const isLead = scope.kind === 'org'

  const mode = (params.get('mode') ?? (isLead ? 'period' : 'person')) as (typeof MODES)[number]['value']
  const view = params.get('view') === 'month' ? 'month' : 'week'
  // 고를 수 있는 기간 — 최근 18개월(해가 바뀌어도 지난해를 고를 수 있게)
  const months = recentMonths(18)
  const thisWeek = currentWeekId()
  // 넘겨 볼 수 있는 맨 앞 주 — 고를 수 있는 가장 오래된 달의 첫 주
  const firstWeek = weeksOfMonth(months[months.length - 1]).at(-1) ?? thisWeek
  const rawWeek = params.get('week') ?? thisWeek
  const week = rawWeek > thisWeek ? thisWeek : rawWeek < firstWeek ? firstWeek : rawWeek
  const month = view === 'week' ? monthOf(week) : months.includes(params.get('month') ?? '') ? params.get('month')! : monthOf(thisWeek)
  // 한 주씩 볼 때는 그 주 하나, 월별로 볼 때는 그 달의 1주차부터 차례로
  const weekList = view === 'week' ? [week] : [...weeksOfMonth(month)].reverse()
  const year = month.slice(0, 4)
  const years = [...new Set(months.map((m) => m.slice(0, 4)))]
  const withClosed = params.get('closed') === '1'
  const teamFilter = params.get('team') ?? ''
  // 키워드는 칠 때마다 바로 거른다 — 주소에는 잠깐 멈췄을 때만 남긴다
  const [draftQ, setDraftQ] = useState(params.get('q') ?? '')
  const q = draftQ.trim()
  const urlQ = params.get('q') ?? ''
  useEffect(() => {
    if (q === urlQ) return
    const t = window.setTimeout(() => setParams({ q: q || undefined }), 400)
    return () => clearTimeout(t)
  }, [q, urlQ, setParams])
  // 모두 펼치기·모두 접기 — 기본은 모두 펼침
  const [foldAll, setFoldAll] = useState({ open: true, v: 0 })

  const teams = scope.kind === 'org' ? db.orgs.filter((o) => o.parentId === scope.orgId) : []
  const people = visibleUsers(db, me).filter((u) => !teamFilter || teamOf(db, u.id)?.id === teamFilter)
  const userId = params.get('user') ?? (people.some((u) => u.id === me.id) ? me.id : people[0]?.id ?? '')
  const userIdx = Math.max(0, people.findIndex((u) => u.id === userId))
  const projects = db.projects.filter((p) => withClosed || p.status === 'active')
  // 'all' 이면 모든 프로젝트
  const projectId = params.get('project') ?? 'all'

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

  const clearSearch = () => {
    setDraftQ('')
    setParams({ q: undefined })
  }
  const reset = () => {
    setDraftQ('')
    setParams({ month: undefined, q: undefined, team: undefined, closed: undefined })
  }

  // 기간(주·월·해)을 바꿀 때는 결과 카드 안에서만 블러 페이드 전환(아틀라스 125를 줄인 것) — 이때는 다른 미끄러짐을 쓰지 않는다
  const viaSwipe = useRef(false)
  const periodChange = (patch: Record<string, string | undefined>) => {
    // 지난 기간으로 가면 prev, 앞으로 가면 next
    const targetWeek = 'week' in patch ? (patch.week ?? thisWeek) : undefined
    const goingBack = targetWeek !== undefined ? targetWeek < week : (patch.month ?? month) < month
    swipeBack('.stage .result-sheet > .slide-swap', goingBack ? 'prev' : 'next')
    viaSwipe.current = true
    setParams(patch)
  }

  /** 해를 바꾸면 — 그해의 같은 달(없으면 그해 마지막 달), 한 주씩 볼 때는 그 달의 마지막 주로 */
  const pickYear = (y: string) => {
    const inYear = months.filter((m) => m.startsWith(y))
    const m = inYear.find((x) => x.slice(5) === month.slice(5)) ?? inYear[0]
    if (!m) return
    if (view === 'month') return periodChange({ month: m })
    const w = weeksOfMonth(m)[0]
    periodChange({ week: w && w !== thisWeek ? w : undefined })
  }
  const yearSelect = (
    <Select aria-label="년도" value={year} options={years.map((y) => ({ value: y, label: `${y}년` }))} onChange={pickYear} />
  )

  const viewToggle = (
    <Segmented aria-label="주별·월별" value={view} options={VIEWS} onChange={(v) => setParams({ view: v === 'month' ? 'month' : undefined, month: v === 'month' ? monthOf(week) : undefined })} />
  )

  const stepWeek = (n: number) => periodChange({ week: shiftWeek(week, n) === thisWeek ? undefined : shiftWeek(week, n) })

  // 넘긴 방향 — 사람을 넘기면 다음이면 오른쪽에서, 이전이면 왼쪽에서 들어온다
  const navKey = [view, mode, view === 'week' ? week : month, mode === 'person' ? userId : '', mode === 'project' ? projectId : '', teamFilter, withClosed].join('|')
  const last = useRef({ key: navKey, week, userIdx })
  const dir = useRef<'next' | 'prev' | undefined>(undefined)
  // 순차 등장(아틀라스 120) — 처음 열 때와 조건이 바뀔 때 목록 요소가 하나씩 차례로
  const stagger = useRef<number | null>(0)
  if (last.current.key !== navKey) {
    const p = last.current
    const onlyWeek = navKey.replace(week, '') === p.key.replace(p.week, '') && week !== p.week
    dir.current = viaSwipe.current ? undefined : onlyWeek ? (week > p.week ? 'next' : 'prev') : userIdx !== p.userIdx && mode === 'person' ? (userIdx > p.userIdx ? 'next' : 'prev') : undefined
    // 보기·조건이 바뀌면 통째로 흐려졌다 또렷해지는 대신 목록 요소가 차례로 나타난다. 기간 전환이면 옛 사본이 빠진 뒤 시작
    stagger.current = dir.current ? null : viaSwipe.current ? IN_DELAY : 0
    last.current = { key: navKey, week, userIdx }
    viaSwipe.current = false
  }
  useLayoutEffect(() => {
    const delay = stagger.current
    stagger.current = null
    if (delay !== null) staggerIn(document.querySelectorAll('.stage .slide-swap .timeline :is(.tl-week, .missing, .person-name, .fold-head, .proj-group, p.faint)'), delay)
  }, [navKey])
  const ws = weekShort(week)

  return (
    <div className="page">
      <div className="page-top">
        <section className="sheet sheet-filters">
        {/* 위 카드에는 기간과 팀만 — 보는 방식·검색·칩은 결과 카드 맨 위로 */}
        <div className="filters">
          {/* 주별/월별 토글은 한 몸으로 — 갈래마다 따로 그리면 바꿀 때마다 새로 생겨 옮겨 가는 움직임이 없어진다 */}
          <div className="filter">
            <span>기간</span>
            <div className="row period-row">
              {yearSelect}
              {viewToggle}
              {view === 'month' ? (
                <Select
                  aria-label="월"
                  value={month}
                  options={months.filter((m) => m.startsWith(year)).map((m) => ({ value: m, label: `${Number(m.slice(5))}월` }))}
                  onChange={(v) => periodChange({ month: v })}
                />
              ) : (
                <div className="stepper" role="group" aria-label="주 넘기기">
                  <button type="button" className="btn btn-sub2 btn-icon" aria-label="이전 주" disabled={week <= firstWeek} onClick={() => stepWeek(-1)}>
                    <ChevronLeft />
                  </button>
                  <span className="stepper-label" aria-live="polite">
                    {Number(month.slice(5))}월 {ws.nth}
                    <span className="stepper-sub">{ws.range}</span>
                  </span>
                  <button type="button" className="btn btn-sub2 btn-icon" aria-label="다음 주" disabled={week >= thisWeek} onClick={() => stepWeek(1)}>
                    <ChevronRight />
                  </button>
                </div>
              )}
            </div>
          </div>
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
        </div>
        </section>
      </div>

      <div className="page-body">
      <section className="sheet result-sheet">
        {/* 결과 카드 맨 위 필터 줄 — 기간을 넘겨도 이 줄은 서 있고 아래 내용만 바뀐다 */}
        <div className="result-filters">
          <Segmented aria-label="보는 방식" value={mode} options={MODES} onChange={(v) => setParams({ mode: v })} />
          {mode === 'person' && people.length > 1 && (
            <div className="filter-chips">
              <ChipFilter aria-label="사람" value={userId} options={people.map((u) => ({ value: u.id, label: `${u.name} ${u.position}` }))} onChange={(v) => setParams({ user: v })} />
            </div>
          )}
          {mode === 'project' && (
            <>
              <div className="filter-chips">
                <ChipFilter
                  aria-label="프로젝트"
                  value={projectId}
                  options={[{ value: 'all', label: '전체' }, ...projects.map((p) => ({ value: p.id, label: p.shortName || p.name, dim: p.status === 'closed' }))]}
                  onChange={(v) => setParams({ project: v })}
                />
              </div>
              <label className="check">
                <input type="checkbox" checked={withClosed} onChange={(e) => setParams({ closed: e.target.checked ? '1' : undefined })} />
                종료 포함
              </label>
            </>
          )}
          <form className="search" role="search" onSubmit={(e) => e.preventDefault()}>
            <div className="search-row">
              <input id="kw" className="input" type="search" aria-label="키워드 검색" value={draftQ} placeholder="키워드 검색" title="띄어 쓰면 모두 들어간 보고만 걸러요" onChange={(e) => setDraftQ(e.target.value)} />
              {draftQ && (
                <button type="button" className="btn btn-sub2" onClick={clearSearch}>
                  지우기
                </button>
              )}
            </div>
          </form>
          {/* 모두 접기·펼치기 — 화살표만, 필터 줄 끝에. 펼쳐져 있으면 모두 접고, 접혀 있으면 모두 펼친다 */}
          <button
            type="button"
            className="btn btn-bare btn-icon fold-all"
            data-open={foldAll.open}
            aria-label={foldAll.open ? '모두 접기' : '모두 펼치기'}
            title={foldAll.open ? '모두 접기' : '모두 펼치기'}
            onClick={() => setFoldAll((f) => ({ open: !f.open, v: f.v + 1 }))}
          >
            <CollapseAll className="ic fa-collapse" />
            <ExpandAll className="ic fa-expand" />
          </button>
        </div>
        {q && <p className="hint">'{q}' 검색 결과예요. 찾은 줄은 밑줄, 찾은 글자는 색으로 표시해요</p>}
        <div key={navKey} className="slide-swap" data-dir={dir.current}>
          <FoldAll.Provider value={foldAll}>
            {mode === 'person' && <PersonView userId={userId} reports={reports} weekList={weekList} q={q} hasHit={hasHit} onReset={reset} />}
            {mode === 'project' && <ProjectView projectId={projectId} reports={reports} weekList={weekList} q={q} hasHit={hasHit} onReset={reset} />}
            {mode === 'period' && <PeriodView people={people} isLead={isLead} reports={reports} weekList={weekList} q={q} hasHit={hasHit} onReset={reset} />}
          </FoldAll.Provider>
        </div>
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
      desc="다른 주나 월을 고르거나 키워드를 지워 보세요"
      action={
        <button className="btn btn-sub" onClick={onReset}>
          필터 초기화
        </button>
      }
    />
  )
}

/** 한 주 묶음 — 머리는 민트 띠, 보고가 없는 주도 자리를 남긴다 */
function WeekBlock({ w, meta, children }: { w: string; meta?: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useFoldState(true)
  return (
    <article className="tl-item" id={`week-${w}`}>
      <h2 className="tl-week">
        <button type="button" className="tl-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <span className={`caret${open ? ' open' : ''}`}>
            <ChevronRight />
          </span>
          <span>{weekShort(w).nth}</span>
          <span className="tl-range">{weekShort(w).range}</span>
        </button>
        {meta}
      </h2>
      <Collapse open={open}>{children}</Collapse>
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
                <button
                  className="btn btn-sub2 btn-icon push"
                  aria-label="엑셀 형식으로 복사"
                  title="엑셀 형식으로 복사"
                  onClick={async () => toast((await copyExcelCell(reportText(db, r))) ? '엑셀 칸 형식으로 복사했어요. 엑셀 칸을 고르고 붙여 넣으세요' : '복사하지 못했어요')}
                >
                  <Copy />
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
  const all = projectId === 'all'
  const pid = all ? undefined : projectId
  const rows = weekList.map((w) => ({ w, list: reports.filter((r) => r.weekId === w && (all || itemsOf(db, r.id).some((i) => i.projectId === projectId)) && hasHit(r, pid)) }))
  if (q && !rows.some((x) => x.list.length)) return <NoResult onReset={onReset} />
  return (
    <div className="timeline">
      {rows.map(({ w, list }) => (
        <WeekBlock key={w} w={w} meta={<span className="meta">{list.length}명</span>}>
          {!list.length && <p className="faint">{all ? '이 주에는 보고가 없어요' : '이 주에는 이 과제 보고가 없어요'}</p>}
          {list.map((r) => (
            <div key={r.id} className="person-row">
              <p className="person-name">
                {userName(db, r.userId)} <span className="faint">{orgName(db, r.orgId)}</span>
              </p>
              <ReportBody db={db} report={r} onlyProject={pid} q={q} />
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
                defaultOpen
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
