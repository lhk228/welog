// 프로젝트 관리 — 프로젝트명을 하나로 맞춘다. 삭제 없이 종료만 한다. 구성원 관리와 같은 방식: 줄을 누르면 수정 창, 상태는 줄의 토글(진행 중↔종료).
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Project } from '../types'
import { canManageProjects, orgName, useStore } from '../store'
import { useSnackbar, useToast } from '../toast'
import { Empty } from '../components'
import { errorText } from '../api/client'
import { originOf, type Origin } from '../ui/Modal'
import { ProjectName } from '../ui/ProjectName'
import { ProjectImportDialog } from './ProjectImportDialog'
import { ProjectDialog } from './ProjectDialog'
import { newProjectDraft, saveProjectDraft, type ProjectDraft } from '../projectDraft'
import { staggerIn } from '../stagger'
import { ActiveToggle, type Toggle } from '../ui/ActiveToggle'

const STATUS: Toggle = { on: '진행 중', off: '종료', toOff: '종료하기', toOn: '다시 진행' }

type Draft = ProjectDraft

export default function ProjectsPage() {
  const { db, me, loadProjects, saveProject, setProjectStatus } = useStore()
  const toast = useToast()
  const snack = useSnackbar()
  // 다른 사람이 그사이 바꾼 목록까지 보이게 — 받는 동안은 갖고 있던 목록을 보여 준다
  useEffect(() => {
    loadProjects().catch((e: unknown) => toast(errorText(e), 'bad'))
  }, [loadProjects, toast])
  const canEdit = canManageProjects(me)
  const [q, setQ] = useState('')
  const [onlyActive, setOnlyActive] = useState(true)
  const [draft, setDraft] = useState<Draft | null>(null)
  // 창은 누른 단추 자리에서 커져 열린다
  const [origin, setOrigin] = useState<Origin>(null)
  const [importing, setImporting] = useState(false)
  // 방금 상태를 바꾼 프로젝트 — '진행 중만 보기'에서 종료로 바꿔도 상태 바뀜 움직임이 끝날 때까지 줄을 남겨 둔다
  const [lingering, setLingering] = useState<ReadonlySet<string>>(new Set())
  const open = (el: Element, d: Draft) => {
    setOrigin(originOf(el))
    setDraft(d)
  }

  const list = db.projects
    .filter((p) => (!onlyActive || p.status === 'active' || lingering.has(p.id)) && (!q || `${p.client} ${p.name} ${p.shortName}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => Number(a.isCommon) - Number(b.isCommon) || Number(a.status === 'closed' && !lingering.has(a.id)) - Number(b.status === 'closed' && !lingering.has(b.id)))

  // 순차 등장(아틀라스 120) — 처음 열 때와 숨긴(종료된) 프로젝트를 펼칠 때 새로 생긴 줄이 하나씩 차례로
  const tbody = useRef<HTMLTableSectionElement>(null)
  const seen = useRef<Set<string> | null>(null)
  const ids = list.map((p) => p.id).join(',')
  useLayoutEffect(() => {
    const rows = [...(tbody.current?.rows ?? [])]
    const prev = seen.current
    seen.current = new Set(rows.map((r) => r.dataset.id ?? ''))
    staggerIn(prev ? rows.filter((r) => !prev.has(r.dataset.id ?? '')) : rows)
  }, [ids])

  /** 진행 중↔종료 — 서버에 저장하고, 실패하면 던져 토글이 원래 상태로 돌아가게 한다. 종료로 바꾸면 되돌리기 스낵바를 남긴다 */
  async function setStatus(p: Project, status: Project['status']) {
    try {
      await setProjectStatus(p.id, status)
    } catch (e) {
      toast(errorText(e), 'bad')
      throw e
    }
    setLingering((s0) => new Set(s0).add(p.id))
    window.setTimeout(
      () =>
        setLingering((s0) => {
          const n = new Set(s0)
          n.delete(p.id)
          return n
        }),
      1900,
    )
    if (status === 'active') toast(`'${p.name}'을 다시 진행 중으로 바꿨어요`)
    else
      snack(`'${p.name}'을 종료했어요. 지난 보고에는 그대로 남아요`, {
        actionLabel: '되돌리기',
        onAction: async () => {
          try {
            await setProjectStatus(p.id, 'active')
            toast(`'${p.name}'을 다시 진행 중으로 바꿨어요`)
          } catch (e) {
            toast(errorText(e), 'bad')
          }
        },
      })
  }

  const edit = (el: Element, p: Project) => open(el, { ...p })

  return (
    <div className="page">
      <div className="page-body panes">
      <section className="sheet pane">
        <div className="pane-head filters">
          <label className="filter grow">
            <span>키워드 검색</span>
            <input className="input" value={q} placeholder="발주처, 사업명, 약칭" onChange={(e) => setQ(e.target.value)} />
          </label>
          <label className="check">
            <input type="checkbox" checked={onlyActive} onChange={(e) => setOnlyActive(e.target.checked)} />
            진행 중만 보기
          </label>
          {canEdit && (
            <button
              className="btn btn-mint"
              onClick={(e) => {
                setOrigin(originOf(e.currentTarget))
                setImporting(true)
              }}
            >
              CSV로 추가
            </button>
          )}
          {canEdit && (
            <button className="btn btn-main" onClick={(e) => open(e.currentTarget, newProjectDraft(db))}>
              프로젝트 추가
            </button>
          )}
        </div>

        <div className="pane-scroll table-scroll">
        {list.length === 0 ? (
          <Empty
            title={db.projects.length ? '찾는 프로젝트가 없어요' : '등록된 프로젝트가 없어요'}
            action={
              canEdit && !db.projects.length ? (
                <button className="btn btn-main" onClick={(e) => open(e.currentTarget, { client: '', name: '', shortName: '', orgId: '', startDate: '', endDate: null, status: 'active' })}>
                  프로젝트 추가
                </button>
              ) : undefined
            }
          />
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>발주처</th>
                <th>사업명</th>
                <th>약칭</th>
                <th>담당</th>
                <th>기간</th>
                <th className="c-state">상태</th>
              </tr>
            </thead>
            <tbody ref={tbody}>
              {list.map((p) => (
                <tr
                  key={p.id}
                  data-id={p.id}
                  className={`${canEdit && !p.isCommon ? 'row-link' : ''}${p.status === 'closed' ? ' dim' : ''}`.trim() || undefined}
                  tabIndex={canEdit && !p.isCommon ? 0 : undefined}
                  aria-label={canEdit && !p.isCommon ? `${p.name} 수정` : undefined}
                  onClick={canEdit && !p.isCommon ? (e) => edit(e.currentTarget, p) : undefined}
                  onKeyDown={
                    canEdit && !p.isCommon
                      ? (e) => {
                          if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault()
                            edit(e.currentTarget, p)
                          }
                        }
                      : undefined
                  }
                >
                  <td>{p.client || '-'}</td>
                  <td className="strong">
                    <ProjectName id={p.id} text={p.name} />
                    {p.isCommon && <span className="chip chip-note">고정 항목</span>}
                  </td>
                  <td>{p.shortName || '-'}</td>
                  <td>{orgName(db, p.orgId)}</td>
                  <td className="nowrap">{p.startDate || p.endDate ? `${p.startDate || '?'} ~ ${p.endDate ?? ''}` : '/'}</td>
                  <td className="c-state">
                    {/* 상태는 이 토글 한 곳에서만 바꾼다. 고칠 수 없는 사람과 고정 항목에게는 상태 글자만 보인다 */}
                    {canEdit && !p.isCommon ? (
                      <ActiveToggle active={p.status === 'active'} labels={STATUS} aria-label={p.name} onSet={(next) => setStatus(p, next ? 'active' : 'closed')} />
                    ) : (
                      <span className={p.status === 'active' ? 'chip chip-ok' : 'chip'}>{p.status === 'active' ? '진행 중' : '종료'}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        </div>
      </section>
      </div>

      {importing && <ProjectImportDialog origin={origin} onClose={() => setImporting(false)} />}
      {draft && (
        <ProjectDialog
          draft={draft}
          origin={origin}
          onClose={() => setDraft(null)}
          onSave={async (d) => {
            const r = await saveProjectDraft(db, saveProject, d)
            if ('problem' in r) return r.problem
            toast(d.id ? '프로젝트를 수정했어요. 지난 보고에도 바뀐 이름으로 보여요' : `'${d.name.trim()}'을 추가했어요`)
            setDraft(null)
            return null
          }}
        />
      )}
    </div>
  )
}
