// 5-2 조회 — 제출된 보고를 최신 주차부터 내려가는 목록(기본) 또는 프로젝트별 표로 본다. 두 보기는 같은 데이터·같은 필터
// (기간·키워드·정렬·파트·사람·프로젝트 칩)를 쓰고, 사람·프로젝트 묶음은 접힌 채 시작한다. 기본 기간은 이번 주, '월별'이면 한 달씩. 필터는 주소에 남는다.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Person, Report } from '../types'
import { itemsOf, orgName, orgTree, teamOf, userName, useStore } from '../store'
import { copyExcelCell, reportText } from '../rollup'
import { useRoute } from '../route'
import { useToast } from '../toast'
import { useLoad } from '../useLoad'
import { Collapse, Empty, Fold, FoldAll, KindLines, LoadNotice, ReportBody, matchesAll, useFoldState } from '../components'
import { ProjectName } from '../ui/ProjectName'
import { ChipFilter } from '../ui/ChipFilter'
import { Combobox } from '../ui/Combobox'
import { IN_DELAY, swipeBack } from '../swipe'
import { staggerIn } from '../stagger'
import { SWITCH_DIM_MS, captureItems, dimText, playItems, reducedMotion } from '../itemflip'
import { Select } from '../ui/Select'
import { Segmented } from '../ui/Segmented'
import { RollingNumber } from '../ui/RollingNumber'
import { currentWeekId, monthOf, recentMonths, shiftWeek, weekShort, weeksOfMonth } from '../week'
import { ChevronLeft, ChevronRight, Copy, ExpandAll, FolderIcon, ListIcon, PeopleIcon, SortNewIcon, SortOldIcon, TableIcon, TeamIcon } from '../ui/Icons'
import { SwapLabel } from '../ui/SwapLabel'

// 보기 — 최신 주차부터 내려가는 목록(기본)과 프로젝트별 표. 두 보기는 같은 데이터·같은 필터를 쓴다
const DISPLAYS = [
  { value: 'list', label: '목록', icon: <ListIcon /> },
  { value: 'table', label: '프로젝트별 표', icon: <TableIcon /> },
] as const
type Display = (typeof DISPLAYS)[number]['value']

// 정렬 — 최신 주차부터(기본) / 오래된 주차부터
const SORTS = [
  { value: 'new', label: '최신순', icon: <SortNewIcon /> },
  { value: 'old', label: '오래된순', icon: <SortOldIcon /> },
] as const

const VIEWS = [
  { value: 'week', label: '주별' },
  { value: 'month', label: '월별' },
] as const

export default function BrowsePage() {
  const { db, scope, canSeeMissing, people: visible, loadReports } = useStore()
  const { params, setParams } = useRoute()

  const display: Display = params.get('show') === 'table' ? 'table' : 'list'
  // 기본은 이번 주 — 한 주씩 넘겨 본다. '월별'이면 그 달의 최신 주차부터 차례로 내려간다
  const view = params.get('view') === 'month' ? 'month' : 'week'
  // 고를 수 있는 기간 — 최근 18개월(해가 바뀌어도 지난해를 고를 수 있게)
  const months = recentMonths(18)
  const thisWeek = currentWeekId()
  // 넘겨 볼 수 있는 맨 앞 주 — 고를 수 있는 가장 오래된 달의 첫 주
  const firstWeek = weeksOfMonth(months[months.length - 1]).at(-1) ?? thisWeek
  const rawWeek = params.get('week') ?? thisWeek
  const week = rawWeek > thisWeek ? thisWeek : rawWeek < firstWeek ? firstWeek : rawWeek
  const month = view === 'week' ? monthOf(week) : months.includes(params.get('month') ?? '') ? params.get('month')! : monthOf(thisWeek)
  // 한 주씩 볼 때는 그 주 하나, 월별로 볼 때는 그 달의 최신 주차부터
  const sort: 'new' | 'old' = params.get('sort') === 'old' ? 'old' : 'new'
  const weekList = view === 'week' ? [week] : sort === 'old' ? [...weeksOfMonth(month)].reverse() : weeksOfMonth(month)
  // 기간 단위로 받아 두고, 사람·프로젝트·키워드는 받은 것 안에서 바로 거른다
  const [weekFrom, weekTo] = [[...weekList].sort()[0], [...weekList].sort().at(-1)!]
  const [missing, setMissing] = useState<Record<string, Person[]>>({})
  const { state: load, retry } = useLoad(`${weekFrom}|${weekTo}`, async () => {
    const got = await loadReports(weekFrom, weekTo)
    setMissing((m) => ({ ...m, ...got }))
  })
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
  // 모두 펼치기·모두 접기 — 기본은 사람·프로젝트 묶음이 접힌 채(주 띠만 열림)
  const [foldAll, setFoldAll] = useState({ open: false, v: 0 })

  const teams = scope.orgId ? db.orgs.filter((o) => o.parentId === scope.orgId) : []
  const people = visible.filter((u) => !teamFilter || teamOf(db, u.id)?.id === teamFilter)
  // 'all' 이면 모든 사람
  const userId = params.get('user') && people.some((u) => u.id === params.get('user')) ? params.get('user')! : 'all'
  const projects = db.projects.filter((p) => withClosed || p.status === 'active')
  // 'all' 이면 모든 프로젝트
  // 주소에는 쉼표로 이어 담는다(project=a,b). 목록에 없는 것(종료 숨김 등)은 걸러서 본다
  const projectIds = (params.get('project') ?? '').split(',').filter((id) => projects.some((p) => p.id === id))
  const projectKey = projectIds.join(',')

  const inMonth = new Set(weekList)
  // 볼 수 있는 보고만 서버가 준다. 파트는 작성 당시 소속으로 거른다
  const teamOrgs = teamFilter ? new Set(orgTree(db, teamFilter)) : null
  const reports = db.reports.filter((r) => r.status === 'submitted' && inMonth.has(r.weekId) && (!teamOrgs || teamOrgs.has(r.orgId)))
  const peopleIds = new Set(people.map((u) => u.id))
  /** 고른 파트·사람 가운데 그 주에 내지 않은 사람. 그룹장 겸 작성자는 서버가 빼고 준다 */
  const missingOf = (w: string) => (missing[w] ?? []).filter((u) => (!teamFilter || peopleIds.has(u.id)) && (userId === 'all' || u.id === userId))
  const hasHit = (r: Report, pids: string[]) =>
    !q ||
    matchesAll(
      itemsOf(db, r.id)
        .filter((i) => !pids.length || pids.includes(i.projectId))
        .map((i) => i.content)
        .join('\n'),
      q,
    )

  // 두 보기가 함께 쓰는 거르기 — 사람·프로젝트 칩과 키워드
  const pids = projectIds
  const shown = reports.filter((r) => (userId === 'all' || r.userId === userId) && (!pids.length || itemsOf(db, r.id).some((i) => pids.includes(i.projectId))) && hasHit(r, pids))

  const clearSearch = () => {
    setDraftQ('')
    setParams({ q: undefined })
  }
  const reset = () => {
    setDraftQ('')
    setParams({ month: undefined, q: undefined, team: undefined, closed: undefined, project: undefined })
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
    <Segmented
      aria-label="주별·월별"
      value={view}
      options={VIEWS}
      // 주별로 바꾸면 고른 달 안의 주(이번 달이면 이번 주, 지난달이면 그 달 마지막 주)부터 넘긴다
      onChange={(v) => {
        if (v === 'month') return setParams({ view: 'month', month: monthOf(week), week: undefined })
        const w = weeksOfMonth(month)[0]
        setParams({ view: undefined, month: undefined, week: w && w !== thisWeek ? w : undefined })
      }}
    />
  )

  /** 달을 고르면 — 월별은 그 달, 주별은 그 달의 마지막(이번 달이면 이번) 주로 */
  const pickMonth = (m: string) => {
    if (view === 'month') return periodChange({ month: m })
    const w = weeksOfMonth(m)[0]
    if (w) periodChange({ week: w === thisWeek ? undefined : w })
  }

  const stepWeek = (n: number) => periodChange({ week: shiftWeek(week, n) === thisWeek ? undefined : shiftWeek(week, n) })

  // 순차 등장(아틀라스 120) — 처음 열 때와 보기·조건이 바뀔 때 목록 요소가 하나씩 차례로. 기간 전환이면 옛 사본이 빠진 뒤 시작
  // 결과 칸을 새로 그리는 열쇠는 보기·정렬·기간만 — 칩·파트·종료 포함은 칸을 두고 항목만 바꾼다(itemflip)
  const navKey = [display, sort, view, view === 'week' ? week : month, load.status].join('|')
  const last = useRef(navKey)
  const stagger = useRef<number | null>(0)
  if (last.current !== navKey) {
    stagger.current = viaSwipe.current ? IN_DELAY : 0
    last.current = navKey
    viaSwipe.current = false
  }
  // 거르기를 바꾸기 직전 항목 자리를 재 두고, 새로 그린 뒤 바뀐 항목만 움직인다
  // 글자층을 먼저 바닥까지 내리고(0.1초) 그 바닥에서 바꾼 뒤 다시 올린다. 내리는 동안 또 누르면 마지막 것까지 모아 한 번에 바꾼다
  const flipSnap = useRef<ReturnType<typeof captureItems>>(null)
  const pending = useRef<{ patch: Record<string, string | undefined>; timer: number; awaiting: boolean }>({ patch: {}, timer: 0, awaiting: false })
  const region = () => document.querySelector('.stage .result-sheet > .slide-swap')
  const filtered = (patch: Record<string, string | undefined>) => {
    if (reducedMotion() || !region()) return setParams(patch)
    const p = pending.current
    p.patch = { ...p.patch, ...patch }
    if (p.timer) return
    dimText(region())
    p.timer = window.setTimeout(() => {
      flipSnap.current = captureItems(region())
      const next = p.patch
      p.patch = {}
      p.timer = 0
      p.awaiting = true
      setParams(next)
      // 값이 그대로라 다시 그리지 않았으면 내린 글자만 도로 올린다
      requestAnimationFrame(() => requestAnimationFrame(() => p.awaiting && ((p.awaiting = false), playItems(region(), null))))
    }, SWITCH_DIM_MS)
  }
  useEffect(() => () => clearTimeout(pending.current.timer), [])
  const filterKey = [userId, projectKey, teamFilter, withClosed].join('|')
  useLayoutEffect(() => {
    const snap = flipSnap.current
    flipSnap.current = null
    pending.current.awaiting = false
    if (snap) playItems(region(), snap)
  }, [filterKey])
  useLayoutEffect(() => {
    const delay = stagger.current
    stagger.current = null
    if (delay !== null) staggerIn(document.querySelectorAll('.stage .slide-swap .timeline :is(.tl-week, .missing, .fold-head, .rtable tbody tr, p.faint)'), delay)
  }, [navKey])
  const ws = weekShort(week)

  return (
    <div className="page browse">
      <div className="page-top">
        <section className="sheet sheet-filters">
        {/* 위 카드에는 기간과 키워드만 — 보기 전환·정렬·파트·사람·프로젝트는 결과 카드 맨 위로 */}
        <div className="filters">
          {/* 주별/월별 토글은 한 몸으로 — 갈래마다 따로 그리면 바꿀 때마다 새로 생겨 옮겨 가는 움직임이 없어진다 */}
          <div className="filter">
            <span>기간</span>
            <div className="row period-row">
              {yearSelect}
              {viewToggle}
              {/* 월 선택은 주별·월별 모두 늘 보인다. 주를 넘겨 달·해가 바뀌면 월·년 선택도 따라 바뀐다 */}
              <Select aria-label="월" value={month} options={months.filter((m) => m.startsWith(year)).map((m) => ({ value: m, label: `${Number(m.slice(5))}월` }))} onChange={pickMonth} />
              {view === 'week' && (
                <div className="stepper" role="group" aria-label="주 넘기기">
                  <button type="button" className="btn btn-sub btn-icon" aria-label="이전 주" disabled={week <= firstWeek} onClick={() => stepWeek(-1)}>
                    <ChevronLeft />
                  </button>
                  <span className="stepper-label" aria-live="polite">
                    {ws.nth}
                    <span className="stepper-sub">{ws.range}</span>
                  </span>
                  <button type="button" className="btn btn-sub btn-icon" aria-label="다음 주" disabled={week >= thisWeek} onClick={() => stepWeek(1)}>
                    <ChevronRight />
                  </button>
                </div>
              )}
            </div>
          </div>
          {/* 키워드 — 기간과 함께 위 칸에, 짧게 */}
          <form className="filter search" role="search" onSubmit={(e) => e.preventDefault()}>
            <label htmlFor="kw">키워드 검색</label>
            <div className="search-row">
              <input id="kw" className="input" type="search" value={draftQ} placeholder="띄어 쓰면 모두 포함" onChange={(e) => setDraftQ(e.target.value)} />
              {draftQ && (
                <button type="button" className="btn btn-sub" onClick={clearSearch}>
                  지우기
                </button>
              )}
            </div>
          </form>
        </div>
        </section>
        {/* 결과 카드의 머리(2·3줄 조건)도 위에 붙어 서 있고, 아래 내용만 스크롤된다 — 카드는 머리와 몸이 이어 붙은 한 장처럼 보인다 */}
        <section className="sheet result-head">
        {/* 2줄: 보기·정렬·파트·종료 포함·모두 펼치기 / 3줄: 사람·프로젝트 칩 묶음. 칸마다 위에 작은 이름표 */}
        <div className="result-filters">
          <div className="filters rf-line">
            <div className="filter">
              <span>보기</span>
              <Segmented aria-label="보기" value={display} options={DISPLAYS} onChange={(v) => setParams({ show: v === 'table' ? 'table' : undefined })} />
            </div>
            <div className="filter">
              <span>정렬</span>
              <Segmented aria-label="정렬" value={sort} options={SORTS} onChange={(v) => setParams({ sort: v === 'old' ? 'old' : undefined })} />
            </div>
            {teams.length > 0 && (
              <div className="filter">
                <span>
                  <TeamIcon className="ic rf-ic" />
                  파트
                </span>
                <Select
                  aria-label="파트"
                  value={teamFilter}
                  options={[{ value: '', label: '전체' }, ...teams.map((t) => ({ value: t.id, label: t.name }))]}
                  onChange={(v) => filtered({ team: v || undefined, user: undefined })}
                />
              </div>
            )}
            <label className="check">
              <input type="checkbox" checked={withClosed} onChange={(e) => filtered({ closed: e.target.checked ? '1' : undefined })} />
              종료 포함
            </label>
            {/* 모두 펼치기·접기 — 이 토글만 화살표와 글자를 함께. 펼쳐져 있으면 모두 접고, 접혀 있으면 모두 펼친다 */}
            <button type="button" className="btn btn-sub fold-all" data-open={foldAll.open} onClick={() => setFoldAll((f) => ({ open: !f.open, v: f.v + 1 }))}>
              <span className="fa-ic" aria-hidden>
                <ExpandAll className="ic" />
              </span>
              <SwapLabel value={foldAll.open ? 'close' : 'open'} labels={{ close: '모두 접기', open: '모두 펼치기' }} />
            </button>
          </div>
          <div className="filters rf-line">
            {people.length > 1 && (
              <div className="filter filter-chips">
                <span>
                  <PeopleIcon className="ic rf-ic" />
                  사람
                </span>
                <ChipFilter
                  aria-label="사람"
                  value={userId}
                  options={[{ value: 'all', label: '전체' }, ...people.map((u) => ({ value: u.id, label: `${u.name} ${u.position}` }))]}
                  onChange={(v) => filtered({ user: v === 'all' ? undefined : v })}
                />
              </div>
            )}
            <div className="filter filter-chips">
              <span>
                <FolderIcon className="ic rf-ic" />
                프로젝트
              </span>
              {/* 전체 단추는 그대로 두고, 프로젝트는 검색되는 콤보박스 하나로 — 프로젝트를 고르면 전체가 풀리고, 전체를 누르면 콤보박스가 비워진다 */}
              <div className="proj-pick">
                <button type="button" className={`fchip${!pids.length ? ' on' : ''}`} aria-pressed={!pids.length} data-label="전체" onClick={() => pids.length && filtered({ project: undefined })}>
                  전체
                </button>
                <Combobox
                  aria-label="프로젝트"
                  placeholder="프로젝트 검색"
                  multiple
                  idleText="전체"
                  summary={(picked) => (picked.length === 1 ? picked[0].label : `프로젝트 ${picked.length}개`)}
                  values={pids}
                  options={projects.map((p) => ({ value: p.id, label: p.shortName || p.name, dim: p.status === 'closed' }))}
                  onChangeMany={(v) => filtered({ project: v.length ? v.join(',') : undefined })}
                />
              </div>
            </div>
          </div>
        </div>
        </section>
      </div>

      <div className="page-body">
      <section className="sheet result-sheet">
        {/* 결과 카드 맨 위 필터 줄 — 기간을 넘겨도 이 줄은 서 있고 아래 내용만 바뀐다 */}
        <div key={navKey} className="slide-swap">
          <FoldAll.Provider value={foldAll}>
            {load.status !== 'ready' ? (
              <LoadNotice state={load} onRetry={retry} />
            ) : (q || userId !== 'all' || pids.length) && !shown.length ? (
              <NoResult onReset={reset} />
            ) : display === 'list' ? (
              <ListView reports={userId === 'all' ? reports : reports.filter((r) => r.userId === userId)} shown={shown} weekList={weekList} missingOf={missingOf} isLead={canSeeMissing && !pids.length && !q} pids={pids} q={q} />
            ) : (
              <TableView shown={shown} weekList={weekList} pids={pids} q={q} />
            )}
          </FoldAll.Provider>
        </div>
      </section>
      </div>
    </div>
  )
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
    <article className="tl-item" id={`week-${w}`} data-k={`w:${w}`}>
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

/** 최신순 목록 — 최신 주차부터 주 띠, 그 아래 사람마다 접힌 보고 */
function ListView({ reports, shown, weekList, missingOf, isLead, pids, q }: { reports: Report[]; shown: Report[]; weekList: string[]; missingOf: (w: string) => Person[]; isLead: boolean; pids: string[]; q: string }) {
  const { db } = useStore()
  const toast = useToast()
  return (
    <div className="timeline">
      {weekList.map((w) => {
        const submitted = reports.filter((r) => r.weekId === w)
        const list = shown.filter((r) => r.weekId === w)
        const missing = missingOf(w)
        return (
          <WeekBlock
            key={w}
            w={w}
            meta={
              <span className="meta">
                {isLead ? (
                  <>
                    제출{' '}
                    <b className="tl-count">
                      <RollingNumber value={submitted.length} />/<RollingNumber value={submitted.length + missing.length} />명
                    </b>
                  </>
                ) : (
                  `${list.length}건`
                )}
              </span>
            }
          >
            {isLead && missing.length > 0 && (
              <p className="missing" data-k={`m:${w}`}>
                <span className="chip chip-bad">미제출</span>
                <span className="missing-names">{missing.map((u) => u.name).join(', ')}</span>
              </p>
            )}
            {list.length === 0 && (
              <p className="faint" data-k={`e:${w}`}>
                {submitted.length ? '조건에 맞는 보고가 없어요' : '아직 제출된 보고가 없어요'}
              </p>
            )}
            {list.map((r, i) => {
              const items = itemsOf(db, r.id).filter((i) => !pids.length || pids.includes(i.projectId))
              const nProj = new Set(items.map((i) => i.projectId)).size
              return (
                <Fold
                  key={i}
                  flipKey={`r:${w}:${i}`}
                  head={
                    <span className="fold-title">
                      {/* 글자층만 따로 — 칩 전환 때 이 층만 흐려졌다 돌아오고 '기타' 딱지·띠는 그대로 */}
                      <span className="fold-text">
                        {userName(db, r.userId)} <span className="faint">{orgName(db, r.orgId)}</span> <span className="fold-sub">프로젝트 {nProj}개</span>
                      </span>
                      {items.some((i) => i.kind === 'etc') && <span className="chip chip-note">기타</span>}
                    </span>
                  }
                  aside={
                    <button
                      className="btn btn-sub btn-icon"
                      aria-label={`${userName(db, r.userId)} 보고를 엑셀 형식으로 복사`}
                      title="엑셀 형식으로 복사"
                      onClick={async () => toast((await copyExcelCell(reportText(db, r, pids))) ? '엑셀 칸 형식으로 복사했어요. 엑셀 칸을 고르고 붙여 넣으세요' : '복사하지 못했어요')}
                    >
                      <Copy />
                    </button>
                  }
                >
                  <ReportBody db={db} report={r} onlyProjects={pids} q={q} />
                </Fold>
              )
            })}
          </WeekBlock>
        )
      })}
    </div>
  )
}

/** 프로젝트별 표 — 프로젝트마다 접힌 묶음, 펼치면 주차·작성자·금주 실적·차주 계획·기타 표(최신 주차부터) */
function TableView({ shown, weekList, pids, q }: { shown: Report[]; weekList: string[]; pids: string[]; q: string }) {
  const { db } = useStore()
  const order = new Map(weekList.map((w, i) => [w, i]))
  // 이 기간에 보고가 있는 프로젝트 — 프로젝트 목록 순서대로
  const used = new Set(shown.flatMap((r) => itemsOf(db, r.id).map((i) => i.projectId)))
  const projIds = db.projects.filter((p) => (pids.length ? pids.includes(p.id) : used.has(p.id))).map((p) => p.id)
  if (!projIds.length) return <p className="faint">이 기간에 제출된 보고가 없어요</p>
  return (
    <div className="timeline">
      {projIds.map((p, pi) => {
        const rows = shown
          .filter((r) => itemsOf(db, r.id).some((i) => i.projectId === p) && (!q || matchesAll(itemsOf(db, r.id).filter((i) => i.projectId === p).map((i) => i.content).join('\n'), q)))
          // 같은 주차 안의 사람 순서(직급·이름)는 서버가 준 대로 둔다
          .sort((a, b) => (order.get(a.weekId) ?? 0) - (order.get(b.weekId) ?? 0))
        if (!rows.length) return null
        // 같은 주차는 첫 줄에만 주차를 적고 아래로 합친다
        const span = new Map<string, number>()
        rows.forEach((r) => span.set(r.weekId, (span.get(r.weekId) ?? 0) + 1))
        return (
          <Fold
            key={pi}
            flipKey={`p:${pi}`}
            className="proj-fold"
            head={
              <span className="fold-title">
                <ProjectName id={p} />
                <span className="fold-sub">보고 {rows.length}건</span>
              </span>
            }
          >
            <div className="rtable-wrap">
              <table className="rtable">
                <thead>
                  <tr>
                    <th className="c-week">주차</th>
                    <th className="c-who">작성자</th>
                    <th>금주 실적</th>
                    <th>차주 계획</th>
                    <th className="c-etc">기타</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => {
                    const first = i === 0 || rows[i - 1].weekId !== r.weekId
                    return (
                      <tr key={i} className={first ? 'week-first' : undefined}>
                        {first && (
                          <td className="c-week" rowSpan={span.get(r.weekId)}>
                            {weekShort(r.weekId).nth}
                            <span className="tl-range">{weekShort(r.weekId).range}</span>
                          </td>
                        )}
                        <td className="c-who">
                          {userName(db, r.userId)}
                          <span className="faint">{orgName(db, r.orgId)}</span>
                        </td>
                        <td>
                          <KindLines db={db} report={r} pid={p} kind="done" q={q} />
                        </td>
                        <td>
                          <KindLines db={db} report={r} pid={p} kind="plan" q={q} />
                        </td>
                        <td className="c-etc">
                          <KindLines db={db} report={r} pid={p} kind="etc" q={q} />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Fold>
        )
      })}
    </div>
  )
}
