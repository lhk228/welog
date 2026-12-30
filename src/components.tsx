import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Db, Report, ReportItem } from './types'
import { itemsOf } from './store'
import { reportOrder } from './rollup'
import { ProjectName } from './ui/ProjectName'
import { ChevronRight } from './ui/Icons'
import type { LoadState } from './useLoad'

/** 높이가 부드럽게 열리고 닫히는 접기 */
export function Collapse({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <div className={`collapse${open ? ' open' : ''}`}>
      <div className="collapse-inner">{children}</div>
    </div>
  )
}

/** 모두 펼치기·모두 접기 신호 — v 가 바뀔 때마다 아래 접기들이 open 값으로 맞춘다 */
export const FoldAll = createContext<{ open: boolean; v: number }>({ open: true, v: 0 })

/** 접기 상태 — 처음 값에서 시작하고, 모두 펼치기·접기 신호가 오면 따른다 */
export function useFoldState(defaultOpen: boolean) {
  const all = useContext(FoldAll)
  const [open, setOpen] = useState(defaultOpen)
  useEffect(() => {
    if (all.v) setOpen(all.open)
  }, [all])
  return [open, setOpen] as const
}

export function Fold({ head, children, defaultOpen = false, aside, className = '', flipKey }: { head: ReactNode; children: ReactNode; defaultOpen?: boolean; aside?: ReactNode; className?: string; flipKey?: string }) {
  const [open, setOpen] = useFoldState(defaultOpen)
  return (
    <div className={`fold${aside ? ' has-aside' : ''}${className ? ` ${className}` : ''}`} data-k={flipKey}>
      {/* 머리 오른쪽 단추(복사 등)는 접기 단추 밖에 둔다 — 단추 안에 단추를 넣지 않게 */}
      {aside && <div className="fold-aside">{aside}</div>}
      <button className="fold-head" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className={`caret${open ? ' open' : ''}`}>
          <ChevronRight />
        </span>
        {head}
      </button>
      <Collapse open={open}>{children}</Collapse>
    </div>
  )
}

export function Empty({ title, desc, action }: { title: string; desc?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <p className="empty-title">{title}</p>
      {desc && <p className="empty-desc">{desc}</p>}
      {action}
    </div>
  )
}

/** 서버에서 받는 동안과 받지 못했을 때 자리를 채운다 */
export function LoadNotice({ state, onRetry }: { state: LoadState; onRetry: () => void }) {
  if (state.status === 'error')
    return (
      <Empty
        title="불러오지 못했어요"
        desc={state.message}
        action={
          <button className="btn btn-sub" onClick={onRetry}>
            다시 시도
          </button>
        }
      />
    )
  return (
    <div role="status">
      <Empty title="불러오는 중이에요" />
    </div>
  )
}

/** 키워드 검색 — 띄어 쓴 낱말을 각각 키워드로 본다 */
export function keywords(q: string) {
  return q.toLowerCase().split(/\s+/).filter(Boolean)
}

/** 키워드 하나라도 들어 있으면 (줄 강조용) */
export function matches(text: string, q: string) {
  const ks = keywords(q)
  return !ks.length || ks.some((k) => text.toLowerCase().includes(k))
}

/** 키워드가 모두 들어 있으면 (보고 거르기용) */
export function matchesAll(text: string, q: string) {
  const t = text.toLowerCase()
  return keywords(q).every((k) => t.includes(k))
}

/** 키워드가 들어간 글자만 테마색으로 칠한다 */
export function Marked({ text, q }: { text: string; q: string }) {
  const ks = keywords(q)
  if (!ks.length) return <>{text}</>
  const re = new RegExp(`(${ks.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi')
  return (
    <>
      {text.split(re).map((part, i) =>
        i % 2 ? (
          <mark key={i} className="kw">
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  )
}

function Lines({ items, all, q }: { items: ReportItem[]; all: ReportItem[]; q: string }) {
  return (
    <ul className="lines">
      {items.map((it) => {
        const kids = all.filter((c) => c.parentItemId === it.id)
        return (
          <li key={it.id} className={`${it.plain ? 'plain' : ''}${q && matches(it.content, q) ? ' hit' : ''}`}>
            <Marked text={it.content} q={q} />
            {kids.length > 0 && <Lines items={kids} all={all} q={q} />}
          </li>
        )
      })}
    </ul>
  )
}

/** 한 보고에서 한 프로젝트·한 갈래(실적·계획·기타)의 줄 — 표 칸에 쓴다 */
export function KindLines({ db, report, pid, kind, q = '' }: { db: Db; report: Report; pid: string; kind: 'done' | 'plan' | 'etc'; q?: string }) {
  const all = itemsOf(db, report.id)
  const top = all.filter((i) => i.projectId === pid && i.kind === kind && !i.parentItemId)
  return top.length ? <Lines items={top} all={all} q={q} /> : <span className="faint">-</span>
}

/** 한 사람의 한 주 보고 — 프로젝트마다 실적·계획 */
export function ReportBody({ db, report, onlyProjects, q = '' }: { db: Db; report: Report; onlyProjects?: string[]; q?: string }) {
  const all = itemsOf(db, report.id)
  const order = reportOrder(db, report)
  const pids = [...new Set(all.map((i) => i.projectId))].filter((p) => !onlyProjects?.length || onlyProjects.includes(p)).sort((a, b) => (order.get(a) ?? 99) - (order.get(b) ?? 99))
  return (
    <div className="report-body">
      {pids.map((pid) => {
        const top = (kind: 'done' | 'plan' | 'etc') => all.filter((i) => i.projectId === pid && i.kind === kind && !i.parentItemId)
        return (
          <div key={pid} className="proj-group">
            {onlyProjects?.length !== 1 && (
              <p className="proj-name">
                <ProjectName id={pid} />
              </p>
            )}
            <div className="two-col">
              <div>
                <p className="col-label col-done">금주 실적</p>
                {top('done').length ? <Lines items={top('done')} all={all} q={q} /> : <p className="faint">없음</p>}
              </div>
              <div>
                <p className="col-label col-plan">차주 계획</p>
                {top('plan').length ? <Lines items={top('plan')} all={all} q={q} /> : <p className="faint">없음</p>}
              </div>
            </div>
            {top('etc').length > 0 && (
              <div className="note-line">
                <span className="note-tag">기타</span>
                <Lines items={top('etc')} all={all} q={q} />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
