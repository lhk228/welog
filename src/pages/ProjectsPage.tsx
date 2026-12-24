// 5-0 프로젝트 목록 관리(최소) — 프로젝트명을 하나로 맞춘다. 삭제 없이 종료만 한다.
import { useLayoutEffect, useRef, useState } from 'react'
import type { Project } from '../types'
import { canManageProjects, orgName, useStore } from '../store'
import { useToast } from '../toast'
import { Empty } from '../components'
import { uid } from '../seed'
import { Select } from '../ui/Select'
import { Modal, originOf, type Origin } from '../ui/Modal'
import { ProjectName } from '../ui/ProjectName'
import { staggerIn } from '../stagger'
import { invalidCls, revealInvalid } from '../invalid'

type Draft = Omit<Project, 'id' | 'isCommon'> & { id?: string }

export default function ProjectsPage() {
  const { db, me, update } = useStore()
  const toast = useToast()
  const canEdit = canManageProjects(me)
  const [q, setQ] = useState('')
  const [onlyActive, setOnlyActive] = useState(true)
  const [draft, setDraft] = useState<Draft | null>(null)
  // 창은 누른 단추 자리에서 커져 열린다
  const [origin, setOrigin] = useState<Origin>(null)
  const open = (el: Element, d: Draft) => {
    setOrigin(originOf(el))
    setDraft(d)
  }

  const list = db.projects
    .filter((p) => (!onlyActive || p.status === 'active') && (!q || `${p.client} ${p.name} ${p.shortName}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => Number(a.isCommon) - Number(b.isCommon) || Number(a.status === 'closed') - Number(b.status === 'closed'))
  const teams = db.orgs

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

  function setStatus(p: Project, status: Project['status']) {
    update((db) => ({ ...db, projects: db.projects.map((x) => (x.id === p.id ? { ...x, status } : x)) }))
    toast(status === 'closed' ? `'${p.name}'을 종료했어요. 지난 보고에는 그대로 남아요` : `'${p.name}'을 다시 진행 중으로 바꿨어요`)
  }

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
            <button className="btn btn-main" onClick={(e) => open(e.currentTarget, { client: '', name: '', shortName: '', orgId: teams.find((t) => t.type === 'team')?.id ?? '', startDate: '', endDate: null, status: 'active' })}>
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
                <th>상태</th>
                {canEdit && <th aria-label="관리" />}
              </tr>
            </thead>
            <tbody ref={tbody}>
              {list.map((p) => (
                <tr key={p.id} data-id={p.id} className={p.status === 'closed' ? 'dim' : undefined}>
                  <td>{p.client || '-'}</td>
                  <td className="strong">
                    <ProjectName id={p.id} text={p.name} />
                    {p.isCommon && <span className="chip chip-note">고정 항목</span>}
                  </td>
                  <td>{p.shortName || '-'}</td>
                  <td>{orgName(db, p.orgId)}</td>
                  <td className="nowrap">{p.isCommon ? '-' : `${p.startDate || '?'} ~ ${p.endDate ?? ''}`}</td>
                  <td>
                    <span className={p.status === 'active' ? 'chip chip-ok' : 'chip'}>{p.status === 'active' ? '진행 중' : '종료'}</span>
                  </td>
                  {canEdit && (
                    <td>
                      {!p.isCommon && (
                        <div className="row end">
                          <button
                            className="btn btn-sub2 btn-sm"
                            onClick={(e) => open(e.currentTarget, { ...p })}
                          >
                            수정
                          </button>
                          <button className={`btn btn-sm ${p.status === 'active' ? 'btn-danger' : 'btn-sub'}`} onClick={() => setStatus(p, p.status === 'active' ? 'closed' : 'active')}>
                            {p.status === 'active' ? '종료' : '다시 진행'}
                          </button>
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        </div>
        {!canEdit && <p className="pane-foot faint small">목록에 없는 프로젝트는 팀장에게 추가를 요청해 주세요</p>}
      </section>
      </div>

      {draft && (
        <ProjectDialog
          draft={draft}
          origin={origin}
          onClose={() => setDraft(null)}
          onSave={(d) => {
            const name = d.name.trim()
            const key = (c: string, n: string) => `${c}|${n}`.replace(/\s/g, '')
            const dup = db.projects.find((p) => p.id !== d.id && key(p.client, p.name) === key(d.client, name))
            if (dup) return dup.status === 'closed' ? `'${dup.name}'은 종료된 프로젝트로 이미 있어요. 목록에서 다시 진행으로 바꿔 주세요` : `'${dup.name}'이 이미 있어요`
            update((db) => {
              const next: Project = { ...d, id: d.id ?? uid('p'), client: d.client.trim(), name, shortName: d.shortName.trim(), isCommon: false }
              return { ...db, projects: d.id ? db.projects.map((p) => (p.id === d.id ? next : p)) : [...db.projects, next] }
            })
            toast(d.id ? '프로젝트를 수정했어요. 지난 보고에도 바뀐 이름으로 보여요' : `'${name}'을 추가했어요`)
            setDraft(null)
            return null
          }}
        />
      )}
    </div>
  )
}

function ProjectDialog({ draft, origin, onClose, onSave }: { draft: Draft; origin: Origin; onClose: () => void; onSave: (d: Draft) => string | null }) {
  const { db } = useStore()
  const toast = useToast()
  const [d, setD] = useState(draft)
  // 비운 필수 칸·잘못된 칸 — 그 칸만 강조하고 토스트로 알린다. 입력을 시작하면 강조가 서서히 빠진다
  type Key = 'name' | 'orgId' | 'endDate'
  const [bad, setBad] = useState<Set<Key>>(new Set())
  const [was, setWas] = useState<Set<Key>>(new Set())
  const flag = (k: Key, msg: string) => {
    setBad(new Set([k]))
    setWas((w) => new Set(w).add(k))
    toast(msg, 'bad')
    revealInvalid()
  }
  const clear = (k: Key) => setBad((b) => (b.has(k) ? new Set([...b].filter((x) => x !== k)) : b))
  const cls = (k: Key) => invalidCls(bad.has(k), was.has(k))
  const submit = () => {
    if (!d.name.trim()) return flag('name', '사업명을 입력해 주세요')
    if (!d.orgId) return flag('orgId', '담당 조직을 선택해 주세요')
    if (d.endDate && d.startDate && d.endDate < d.startDate) return flag('endDate', '종료일을 시작일 뒤로 골라 주세요')
    const dup = onSave(d)
    if (dup) flag('name', dup)
  }

  return (
    <Modal
      title={d.id ? '프로젝트 수정' : '프로젝트 추가'}
      origin={origin}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-sub2" onClick={onClose}>
            취소
          </button>
          <button className="btn btn-main" onClick={submit}>
            {d.id ? '저장' : '추가'}
          </button>
        </>
      }
    >
        <label className="field">
          <span className="field-label">발주처</span>
          <input className="input" autoFocus value={d.client} placeholder="예: 한빛물류공사 (사내 과제는 '사내')" onChange={(e) => setD({ ...d, client: e.target.value })} />
        </label>
        <label className="field">
          <span className="field-label">사업명</span>
          <input className={`input${cls('name')}`} value={d.name} placeholder="예: 스마트물류 관제 플랫폼 구축" onChange={(e) => (setD({ ...d, name: e.target.value }), clear('name'))} />
        </label>
        <label className="field">
          <span className="field-label">약칭 (선택)</span>
          <input className="input" value={d.shortName} placeholder="예: 물류관제" onChange={(e) => setD({ ...d, shortName: e.target.value })} />
        </label>
        <label className="field">
          <span className="field-label">담당 조직</span>
          <Select
            aria-label="담당 조직"
            className={cls('orgId')}
            value={d.orgId}
            placeholder="조직 선택"
            options={db.orgs.map((o) => ({ value: o.id, label: o.name }))}
            onChange={(v) => (setD({ ...d, orgId: v }), clear('orgId'))}
          />
        </label>
        <div className="two-col">
          <label className="field">
            <span className="field-label">시작일</span>
            <input className="input" type="date" value={d.startDate} onChange={(e) => (setD({ ...d, startDate: e.target.value }), clear('endDate'))} />
          </label>
          <label className="field">
            <span className="field-label">종료일 (선택)</span>
            <input className={`input${cls('endDate')}`} type="date" value={d.endDate ?? ''} onChange={(e) => (setD({ ...d, endDate: e.target.value || null }), clear('endDate'))} />
          </label>
        </div>
    </Modal>
  )
}
