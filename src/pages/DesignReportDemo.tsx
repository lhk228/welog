// 디자인시스템 > 보고 조회 — 실제 보고 조회 화면(왼쪽)과 새 디자인시스템으로 그린 같은 내용(오른쪽)을 나란히 본다.
// 보기용이라 데이터는 고정 견본이고, 접고 펴는 것만 실제로 움직인다.
import { useState, type ReactNode } from 'react'
import { Collapse, Fold } from '../components'
import { ChevronRight, Copy } from '../ui/Icons'
import { Segmented } from '../ui/Segmented'

type Task = { title: string; done: string[]; plan: string[] }
type Person = { name: string; team: string; tasks: Task[]; etc?: string[] }
type Week = { nth: string; range: string; total: number; missing: string[]; people: Person[] }

export const WEEKS: Week[] = [
  {
    nth: '5주차',
    range: '12/28~1/3',
    total: 4,
    missing: ['최영호', '김지우', '한유진'],
    people: [
      {
        name: '이서준',
        team: '서비스개발팀',
        tasks: [{ title: '[한빛물류공사] 스마트물류 관제 플랫폼 구축', done: ['중간 점검 지적 사항 반영', '처리 지연 원인 분석'], plan: [] }],
        etc: ['휴가 1일'],
      },
    ],
  },
  { nth: '4주차', range: '12/21~12/27', total: 4, missing: ['최영호', '김지우', '이서준', '한유진'], people: [] },
  {
    nth: '3주차',
    range: '12/14~12/20',
    total: 4,
    missing: [],
    people: [
      {
        name: '최영호',
        team: '서비스개발팀',
        tasks: [
          { title: '[한빛물류공사] 스마트물류 관제 플랫폼 구축', done: ['중간 점검 일정 조율'], plan: ['중간 점검 참석'] },
          { title: '[누리시민센터] 민원 상담 챗봇 고도화', done: ['개발 일정 확정'], plan: ['품질 평가 결과 검토'] },
        ],
        etc: ['요구사항 감리 예정(12/15~12/17)'],
      },
    ],
  },
]

const submitted = (w: Week) => w.total - w.missing.length

function Bullets({ items, className }: { items: string[]; className: string }) {
  return (
    <ul className={className}>
      {items.map((t) => (
        <li key={t}>{t}</li>
      ))}
    </ul>
  )
}

/** 지금 쓰는 화면 — 실제 조회 화면과 같은 클래스·같은 구조(주 띠, 사람 줄, 과제 줄, 기타 상자) */
function Current() {
  return (
    <div className="timeline">
      {WEEKS.map((w) => (
        <article key={w.nth} className="tl-item">
          <h2 className="tl-week">
            <span className="tl-toggle">
              <span className="caret open">
                <ChevronRight />
              </span>
              <span>{w.nth}</span>
              <span className="tl-range">{w.range}</span>
            </span>
            <span className="meta">
              제출 {submitted(w)}/{w.total}명
            </span>
          </h2>
          {w.missing.length > 0 && (
            <p className="missing">
              <span className="chip chip-bad">미제출</span>
              <span>{w.missing.join(', ')}</span>
            </p>
          )}
          {w.people.length === 0 && <p className="faint">아직 제출된 보고가 없어요</p>}
          {w.people.map((p) => (
            <Fold
              key={p.name}
              defaultOpen
              head={
                <span className="fold-title">
                  <span className="fold-text">
                    {p.name} <span className="faint">{p.team}</span> <span className="fold-sub">프로젝트 {p.tasks.length}개</span>
                  </span>
                  {p.etc && <span className="chip chip-note">기타</span>}
                </span>
              }
              aside={
                <button className="btn btn-sub btn-icon" aria-label={`${p.name} 보고 복사`}>
                  <Copy />
                </button>
              }
            >
              <div className="report-body">
                {p.tasks.map((t) => (
                  <div key={t.title} className="proj-group">
                    <p className="proj-name">{t.title}</p>
                    <div className="two-col">
                      <div>
                        <p className="col-label col-done">금주 실적</p>
                        <Bullets className="lines" items={t.done} />
                      </div>
                      <div>
                        <p className="col-label col-plan">차주 계획</p>
                        {t.plan.length ? <Bullets className="lines" items={t.plan} /> : <p className="faint">없음</p>}
                      </div>
                    </div>
                    {p.etc && t === p.tasks[p.tasks.length - 1] && (
                      <div className="note-line">
                        <span className="note-tag">기타</span>
                        <Bullets className="lines" items={p.etc} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </Fold>
          ))}
        </article>
      ))}
    </div>
  )
}

function Toggle({ open, onToggle, className, children }: { open: boolean; onToggle: () => void; className: string; children: ReactNode }) {
  return (
    <button type="button" className={className} aria-expanded={open} onClick={onToggle}>
      <span className={`caret${open ? ' open' : ''}`}>
        <ChevronRight />
      </span>
      {children}
    </button>
  )
}

function PersonBlock({ p }: { p: Person }) {
  const [open, setOpen] = useState(true)
  return (
    <div className="rp-person">
      <div className="rp-person-head">
        <Toggle open={open} onToggle={() => setOpen((o) => !o)} className="rp-person-toggle">
          <span className="rp-name">{p.name}</span>
          <span className="rp-sub">
            {p.team} · 프로젝트 {p.tasks.length}개
          </span>
        </Toggle>
        <button className="btn btn-sub btn-icon" aria-label={`${p.name} 보고 복사`}>
          <Copy />
        </button>
      </div>
      <Collapse open={open}>
        <div className="rp-body">
          {p.tasks.map((t) => (
            <div key={t.title}>
              <p className="rp-task-title">{t.title}</p>
              <div className="rp-cols">
                <div>
                  <p className="rp-label">금주 실적</p>
                  <Bullets className="rp-list" items={t.done} />
                </div>
                <div>
                  <p className="rp-label">차주 계획</p>
                  {t.plan.length ? <Bullets className="rp-list" items={t.plan} /> : <p className="rp-none">없음</p>}
                </div>
              </div>
            </div>
          ))}
          {p.etc && (
            <div className="rp-etc">
              <span className="rp-label">기타</span>
              <Bullets className="rp-list" items={p.etc} />
            </div>
          )}
        </div>
      </Collapse>
    </div>
  )
}

export function WeekBlock({ w }: { w: Week }) {
  const [open, setOpen] = useState(true)
  return (
    <section className="rp-week">
      <Toggle open={open} onToggle={() => setOpen((o) => !o)} className="rp-week-head">
        <span className="rp-week-name">{w.nth}</span>
        <span className="rp-range">{w.range}</span>
        <span className="rp-count">
          제출 <b>{submitted(w)}/{w.total}명</b>
        </span>
      </Toggle>
      <Collapse open={open}>
        {w.missing.length > 0 && (
          <p className="rp-missing">
            <b>미제출</b>
            {w.missing.join(', ')}
          </p>
        )}
        {w.people.length === 0 ? <p className="rp-empty">아직 제출된 보고가 없어요</p> : <div className="rp-people">{w.people.map((p) => <PersonBlock key={p.name} p={p} />)}</div>}
      </Collapse>
    </section>
  )
}

const MODES = [
  { value: 'all', label: '세 칸 비교' },
  { value: 'pair', label: '심플안·길잡이안' },
] as const

export default function DesignReportDemo() {
  const [mode, setMode] = useState<(typeof MODES)[number]['value']>('all')
  const plans = (
    <>
      <div className="cmp-col">
        <p className="cmp-title">심플안 (굵기·크기로만 구분)</p>
        <section className="sheet">
          <div className="rp">
            {WEEKS.map((w) => (
              <WeekBlock key={w.nth} w={w} />
            ))}
          </div>
        </section>
      </div>
      <div className="cmp-col">
        <p className="cmp-title">민트 길잡이안 (심플안 + 민트 길잡이 표시)</p>
        <section className="sheet">
          <div className="rp rg">
            {WEEKS.map((w) => (
              <WeekBlock key={w.nth} w={w} />
            ))}
          </div>
        </section>
      </div>
    </>
  )
  return (
    <div className="ds-stack">
      <p className="hint">보고 조회에 민트 길잡이안 적용(2026-12-30) — 아래 시안은 비교용으로 그대로 둡니다</p>
      <Segmented size="sm" aria-label="보기 방식" value={mode} options={MODES} onChange={setMode} />
      <div className={`cmp${mode === 'all' ? ' three' : ''}`}>
        {mode === 'all' && (
          <div className="cmp-col">
            <p className="cmp-title">원래 화면</p>
            <section className="sheet">
              <Current />
            </section>
          </div>
        )}
        {plans}
      </div>
    </div>
  )
}
