// 5-1 작성 — 한 주의 보고를 프로젝트별 묶음으로 쓰고 제출한다.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { playFlip, snapshotFlip } from '../flip'
import { swipeBack } from '../swipe'
import type { Db, ItemKind, Report, ReportItem } from '../types'
import { SESSION_CHANGED, itemsOf, projectLabel, reportOf, useStore } from '../store'
import { ApiError, errorText } from '../api/client'
import { useLoad } from '../useLoad'
import { LoadNotice } from '../components'
import { copyExcelCell } from '../rollup'
import { clearDraft, loadDraft, saveDraft, type Draft } from '../draft'
import { excelLine, itemsToText, parseText, textToItems } from '../listText'
import { ListEditor } from '../ui/ListEditor'
import { WeekEvents } from '../ui/WeekEvents'
import { etcLine } from '../calendar/util'
import type { CalEvent } from '../api/calendar'
import { Combobox } from '../ui/Combobox'
import { Sortable } from '../ui/Sortable'
import { ProjectDialog } from './ProjectDialog'
import { newProjectDraft, saveProjectDraft } from '../projectDraft'
import { Modal, originOf, type Origin } from '../ui/Modal'
import { invalidCls, revealInvalid } from '../invalid'
import { MorphButton } from '../ui/MorphButton'
import { ChevronLeft, ChevronRight } from '../ui/Icons'
import { ProjectName } from '../ui/ProjectName'
import { useRoute } from '../route'
import { useToast } from '../toast'
import { uid } from '../seed'
import { currentWeekId, dueText, shiftWeek, timeText, weekLabel } from '../week'
import { HelpTip } from '../ui/HelpTip'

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

const blocksOfDraft = (d: Draft): Block[] => d.blocks.map((b) => ({ ...b, key: uid('b') }))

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
  const { loadMyReport } = useStore()
  // 불러온 주는 다시 부르지 않는다 — 쓰는 중인 보고를 옛 응답이 덮지 않게
  const { state, retry, markReady } = useLoad(weekId, () => loadMyReport(weekId), { once: true })
  if (state.status !== 'ready')
    return (
      <div className="page">
        <div className="page-body">
          <section className="sheet">
            <LoadNotice state={state} onRetry={retry} />
            {weekId !== thisWeek && (
              <button className="btn btn-sub btn-sm" onClick={() => setParams({ week: undefined })}>
                이번 주로
              </button>
            )}
          </section>
        </div>
      </div>
    )
  // 주차가 바뀌면 입력 상태를 새로 시작한다
  return (
    <WriteForm
      key={weekId}
      weekId={weekId}
      thisWeek={thisWeek}
      onWeek={(w) => {
        markReady(w)
        setParams({ week: w === thisWeek ? undefined : w })
      }}
    />
  )
}

function WriteForm({ weekId, thisWeek, onWeek: goWeek }: { weekId: string; thisWeek: string; onWeek: (w: string) => void }) {
  const { db, me, dueAt, loadMyReport, submitMyReport, saveProject } = useStore()
  const toast = useToast()
  // 주차를 옮길 때 머리의 단추·상태 표시와 본문 칸 높이가 툭 튀지 않게 — 바꾸기 전 자리를 재 두고, 새로 그린 뒤 그 자리에서 미끄러지게
  // 카드 칸 안에서만 블러 페이드 전환(아틀라스 125를 줄인 것) — 지난 주면 오른쪽으로, 다음 주면 왼쪽으로 살짝 밀린다.
  // 머리의 단추·상태 표시는 제자리로 미끄러진다
  // 새 주를 받아 둔 뒤 옮긴다 — 받지 못하면 이 주에 머문다. 저장하지 않은 글은 버린다
  const moving = useRef(false)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => void (alive.current = false)
  }, [])
  const onWeek = async (w: string) => {
    if (moving.current) return
    moving.current = true
    try {
      await loadMyReport(w)
    } catch (e) {
      return toast(errorText(e), 'bad')
    } finally {
      moving.current = false
    }
    // 받는 사이 다른 메뉴로 갔으면 옮기지 않는다
    if (!alive.current) return
    swipeBack('.stage .page-body > .sheet', w < weekId ? 'prev' : 'next')
    snapshotFlip()
    goWeek(w)
  }
  useLayoutEffect(() => playFlip(), [])
  const report = reportOf(db, me.id, weekId)
  const dueDate = new Date(dueAt[weekId])
  const due = dueText(dueDate)
  const readOnly = !!report && report.status === 'submitted' && due.over
  const late = !!report?.submittedAt && new Date(report.submittedAt) > dueDate

  // 이 브라우저에 임시 저장한 글 — 있으면 제출한 내용 대신 이어서 쓴다
  const [draft, setDraft] = useState<Draft | null>(() => (readOnly ? null : loadDraft(me.id, weekId)))
  const [blocks, setBlocks] = useState<Block[]>(() => (draft ? blocksOfDraft(draft) : blocksOf(db, report)))
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(0)
  // 제출한 내용과 다른 글이 있다
  const changed = dirty || saving > 0 || !!draft
  // 비운 필수 칸 — 카드 key 별로 '프로젝트'·'내용'. 한 번 강조됐던 칸은 빠질 때도 천천히(wasBad)
  const [errors, setErrors] = useState<Map<string, Set<Need>>>(new Map())
  const [wasBad, setWasBad] = useState<Set<string>>(new Set())
  const [showDup, setShowDup] = useState(false)
  const [preview, setPreview] = useState<Origin | false>(false)
  const [leaving, setLeaving] = useState<Set<string>>(new Set())
  // 새 프로젝트 창 — 저장하면 key 의 카드(없으면 비어 있는 카드, 그도 없으면 새 카드)에 바로 골라 준다
  const [creating, setCreating] = useState<{ origin: Origin; key: string | null } | null>(null)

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

  /** 서버에 제출한다. 실패하면 알리고 false — 글은 화면에 그대로 남는다 */
  async function send() {
    // 줄 번호는 서버가 새로 매긴다. 여기 id 는 안쪽 줄이 바깥 줄을 가리키는 데만 쓴다
    const id = report?.id ?? ''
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
    // 보내는 동안 또 고치면 dirty 가 다시 켜져 저장하지 않은 글로 남는다
    setDirty(false)
    setSaving((n) => n + 1)
    try {
      await submitMyReport(me.id, weekId, items)
      clearDraft(me.id, weekId)
      setDraft(null)
      return true
    } catch (e) {
      setDirty(true)
      if (!(e instanceof ApiError && e.code === SESSION_CHANGED)) toast(errorText(e), 'bad')
      return false
    } finally {
      setSaving((n) => n - 1)
    }
  }

  function saveTemp() {
    if (!dirty && (draft || report)) {
      toast('고친 내용이 없어요')
      return false
    }
    const saved = saveDraft(me.id, weekId, blocks)
    if (!saved) {
      toast('이 브라우저에 저장하지 못했어요. 쓰던 글을 복사해 두고 다시 시도해 주세요', 'bad')
      return false
    }
    setDraft(saved)
    setDirty(false)
    toast('이 브라우저에 임시 저장했어요')
    return true
  }

  /** 제출한 내용으로 돌아간다. 임시 저장한 글은 지운다 */
  function dropDraft() {
    clearDraft(me.id, weekId)
    setDraft(null)
    show(blocksOf(db, report))
    toast('제출한 내용으로 되돌렸어요')
  }

  /** 마지막으로 임시 저장하거나 제출한 내용으로 되돌린다 */
  function revert() {
    show(draft ? blocksOfDraft(draft) : blocksOf(db, report))
    toast(draft ? '임시 저장한 내용으로 되돌렸어요' : '제출한 내용으로 되돌렸어요')
  }

  function show(next: Block[]) {
    setBlocks(next)
    setErrors(new Map())
    setShowDup(false)
    setDirty(false)
  }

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

  /** 카드를 더한 뒤 화면 안으로 끌어오고 프로젝트 칸에 초점을 준다. 목록이 위쪽 단추 아래로 스크롤되므로 보이는 곳에 있어야 한다 */
  function reveal(key: string, focus: boolean) {
    // 새 카드가 그려진 다음 프레임에 찾는다
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const el = document.querySelector<HTMLElement>(`[data-sort-id="${key}"]`)
        if (!el) return
        el.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
        if (focus) el.querySelector<HTMLElement>('.combo-input')?.focus({ preventScroll: true })
      }),
    )
  }

  function addBlock() {
    const b = emptyBlock()
    setBlocks((l) => [...l, b])
    setDirty(true)
    reveal(b.key, true)
  }

  /** 새 프로젝트 창 열기 — 지금 줄(key)이 없으면 아직 프로젝트를 안 고른 첫 카드 */
  function openCreate(origin: Origin, key?: string) {
    setCreating({ origin, key: key ?? blocks.find((b) => !b.projectId)?.key ?? null })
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

  /** 이번 주 휴가·외근 안내의 '기타에 넣기' — 그 프로젝트(없으면 공통) 묶음의 기타 칸 끝에 한 줄씩. 이미 있는 줄은 건너뛴다 */
  function addToEtc(events: CalEvent[]) {
    const common = db.projects.find((p) => p.isCommon)?.id ?? ''
    const put = (list: Block[], e: CalEvent): Block[] => {
      const line = etcLine(e)
      const pid = e.projectId ?? common
      const target = pid ? list.find((b) => b.projectId === pid) : list[0]
      if (target?.etc.split('\n').some((l) => l.trim() === line)) return list
      if (target) return list.map((b) => (b === target ? { ...b, etc: [b.etc, line].filter((x) => x.trim()).join('\n') } : b))
      const blank = list.find((b) => !b.projectId && isBlank(b))
      return blank ? list.map((b) => (b === blank ? { ...b, projectId: pid, etc: line } : b)) : [...list, { ...emptyBlock(), projectId: pid, etc: line }]
    }
    let next = blocks
    let added = 0
    for (const e of events) {
      const after = put(next, e)
      if (after !== next) added++
      next = after
    }
    if (!added) return toast('이미 기타에 들어 있어요')
    setBlocks(next)
    setDirty(true)
    toast(added > 1 ? `${added}건을 기타에 넣었어요` : '기타에 넣었어요')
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

  async function submit(): Promise<boolean> {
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
    if (!(await send())) return false
    toast(due.over ? '제출했어요. 마감이 지나 지각 제출로 표시돼요' : '제출했어요. 마감 전까지 고칠 수 있어요')
    return true
  }

  // 기타 칸에서 탭 — 다음 블록이 있으면 그 블록의 프로젝트 콤보박스로, 없으면 어떤 단추로도 가지 않고 그 자리에 머문다(null)
  const nextBlockCombo = (dir: 1 | -1, from: HTMLElement) => {
    if (dir === -1) return undefined
    const next = from.closest('li.sort-item')?.nextElementSibling?.querySelector<HTMLElement>('.combo-input')
    return next ?? null
  }

  const contentCls = (key: string) => invalidCls(!!errors.get(key)?.has('content'), wasBad.has(`${key}:content`))

  // 프로젝트 카드 — 손잡이를 잡고 끌어 순서를 바꾸고, 오른쪽 위 삭제로 뺀다
  const renderCard = (b: Block, i: number) => (
    <div className="card-inner">
      <div className="block-head">
        <span className="block-no">{i + 1}</span>
        <div
          className="block-select-wrap"
          onKeyDown={(e) => {
            // 첫 블록의 프로젝트 콤보박스에서 쉬프트+탭은 위쪽 버튼으로 가지 않고 머문다
            if (e.key === 'Tab' && e.shiftKey && i === 0) e.preventDefault()
          }}
        >
        <Combobox
          className="block-select"
          inputClassName={invalidCls(!!errors.get(b.key)?.has('project'), wasBad.has(`${b.key}:project`)).trim()}
          aria-label={`${i + 1}번 카드 프로젝트`}
          value={b.projectId}
          disabled={readOnly}
          placeholder="프로젝트 선택"
          emptyText="검색 결과가 없어요"
          options={options.map((p) => ({ value: p.id, label: projectLabel(db, p.id), description: p.status === 'closed' ? '종료' : p.isCommon ? '과제가 아닌 일' : undefined }))}
          onChange={(v) => edit(b.key, { projectId: v })}
          action={
            readOnly
              ? undefined
              : {
                  label: '프로젝트 추가',
                  onSelect: () => openCreate(originOf(document.querySelector(`[data-sort-id="${b.key}"] .combo-input`) ?? document.body), b.key),
                }
          }
        />
        </div>
      </div>
      <div className="block-body">
        <div className="field">
          <span className="field-label">
            금주 실적
            <HelpTip
              label="입력 방법"
              rows={[
                ['- 내용', '목록'],
                ['Enter', '새 항목 (빈 항목에서 목록 끝)'],
                ['Tab', '한 단계 안쪽 (3단계까지)'],
                ['Shift+Tab', '한 단계 바깥'],
                ['->', '→'],
                ['⌘/Ctrl+Z', '되돌리기'],
              ]}
            />
          </span>
          <ListEditor aria-label="금주 실적" className={contentCls(b.key)} value={b.done} readOnly={readOnly} placeholder="- 를 치면 목록이 돼요. 탭은 들여쓰기, 목록이 아니면 다음 칸으로" onChange={(v) => edit(b.key, { done: v })} />
        </div>
        <div className="field">
          <span className="field-label">차주 계획</span>
          <ListEditor aria-label="차주 계획" className={contentCls(b.key)} value={b.plan} readOnly={readOnly} placeholder="다음 주에 할 일" onChange={(v) => edit(b.key, { plan: v })} />
        </div>
        <div className="field field-etc">
          <span className="field-label">
            기타
          </span>
          <ListEditor aria-label="기타" minLines={1} tabOut={nextBlockCombo} value={b.etc} readOnly={readOnly} placeholder="예: 요구사항 감리 예정(12/15~12/17)" onChange={(v) => edit(b.key, { etc: v })} />
        </div>
      </div>
      {!readOnly && (
        <button className="btn btn-danger btn-sm card-delete" tabIndex={-1} aria-label={`${i + 1}번 프로젝트 카드 삭제`} onClick={() => remove(b.key)}>
            삭제
        </button>
      )}
    </div>
  )

  const status = !report ? (draft ? { label: '작성 중', cls: 'chip chip-note' } : { label: '아직 안 썼어요', cls: 'chip' }) : report.status === 'draft' ? { label: '작성 중', cls: 'chip chip-note' } : { label: late ? '지각 제출' : '제출함', cls: late ? 'chip chip-bad' : 'chip chip-ok' }
  const editedAfterSubmit = report?.status === 'draft' && !!report.submittedAt

  return (
    <div className="page">
      <div className="page-top">
      <header className="page-head">
        <div>
          <div className="week-nav">
            <button data-flip="prev" className="btn btn-sub btn-icon" aria-label="이전 주" onClick={() => onWeek(prevWeek)}>
              <ChevronLeft />
            </button>
            <span data-flip="label" className="week-label">{weekLabel(weekId)}</span>
            <button data-flip="next" className="btn btn-sub btn-icon" aria-label="다음 주" disabled={weekId >= shiftWeek(thisWeek, 1)} onClick={() => onWeek(shiftWeek(weekId, 1))}>
              <ChevronRight />
            </button>
            {weekId !== thisWeek && (
              <button data-flip="today" className="btn btn-sub btn-sm" onClick={() => onWeek(thisWeek)}>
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
      {!readOnly && <WeekEvents weekId={weekId} onInsert={addToEtc} />}
      {!readOnly && (
        <div className="toolbar" role="group" aria-label="보고 항목 도구">
          <span className="tool-item">
            <button className="btn btn-main" onClick={addBlock}>
              항목 추가
            </button>
          </span>
          <span className="tool-item">
            <button className="btn btn-mint" onClick={(e) => openCreate(originOf(e.currentTarget))}>
              프로젝트 추가
            </button>
          </span>
          <span className="tool-item">
            <button className="btn btn-black" disabled={!lastReport || !lastPlanCount} onClick={loadLastWeek}>
              지난주 계획 불러오기
            </button>
            <HelpTip label="지난주 계획 불러오기 도움말" text={!lastReport || !lastPlanCount ? '지난주 보고가 없어서 불러올 수 없어요' : `지난주 차주 계획 ${lastPlanCount}줄을 금주 실적으로 가져와요`} />
          </span>
        </div>
      )}
      </div>

      <div className="page-body">
      <section className="sheet sheet-bare">
        {readOnly ? (
          <p className="notice">마감이 지난 주차라 읽기만 할 수 있어요</p>
        ) : (
          <>
            {editedAfterSubmit && <p className="notice notice-warn">제출한 뒤 내용을 고쳤어요. 다시 제출해야 취합에 들어가요</p>}
            {report?.status === 'submitted' && draft && (
              <div className="notice notice-warn row">
                <span>고친 내용을 아직 제출하지 않았어요. 다시 제출하기 전까지 다른 사람에게는 전에 제출한 내용이 보여요</span>
                <button className="btn btn-sub btn-sm" disabled={saving > 0} onClick={dropDraft}>
                  제출한 내용으로 되돌리기
                </button>
              </div>
            )}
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
            handleTabbable={false}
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

      </section>

      </div>
      {!readOnly && (
        <footer className="action-bar">
          <span className="meta">{saving > 0 ? '제출하는 중…' : dirty ? '저장하지 않은 내용이 있어요. 화면을 옮기면 사라져요' : draft ? `${timeText(draft.savedAt)}에 이 브라우저에 임시 저장했어요` : report ? `${timeText(report.updatedAt)}에 ${report.status === 'submitted' ? '제출' : '저장'}했어요` : '임시 저장은 이 브라우저에만 남아요. 다 쓰면 제출해 주세요'}</span>
          <div className="row">
            {(draft || report) && dirty && (
              <button className="btn btn-danger" disabled={saving > 0} onClick={revert}>
                되돌리기
              </button>
            )}
            <button className="btn btn-sub" onClick={(e) => setPreview(originOf(e.currentTarget))}>
              미리보기
            </button>
            <button
              className="btn btn-black"
              disabled={!orderIds.length}
              onClick={async () => {
                toast((await copyExcelCell(previewText(blocks, (id) => projectLabel(db, id)))) ? '엑셀 칸 형식으로 복사했어요' : '복사하지 못했어요', 'ok')
              }}
            >
              엑셀 형식으로 복사
            </button>
            <MorphButton
              className="btn btn-mint"
              label="임시 저장"
              doneLabel="저장함"
              action={saveTemp}
            />
            <MorphButton
              className="btn btn-main"
              label={report?.status === 'submitted' && !changed ? '제출함' : report?.submittedAt ? '다시 제출' : '제출'}
              doneLabel="제출함"
              disabled={report?.status === 'submitted' && !changed}
              finished={report?.status === 'submitted' && !changed}
              action={submit}
            />
          </div>
        </footer>
      )}

      {creating && (
        <ProjectDialog
          draft={newProjectDraft(db)}
          origin={creating.origin}
          onClose={() => setCreating(null)}
          onSave={async (d) => {
            const r = await saveProjectDraft(db, saveProject, d)
            if ('problem' in r) return r.problem
            const { key } = creating
            // 저장이 끝나면 그 프로젝트가 지금 줄에 골라진다
            if (key && blocks.some((b) => b.key === key)) edit(key, { projectId: r.id })
            else {
              const b = { ...emptyBlock(), projectId: r.id }
              setBlocks((l) => [...l, b])
              reveal(b.key, false)
              setDirty(true)
            }
            toast(`'${d.name.trim()}'을 추가하고 골랐어요`)
            setCreating(null)
            return null
          }}
        />
      )}

      {preview && (
        <Modal title="보고 미리보기" wide origin={preview || null} onClose={() => setPreview(false)}
          footer={
            <>
              <button
                className="btn btn-black"
                onClick={async () => toast((await copyExcelCell(previewText(blocks, (id) => projectLabel(db, id)))) ? '엑셀 칸 형식으로 복사했어요' : '복사하지 못했어요')}
              >
                엑셀 형식으로 복사
              </button>
              <button className="btn btn-sub" onClick={() => setPreview(false)}>
                닫기
              </button>
            </>
          }
        >
          <div className="preview">
            <div className="preview-order">
              <p className="col-label">과제 순서</p>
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
              <p className="col-label">주간보고 미리보기</p>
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
