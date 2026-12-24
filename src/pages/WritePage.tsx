// 5-1 작성 — 한 주의 보고를 프로젝트별 묶음으로 쓰고 제출한다.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { playFlip, snapshotFlip } from '../flip'
import { swipeBack } from '../swipe'
import type { Db, ItemKind, Report, ReportItem } from '../types'
import { itemsOf, projectLabel, reportOf, teamOf, useStore } from '../store'
import { copyExcelCell, reportText } from '../rollup'
import { excelLine, itemsToText, parseText, textToItems } from '../listText'
import { ListEditor } from '../ui/ListEditor'
import { Select } from '../ui/Select'
import { Sortable } from '../ui/Sortable'
import { Modal, originOf, type Origin } from '../ui/Modal'
import { invalidCls, revealInvalid } from '../invalid'
import { MorphButton } from '../ui/MorphButton'
import { ChevronLeft, ChevronRight } from '../ui/Icons'
import { ProjectName } from '../ui/ProjectName'
import { useRoute } from '../route'
import { useToast } from '../toast'
import { uid } from '../seed'
import { currentWeekId, dueAt, dueText, shiftWeek, timeText, weekLabel } from '../week'

interface Block {
  key: string
  projectId: string
  done: string
  plan: string
  etc: string
}

const emptyBlock = (): Block => ({ key: uid('b'), projectId: '', done: '', plan: '', etc: '' })

function toLines(items: ReportItem[], projectId: string, kind: ItemKind) {
  return itemsToText(items, projectId, kind)
}

function blocksOf(db: Db, report: Report | undefined): Block[] {
  if (!report) return [emptyBlock()]
  const items = itemsOf(db, report.id)
  const ids = [...new Set(items.map((i) => i.projectId))]
  if (!ids.length) return [emptyBlock()]
  return ids.map((pid) => ({ key: uid('b'), projectId: pid, done: toLines(items, pid, 'done'), plan: toLines(items, pid, 'plan'), etc: toLines(items, pid, 'etc') }))
}

function parseLines(text: string, reportId: string, projectId: string, kind: ItemKind, start: number) {
  let order = start
  return textToItems(text, (content, parentItemId, plain) => ({ id: uid('i'), reportId, projectId, kind, content, parentItemId, plain: plain || undefined, sortOrder: order++ }))
}

type Need = 'project' | 'content'
const isBlank = (b: Block) => !b.done.trim() && !b.plan.trim() && !b.etc.trim()

export default function WritePage() {
  const { params, setParams } = useRoute()
  const thisWeek = currentWeekId()
  const weekId = params.get('week') ?? thisWeek
  // 주차가 바뀌면 입력 상태를 새로 시작한다
  return <WriteForm key={weekId} weekId={weekId} thisWeek={thisWeek} onWeek={(w) => setParams({ week: w === thisWeek ? undefined : w })} />
}

function WriteForm({ weekId, thisWeek, onWeek: goWeek }: { weekId: string; thisWeek: string; onWeek: (w: string) => void }) {
  // 주차를 옮길 때 머리의 단추·상태 표시와 본문 칸 높이가 툭 튀지 않게 — 바꾸기 전 자리를 재 두고, 새로 그린 뒤 그 자리에서 미끄러지게
  // 카드 칸 안에서만 블러 페이드 전환(아틀라스 125를 줄인 것) — 지난 주면 오른쪽으로, 다음 주면 왼쪽으로 살짝 밀린다.
  // 머리의 단추·상태 표시는 제자리로 미끄러진다
  const onWeek = (w: string) => {
    swipeBack('.stage .page-body > .sheet', w < weekId ? 'prev' : 'next')
    snapshotFlip()
    goWeek(w)
  }
  useLayoutEffect(() => playFlip(), [])
  const { db, me, update } = useStore()
  const toast = useToast()
  const report = reportOf(db, me.id, weekId)
  const due = dueText(weekId)
  const readOnly = !!report && report.status === 'submitted' && due.over
  const late = !!report?.submittedAt && new Date(report.submittedAt) > dueAt(weekId)

  const [blocks, setBlocks] = useState<Block[]>(() => blocksOf(db, report))
  const [dirty, setDirty] = useState(false)
  const [savedAt, setSavedAt] = useState<string | null>(report?.updatedAt ?? null)
  // 비운 필수 칸 — 카드 key 별로 '프로젝트'·'내용'. 한 번 강조됐던 칸은 빠질 때도 천천히(wasBad)
  const [errors, setErrors] = useState<Map<string, Set<Need>>>(new Map())
  const [wasBad, setWasBad] = useState<Set<string>>(new Set())
  const [showDup, setShowDup] = useState(false)
  const [preview, setPreview] = useState<Origin | false>(false)
  const [leaving, setLeaving] = useState<Set<string>>(new Set())
  const reportId = useRef(report?.id ?? uid('r'))

  const prevWeek = shiftWeek(weekId, -1)
  const lastReport = reportOf(db, me.id, prevWeek)
  const lastPlanCount = lastReport ? itemsOf(db, lastReport.id).filter((i) => i.kind === 'plan').length : 0

  const options = useMemo(
    () => [...db.projects].filter((p) => p.status === 'active' || blocks.some((b) => b.projectId === p.id)).sort((a, b) => Number(a.isCommon) - Number(b.isCommon)),
    [db.projects, blocks],
  )
  const dupIds = useMemo(() => {
    const seen = new Map<string, number>()
    blocks.forEach((b) => b.projectId && seen.set(b.projectId, (seen.get(b.projectId) ?? 0) + 1))
    return [...seen].filter(([, n]) => n > 1).map(([id]) => id)
  }, [blocks])

  // 미리보기의 과제 순서 = 묶음 순서. 끌어다 놓으면 묶음 순서가 바뀌고 저장된 항목 순번·취합 텍스트에도 이어진다
  const orderIds = [...new Set(blocks.filter((b) => b.projectId).map((b) => b.projectId))]
  function reorder(ids: string[]) {
    setBlocks((cur) => {
      const rest = cur.filter((b) => !b.projectId)
      const sorted = ids.flatMap((id) => cur.filter((b) => b.projectId === id))
      return [...sorted, ...rest]
    })
    setDirty(true)
  }

  function persist(status: 'draft' | 'submitted') {
    const id = reportId.current
    const now = new Date().toISOString()
    const team = teamOf(db, me.id)
    let order = 0
    const items: ReportItem[] = []
    for (const b of blocks) {
      if (!b.projectId) continue
      const d = parseLines(b.done, id, b.projectId, 'done', order)
      order += d.length
      const p = parseLines(b.plan, id, b.projectId, 'plan', order)
      order += p.length
      const e = parseLines(b.etc, id, b.projectId, 'etc', order)
      order += e.length
      items.push(...d, ...p, ...e)
    }
    update((cur) => {
      const old = cur.reports.find((r) => r.id === id)
      const next: Report = {
        id, userId: me.id, weekId, orgId: old?.orgId ?? team?.id ?? '', status,
        submittedAt: status === 'submitted' ? now : null, updatedAt: now,
      }
      return {
        ...cur,
        reports: old ? cur.reports.map((r) => (r.id === id ? next : r)) : [...cur.reports, next],
        items: [...cur.items.filter((i) => i.reportId !== id), ...items],
      }
    })
    setSavedAt(now)
    setDirty(false)
  }

  // 입력을 멈추고 1초 뒤 임시 저장. 제출한 보고를 고치면 '작성 중'으로 돌아가 다시 제출해야 한다
  const persistRef = useRef(persist)
  useEffect(() => {
    persistRef.current = persist
  })
  useEffect(() => {
    if (!dirty) return
    const t = setTimeout(() => persistRef.current('draft'), 1000)
    return () => clearTimeout(t)
  }, [dirty, blocks])

  function edit(key: string, patch: Partial<Block>) {
    setBlocks((l) => l.map((b) => (b.key === key ? { ...b, ...patch } : b)))
    // 그 칸에 입력을 시작하면 강조가 서서히 빠진다
    const touched: Need[] = 'projectId' in patch ? ['project'] : ['content']
    setErrors((e) => {
      const cur = e.get(key)
      if (!cur || !touched.some((t) => cur.has(t))) return e
      const n = new Map(e)
      const left = new Set([...cur].filter((t) => !touched.includes(t)))
      if (left.size) n.set(key, left)
      else n.delete(key)
      return n
    })
    setDirty(true)
  }

  // 삭제 — 카드가 흐려지며 높이가 접히고, 아래 카드·단추가 그만큼 부드럽게 올라온다
  function remove(key: string) {
    // 접히는 높이를 지금 높이에서 시작하게 고정해 둔다
    const el = document.querySelector<HTMLElement>(`[data-sort-id="${key}"]`)
    if (el) {
      el.style.transition = ''
      el.style.height = `${el.offsetHeight}px`
    }
    requestAnimationFrame(() => setLeaving((s) => new Set(s).add(key)))
    window.setTimeout(() => {
      setBlocks((l) => (l.length === 1 ? [emptyBlock()] : l.filter((b) => b.key !== key)))
      setLeaving((s) => {
        const n = new Set(s)
        n.delete(key)
        return n
      })
      setDirty(true)
    }, 460)
  }

  function reorderBlocks(keys: string[]) {
    setBlocks((cur) => keys.map((k) => cur.find((b) => b.key === k)).filter((b): b is Block => !!b))
    setDirty(true)
  }

  function loadLastWeek() {
    if (!lastReport) return
    const items = itemsOf(db, lastReport.id)
    const pids = [...new Set(items.filter((i) => i.kind === 'plan').map((i) => i.projectId))]
    setBlocks((cur) => {
      const base = cur.filter((b) => !(isBlank(b) && !b.projectId)).map((b) => ({ ...b }))
      for (const pid of pids) {
        const text = toLines(items, pid, 'plan')
        const same = base.find((b) => b.projectId === pid)
        if (same) same.done = same.done.trim() ? `${same.done}\n${text}` : text
        else base.push({ key: uid('b'), projectId: pid, done: text, plan: '', etc: '' })
      }
      return base.length ? base : [emptyBlock()]
    })
    setDirty(true)
    toast(`지난주 계획 ${lastPlanCount}줄을 금주 실적으로 불러왔어요`)
  }

  function mergeDuplicates() {
    setBlocks((cur) => {
      const out: Block[] = []
      for (const b of cur) {
        const same = out.find((x) => x.projectId && x.projectId === b.projectId)
        if (!same) out.push({ ...b })
        else {
          same.done = [same.done, b.done].filter((s) => s.trim()).join('\n')
          same.plan = [same.plan, b.plan].filter((s) => s.trim()).join('\n')
          same.etc = [same.etc, b.etc].filter((s) => s.trim()).join('\n')
        }
      }
      return out
    })
    setShowDup(false)
    setDirty(true)
    toast('같은 프로젝트를 한 묶음으로 합쳤어요')
  }

  function submit(): boolean {
    const filled = blocks.filter((b) => b.projectId || !isBlank(b))
    // 아무것도 안 썼으면 첫 카드의 프로젝트·내용이 필수
    const check = filled.length ? filled : blocks.slice(0, 1)
    const bad = new Map<string, Set<Need>>()
    for (const b of check) {
      const need = new Set<Need>()
      if (!b.projectId) need.add('project')
      if (isBlank(b)) need.add('content')
      if (need.size) bad.set(b.key, need)
    }
    if (bad.size) {
      setErrors(bad)
      setWasBad((w) => new Set([...w, ...[...bad].flatMap(([k, n]) => [...n].map((t) => `${k}:${t}`))]))
      // 무엇이 비었는지 첫 카드 기준으로 짧게
      const [k, need] = [...bad][0]
      const no = blocks.length > 1 ? `${blocks.findIndex((b) => b.key === k) + 1}번 카드 ` : ''
      const what = need.has('project') && need.has('content') ? '프로젝트를 고르고 금주 실적이나 차주 계획을 입력해 주세요' : need.has('project') ? '프로젝트를 선택해 주세요' : '금주 실적이나 차주 계획을 입력해 주세요'
      toast(`${no}${what}${bad.size > 1 ? ` 외 ${bad.size - 1}곳` : ''}`, 'bad')
      revealInvalid()
      return false
    }
    if (dupIds.length) {
      setShowDup(true)
      toast('같은 프로젝트가 두 번 있어요. 합친 뒤 제출해 주세요', 'bad')
      return false
    }
    setBlocks((l) => (l.length > 1 ? l.filter((b) => b.projectId || !isBlank(b)) : l))
    persist('submitted')
    toast(due.over ? '제출했어요. 마감이 지나 지각 제출로 표시돼요' : '제출했어요. 마감 전까지 고칠 수 있어요')
    return true
  }

  const contentCls = (key: string) => invalidCls(!!errors.get(key)?.has('content'), wasBad.has(`${key}:content`))

  // 프로젝트 카드 — 손잡이를 잡고 끌어 순서를 바꾸고, 오른쪽 위 삭제로 뺀다
  const renderCard = (b: Block, i: number) => (
    <div className="card-inner">
      <div className="block-head">
        <span className="block-no">{i + 1}</span>
        <Select
          className={`block-select${invalidCls(!!errors.get(b.key)?.has('project'), wasBad.has(`${b.key}:project`))}`}
          aria-label={`${i + 1}번 카드 프로젝트`}
          value={b.projectId}
          disabled={readOnly}
          placeholder="프로젝트 선택"
          options={options.map((p) => ({ value: p.id, label: projectLabel(db, p.id), description: p.status === 'closed' ? '종료' : p.isCommon ? '과제가 아닌 일' : undefined }))}
          onChange={(v) => edit(b.key, { projectId: v })}
        />
        {!readOnly && (
          <button className="btn btn-danger btn-sm card-delete" aria-label={`${i + 1}번 프로젝트 카드 삭제`} onClick={() => remove(b.key)}>
            삭제
          </button>
        )}
      </div>
      <div className="block-body">
        <div className="field">
          <span className="field-label">금주 실적</span>
          <ListEditor aria-label="금주 실적" className={contentCls(b.key)} value={b.done} readOnly={readOnly} placeholder="- 를 치고 띄우면 목록, 탭은 한 단계 안쪽" onChange={(v) => edit(b.key, { done: v })} />
        </div>
        <div className="field">
          <span className="field-label">차주 계획</span>
          <ListEditor aria-label="차주 계획" className={contentCls(b.key)} value={b.plan} readOnly={readOnly} placeholder="다음 주에 할 일" onChange={(v) => edit(b.key, { plan: v })} />
        </div>
        <div className="field field-etc">
          <span className="field-label">
            기타 <span className="faint">이슈·요청·일정 등, 없으면 비워 두기</span>
          </span>
          <ListEditor aria-label="기타" minLines={1} value={b.etc} readOnly={readOnly} placeholder="예: 요구사항 감리 예정(12/15~12/17)" onChange={(v) => edit(b.key, { etc: v })} />
        </div>
      </div>
    </div>
  )

  const status = !report ? { label: '아직 안 썼어요', cls: 'chip' } : report.status === 'draft' ? { label: '작성 중', cls: 'chip chip-note' } : { label: late ? '지각 제출' : '제출함', cls: late ? 'chip chip-bad' : 'chip chip-ok' }
  const editedAfterSubmit = report?.status === 'draft' && !!report.submittedAt

  return (
    <div className="page">
      <div className="page-top">
      <header className="page-head">
        <div>
          <div className="week-nav">
            <button data-flip="prev" className="btn btn-sub2 btn-icon" aria-label="이전 주" onClick={() => onWeek(prevWeek)}>
              <ChevronLeft />
            </button>
            <span data-flip="label" className="week-label">{weekLabel(weekId)}</span>
            <button data-flip="next" className="btn btn-sub2 btn-icon" aria-label="다음 주" disabled={weekId >= shiftWeek(thisWeek, 1)} onClick={() => onWeek(shiftWeek(weekId, 1))}>
              <ChevronRight />
            </button>
            {weekId !== thisWeek && (
              <button data-flip="today" className="btn btn-sub2 btn-sm" onClick={() => onWeek(thisWeek)}>
                이번 주로
              </button>
            )}
          </div>
        </div>
        <div className="head-meta">
          <span data-flip="status" className={status.cls}>{status.label}</span>
          <span data-flip="due" className={due.over ? 'meta warn' : 'meta'}>{due.text}</span>
        </div>
      </header>
      </div>

      <div className="page-body">
      <section className="sheet sheet-bare">
        {readOnly ? (
          <p className="notice">마감이 지난 주차라 읽기만 할 수 있어요</p>
        ) : (
          <>
            {editedAfterSubmit && <p className="notice notice-warn">제출한 뒤 내용을 고쳤어요. 다시 제출해야 취합에 들어가요</p>}
            <div className="toolbar">
              <button className="btn btn-sub" disabled={!lastReport || !lastPlanCount} onClick={loadLastWeek}>
                지난주 계획 불러오기
              </button>
              <span className="hint">{!lastReport || !lastPlanCount ? '지난주 보고가 없어요' : `지난주 차주 계획 ${lastPlanCount}줄을 금주 실적으로 가져와요`}</span>
            </div>
          </>
        )}

        {showDup && dupIds.length > 0 && (
          <div className="notice notice-warn row">
            <span>{dupIds.map((id) => `'${projectLabel(db, id)}'`).join(', ')}이 두 번 있어요</span>
            <button className="btn btn-sub btn-sm" onClick={mergeDuplicates}>
              한 묶음으로 합치기
            </button>
          </div>
        )}

        {readOnly ? (
          <ol className="sortable cards">
            {blocks.map((b, i) => (
              <li key={b.key} className="sort-item card">
                <div className="sort-body">{renderCard(b, i)}</div>
              </li>
            ))}
          </ol>
        ) : (
          <Sortable
            className="cards"
            ids={blocks.map((b) => b.key)}
            label={(k) => {
              const b = blocks.find((x) => x.key === k)
              return b?.projectId ? projectLabel(db, b.projectId) : '프로젝트 카드'
            }}
            itemClass={(k) => {
              const b = blocks.find((x) => x.key === k)
              return `card${leaving.has(k) ? ' leaving' : ''}${b && dupIds.includes(b.projectId) ? ' block-dup' : ''}`
            }}
            render={(k, i) => renderCard(blocks.find((x) => x.key === k)!, i)}
            onChange={reorderBlocks}
          />
        )}

        {!readOnly && (
          <div className="add-row">
            <button className="btn btn-sub" onClick={() => setBlocks((l) => [...l, emptyBlock()])}>
              + 프로젝트 추가
            </button>
            <span className="hint">과제가 아닌 일(입사·교육·제안 검토 등)은 '공통 업무'로 써 주세요. 목록에 없는 과제는 팀장에게 추가를 요청해 주세요</span>
          </div>
        )}

      </section>

      </div>
      {!readOnly && (
        <footer className="action-bar">
          <span className="meta">{dirty ? '저장하는 중…' : savedAt ? `${timeText(savedAt)}에 저장했어요` : '쓰는 내용은 자동으로 저장돼요'}</span>
          <div className="row">
            <button className="btn btn-sub2" onClick={(e) => setPreview(originOf(e.currentTarget))}>
              미리보기
            </button>
            <button
              className="btn btn-sub2"
              disabled={!report}
              onClick={async () => {
                if (!report) return
                toast((await copyExcelCell(reportText(db, report))) ? '엑셀 칸 형식으로 복사했어요' : '복사하지 못했어요', 'ok')
              }}
            >
              엑셀 형식으로 복사
            </button>
            <MorphButton
              label="임시 저장"
              doneLabel="저장함"
              action={() => {
                if (report?.status === 'submitted' && !dirty) {
                  toast('고친 내용이 없어요. 제출한 그대로예요')
                  return false
                }
                persist('draft')
                toast('임시 저장했어요')
              }}
            />
            <MorphButton
              className="btn btn-main"
              label={report?.status === 'submitted' && !dirty ? '제출함' : report?.submittedAt ? '다시 제출' : '제출'}
              doneLabel="제출함"
              disabled={report?.status === 'submitted' && !dirty}
              finished={report?.status === 'submitted' && !dirty}
              action={submit}
            />
          </div>
        </footer>
      )}

      {preview && (
        <Modal title="보고 미리보기" wide origin={preview || null} onClose={() => setPreview(false)}
          footer={
            <>
              <button
                className="btn btn-main"
                onClick={async () => toast((await copyExcelCell(previewText(blocks, (id) => projectLabel(db, id)))) ? '엑셀 칸 형식으로 복사했어요' : '복사하지 못했어요')}
              >
                엑셀 형식으로 복사
              </button>
              <button className="btn btn-sub2" onClick={() => setPreview(false)}>
                닫기
              </button>
            </>
          }
        >
          <div className="preview">
            <div className="preview-order">
              <p className="col-label">과제 순서{readOnly ? '' : ' · 끌어다 놓아 바꿔요'}</p>
              {orderIds.length === 0 ? (
                <p className="faint">프로젝트를 고른 묶음이 없어요</p>
              ) : readOnly ? (
                <ol className="sortable">
                  {orderIds.map((id) => (
                    <li key={id} className="sort-item">
                      <div className="sort-body">{projectLabel(db, id)}</div>
                    </li>
                  ))}
                </ol>
              ) : (
                <Sortable ids={orderIds} label={(id) => projectLabel(db, id)} render={(id) => projectLabel(db, id)} onChange={reorder} />
              )}
            </div>
            <div className="preview-text">
              <p className="col-label">주간보고 미리보기 · 복사하면 엑셀 칸에서 깨지지 않는 글자로 바뀌어요</p>
              <PreviewDoc blocks={blocks} />
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}

/** 입력 중인 묶음을 엑셀 칸 형식으로 — 저장 전에도 바로 보이게 */
type Kind = 'done' | 'plan' | 'etc'
const PREVIEW_KINDS: { key: Kind; title: string }[] = [
  { key: 'done', title: '[금주실적]' },
  { key: 'plan', title: '[차주계획]' },
  { key: 'etc', title: '[기타]' },
]

/** 미리보기 묶음 — 구획마다 과제와 그 아래 줄(깊이 포함). 기타가 비면 구획을 뺀다 */
function previewModel(blocks: Block[]) {
  return PREVIEW_KINDS.map((k) => ({
    ...k,
    groups: blocks
      .filter((b) => b.projectId && b[k.key].trim())
      .map((b) => ({ pid: b.projectId, lines: parseText(b[k.key]).filter((l) => l.text.trim()) })),
  })).filter((sec) => sec.key !== 'etc' || sec.groups.length)
}

/** 엑셀 칸에 붙여 넣을 글 */
function previewText(blocks: Block[], label: (id: string) => string) {
  const out: string[] = []
  for (const sec of previewModel(blocks)) {
    if (out.length) out.push('')
    out.push(sec.title)
    if (!sec.groups.length) out.push('   - 없음')
    sec.groups.forEach((g, i) => {
      out.push(`${i + 1}. ${label(g.pid)}`)
      for (const l of g.lines) out.push(excelLine(Math.max(0, l.level), l.level < 0, l.text.trim()))
    })
  }
  return out.join('\n')
}

/** 화면에 보이는 미리보기 — 작성 칸과 같은 목록 모양(깊이별 불릿·들여쓰기) */
function PreviewDoc({ blocks }: { blocks: Block[] }) {
  return (
    <div className="preview-doc">
      {previewModel(blocks).map((sec) => (
        <section key={sec.key} className="pv-section">
          <p className="pv-title">{sec.title}</p>
          {!sec.groups.length && <p className="faint">없음</p>}
          {sec.groups.map((g, i) => (
            <div key={g.pid} className="pv-group">
              <p className="pv-project">
                {i + 1}. <ProjectName id={g.pid} />
              </p>
              {g.lines.map((l, j) => (
                <div key={j} className="le-line pv-line" data-level={l.level}>
                  {l.level >= 0 && <span className="le-bullet" aria-hidden />}
                  <span>{l.text}</span>
                </div>
              ))}
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}
