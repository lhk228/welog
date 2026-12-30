// 5-3 취합 — 팀·그룹 단위로 모아 보고, 상위 보고용 텍스트를 만들어 복사·저장한다.
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { GroupBy } from '../types'
import { ledOrg, orgName, projectLabel, projectOf, userName, useStore } from '../store'
import { saveRollup, type RollupView } from '../api/welog'
import { errorText } from '../api/client'
import { useLoad } from '../useLoad'
import { useRoute } from '../route'
import { useToast } from '../toast'
import { KINDS, buildText, collect, copyText, mergedOrder, type Entry } from '../rollup'
import { Select } from '../ui/Select'
import { swipeBack } from '../swipe'
import { Segmented } from '../ui/Segmented'
import { Sortable } from '../ui/Sortable'
import { Modal, originOf, type Origin } from '../ui/Modal'
import { MorphButton } from '../ui/MorphButton'
import { RollingNumber } from '../ui/RollingNumber'
import { ProjectName } from '../ui/ProjectName'
import { withArrows } from '../arrows'
import { AiSummary, demoSummary } from '../ui/AiSummary'
import { Empty, LoadNotice } from '../components'
import { currentWeekId, recentWeeks, timeText, weekLabel } from '../week'
import { SwapLabel } from '../ui/SwapLabel'

export default function RollupPage() {
  const { db, me } = useStore()
  const { params, setParams } = useRoute()
  const myOrg = ledOrg(db, me)
  if (!myOrg) return <Empty title="취합은 팀장·그룹장만 쓸 수 있어요" />

  const units = [myOrg, ...db.orgs.filter((o) => o.parentId === myOrg.id)]
  const orgId = units.some((u) => u.id === params.get('org')) ? params.get('org')! : myOrg.id
  const weekId = params.get('week') ?? currentWeekId()

  const head = (
      <header className="page-head">
        <div className="head-meta row">
          <Select aria-label="주차" value={weekId} options={recentWeeks(12).map((w) => ({ value: w, label: weekLabel(w) }))} onChange={(v) => {
            // 주차를 바꾸면 두 칸의 글 영역 안에서만 블러 페이드 전환(아틀라스 125를 줄인 것) — 지난 주면 오른쪽으로, 다음 주면 왼쪽으로
            swipeBack('.stage .rollup .pane-scroll', v < weekId ? 'prev' : 'next')
            setParams({ week: v })
          }} />
          {units.length > 1 && (
            <Select
              aria-label="취합 단위"
              value={orgId}
              options={units.map((u) => ({ value: u.id, label: u.type === 'group' ? `${u.name} 전체` : u.name }))}
              onChange={(v) => setParams({ org: v })}
            />
          )}
        </div>
      </header>
  )
  return (
    <div className="page">
      <RollupLoader key={`${orgId}-${weekId}`} orgId={orgId} weekId={weekId} head={head} />
    </div>
  )
}

const GROUPS = [
  { value: 'project', label: '프로젝트별' },
  { value: 'person', label: '사람별' },
] as const

function RollupLoader(props: { orgId: string; weekId: string; head: ReactNode }) {
  const { loadRollup } = useStore()
  const [view, setView] = useState<RollupView | null>(null)
  const { state, retry } = useLoad('rollup', async () => setView(await loadRollup(props.orgId, props.weekId)))
  if (view) return <RollupBody {...props} initial={view} />
  return (
    <>
      <div className="page-top">{props.head}</div>
      <div className="page-body">
        <section className="sheet">
          <LoadNotice state={state} onRetry={retry} />
        </section>
      </div>
    </>
  )
}

function RollupBody({ orgId, weekId, head, initial }: { orgId: string; weekId: string; head: ReactNode; initial: RollupView }) {
  const { db, me, loadRollup } = useStore()
  const toast = useToast()
  const [view, setView] = useState(initial)
  const { saved, childTeams, stale } = view

  const [groupBy, setGroupBy] = useState<GroupBy>(saved?.groupBy ?? 'project')
  const [showNames, setShowNames] = useState(saved?.showNames ?? false)
  // 그룹 취합은 팀장이 뺀 항목을 그대로 빼고 시작한다
  const [excluded, setExcluded] = useState<Set<string>>(() => new Set(saved?.excludedItemIds ?? view.inheritedExcludedItemIds))
  const [edited, setEdited] = useState<string | null>(saved?.text ?? null)
  const [editing, setEditing] = useState(false)
  const [preview, setPreview] = useState<Origin | false>(false)
  // 미리보기에서 끌어다 놓아 정한 과제 순서 (프로젝트별 묶기에 쓴다)
  const [customOrder, setCustomOrder] = useState<string[] | undefined>(saved?.projectOrder ?? undefined)

  const c = useMemo(() => collect(db, view), [db, view])
  const auto = buildText(db, c, { orgId, weekId, author: me, groupBy, showNames, excludedItemIds: excluded, projectOrder: customOrder })
  const text = edited ?? auto

  // 보고용 텍스트 칸은 글 길이만큼 늘린다 — 칸 안에 스크롤이 따로 생기지 않게
  const area = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const fit = () => {
      const a = area.current
      if (!a) return
      a.style.height = 'auto'
      a.style.height = `${a.scrollHeight + 2}px`
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [text, editing])

  function toggle(set: Set<string>, setter: (s: Set<string>) => void, id: string) {
    const n = new Set(set)
    if (n.has(id)) n.delete(id)
    else n.add(id)
    setter(n)
    if (edited !== null) {
      setEdited(null)
      toast('체크를 바꿔서 자동으로 만든 텍스트로 돌아갔어요')
    }
  }

  async function save() {
    try {
      const next = await saveRollup(orgId, weekId, {
        groupBy, showNames, excludedItemIds: [...excluded], projectOrder: customOrder ?? null, text: edited, loadedAt: view.loadedAt,
      })
      // 화면의 글은 불러온 때의 원본으로 만든 것이라 원본은 그대로 둔다. 그사이 바뀌었으면 stale 로 알린다
      setView((v) => ({ ...v, saved: next.saved, childTeams: next.childTeams, stale: next.stale }))
      toast('취합본을 저장했어요')
      return true
    } catch (e) {
      toast(errorText(e), 'bad')
      return false
    }
  }

  async function reload() {
    try {
      const next = await loadRollup(orgId, weekId)
      // 다시 불러왔으니 저장하기 전까지는 '바뀜' 안내를 내린다
      setView({ ...next, stale: false })
      setEdited(null)
      toast('바뀐 원본으로 다시 불러왔어요. 저장해야 취합본에 남아요')
    } catch (e) {
      toast(errorText(e), 'bad')
    }
  }

  async function copy() {
    const ok = await copyText(text)
    toast(ok ? '보고용 텍스트를 복사했어요' : '복사하지 못했어요. 텍스트를 직접 선택해 복사해 주세요', ok ? 'ok' : 'bad')
  }

  if (!c.reports.length) {
    return (
      <>
        <div className="page-top">{head}</div>
        <div className="page-body">
          <section className="sheet">
            <Empty title="아직 제출된 보고가 없어요" desc={c.missing.length ? `미제출: ${c.missing.map((u) => u.name).join(', ')}` : undefined} />
          </section>
        </div>
      </>
    )
  }

  const order = mergedOrder(db, customOrder)
  const memberOrder = new Map(c.members.map((u, i) => [u.id, i]))
  const keyOf = (e: Entry) => (groupBy === 'project' ? e.item.projectId : e.userId)
  const keys = [...new Set(c.entries.map(keyOf))].sort((a, b) =>
    groupBy === 'project' ? (order.get(a) ?? 99) - (order.get(b) ?? 99) : (memberOrder.get(a) ?? 99) - (memberOrder.get(b) ?? 99),
  )
  const projectIds = [...new Set(c.entries.map((e) => e.item.projectId))].sort((a, b) => (order.get(a) ?? 99) - (order.get(b) ?? 99))
  const summary = demoSummary(db, c, { orgId, weekId, excluded, order })
  const keptCount = c.entries.filter((e) => !excluded.has(e.item.id)).length

  return (
    <>
      <div className="page-top">
      {head}
      <div className="status-strip">
        <span>
          제출 <b><RollingNumber value={c.reports.length} /></b>/<RollingNumber value={c.members.length} />명
        </span>
        {c.missing.length > 0 && (
          <span className="warn">
            <span className="chip chip-bad">미제출</span> {c.missing.map((u) => u.name).join(', ')}
          </span>
        )}
        {childTeams.map((t) => (
          <span key={t.orgId} className={t.rollupId ? 'chip chip-ok' : 'chip'}>
            {t.name} {t.rollupId ? '팀장 취합 저장함' : '팀장 미취합'}
          </span>
        ))}
        {saved && <span className="meta">{timeText(saved.savedAt)}에 저장한 취합본</span>}
      </div>

      {stale && (
        <div className="notice notice-warn row">
          <span>취합본을 저장한 뒤 원본 보고가 바뀌었어요</span>
          <button className="btn btn-sub btn-sm" onClick={reload}>
            다시 불러오기
          </button>
        </div>
      )}
      </div>

      <div className="page-body panes">
      <div className="rollup">
        <section className="sheet pane rollup-pick">
          <div className="pick-head pane-head">
            <Segmented
              size="sm"
              aria-label="묶는 기준"
              value={groupBy}
              options={GROUPS}
              onChange={(g) => {
                setGroupBy(g)
                if (edited !== null) setEdited(null)
              }}
            />
            <label className="check">
              <input type="checkbox" checked={showNames} disabled={groupBy === 'person'} onChange={(e) => (setShowNames(e.target.checked), setEdited(null))} />
              줄마다 작성자 이름
            </label>
            <span className="meta">
              <RollingNumber value={keptCount} />/<RollingNumber value={c.entries.length} />줄 넣음
            </span>
          </div>

          <div className="pane-scroll">
          {keys.map((key) => (
            <div key={key} className="pick-group">
              <p className="pick-title">{groupBy === 'project' ? <ProjectName id={key} /> : `${userName(db, key)} · ${orgName(db, c.reports.find((r) => r.userId === key)?.orgId ?? '')}`}</p>
              {KINDS.map(({ kind, label }) => {
                const list = c.entries.filter((e) => keyOf(e) === key && e.item.kind === kind)
                if (!list.length) return null
                return (
                  <div key={kind} className="pick-kind">
                    <p className="col-label">{label}</p>
                    {list.map((e) => (
                      <label key={e.item.id} className={`pick-line${excluded.has(e.item.id) ? ' off' : ''}`}>
                        <input type="checkbox" checked={!excluded.has(e.item.id)} onChange={() => toggle(excluded, setExcluded, e.item.id)} />
                        <span>
                          {e.item.content}
                          {groupBy === 'project' && <span className="faint"> · {userName(db, e.userId)}</span>}
                          {groupBy === 'person' && <span className="faint"> · {projectOf(db, e.item.projectId)?.shortName}</span>}
                          {e.children.map((ch) => (
                            <span key={ch.id} className="pick-sub" style={{ paddingLeft: (ch.depth - 1) * 12 }}>
                              {ch.content}
                            </span>
                          ))}
                        </span>
                      </label>
                    ))}
                  </div>
                )
              })}
            </div>
          ))}
          </div>
        </section>

        <section className="sheet pane rollup-out">
          <div className="pick-head pane-head">
            <p className="pick-title">보고용 텍스트 {edited !== null && <span className="chip chip-note">직접 수정함</span>}</p>
            <div className="row">
              <button className="btn btn-sub btn-sm" onClick={(e) => setPreview(originOf(e.currentTarget))}>
                미리보기·순서 바꾸기
              </button>
              <button className="btn btn-mint btn-sm" onClick={() => setEditing((v) => !v)}>
                <SwapLabel value={editing ? 'end' : 'start'} labels={{ end: '수정 끝', start: '직접 수정' }} />
              </button>
              {edited !== null && (
                <button className="btn btn-danger btn-sm" onClick={() => setEdited(null)}>
                  자동 텍스트로 되돌리기
                </button>
              )}
            </div>
          </div>
          <div className="pane-scroll">
          <textarea ref={area} className={`textarea out${editing ? ' editing' : ''}`} value={text} readOnly={!editing} spellCheck={false} aria-label="보고용 텍스트" onChange={(e) => {
              const t = e.target
              const { text: next, caret } = withArrows(t.value, t.selectionStart)
              setEdited(next)
              if (next !== t.value) requestAnimationFrame(() => t.setSelectionRange(caret, caret))
            }} />
          <AiSummary text={summary} />
          </div>
          <div className="pane-foot">
            <div className="row">
              <MorphButton className="btn btn-main" label="저장" doneLabel="저장함" action={save} />
              <button className="btn btn-black" onClick={copy}>
                텍스트 복사
              </button>
            </div>
          </div>
        </section>
      </div>
      </div>

      {preview && (
        <Modal title="취합 미리보기" wide origin={preview || null} onClose={() => setPreview(false)}
          footer={
            <>
              <MorphButton className="btn btn-main" label="저장" doneLabel="저장함" action={save} />
              <button className="btn btn-black" onClick={copy}>
                텍스트 복사
              </button>
            </>
          }
        >
          <div className="preview">
            <div className="preview-order">
              <p className="col-label">
                과제 순서
              </p>
              <Sortable
                ids={projectIds}
                label={(id) => projectLabel(db, id)}
                render={(id) => projectLabel(db, id)}
                onChange={(ids) => {
                  setCustomOrder(ids)
                  if (edited !== null) setEdited(null)
                }}
              />
              {customOrder && (
                <button className="btn btn-sub btn-sm" onClick={() => setCustomOrder(undefined)}>
                  목록 순서로 되돌리기
                </button>
              )}
            </div>
            <div className="preview-text">
              <p className="col-label">보고용 텍스트</p>
              <pre className="out">{text}</pre>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
