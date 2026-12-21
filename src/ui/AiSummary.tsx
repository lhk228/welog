// AI 요약 시연 — 실제 AI 는 붙이지 않는다. 누르면 잠깐 만드는 중 표시 뒤, 취합 대상(과제·주차)으로 채운 가상 요약을 보여 준다.
import { useEffect, useRef, useState } from 'react'
import type { Db } from '../types'
import { orgName, projectOf } from '../store'
import { copyText, type Collected } from '../rollup'
import { useToast } from '../toast'
import { weekLabel } from '../week'

/** 받침에 맞춰 을/를 */
function eul(word: string) {
  const c = word.trim().charCodeAt(word.trim().length - 1)
  if (c < 0xac00 || c > 0xd7a3) return `${word}을`
  return (c - 0xac00) % 28 ? `${word}을` : `${word}를`
}

/** 미리 써 둔 문장 틀에 과제 이름·건수·첫 업무를 끼워 넣는다 */
export function demoSummary(db: Db, c: Collected, o: { orgId: string; weekId: string; excluded: Set<string>; order: Map<string, number> }) {
  const keep = c.entries.filter((e) => !o.excluded.has(e.item.id))
  const pids = [...new Set(keep.map((e) => e.item.projectId))].sort((a, b) => (o.order.get(a) ?? 99) - (o.order.get(b) ?? 99))
  const name = (id: string) => {
    const p = projectOf(db, id)
    return p?.shortName || p?.name || '과제'
  }
  const lines: string[] = []
  lines.push(`[${orgName(db, o.orgId)} ${weekLabel(o.weekId, false)} 요약]`)
  lines.push(`· 이번 주 ${pids.filter((id) => !projectOf(db, id)?.isCommon).length}개 과제를 진행했고, ${c.members.length}명 중 ${c.reports.length}명이 보고를 냈습니다.`)
  for (const id of pids) {
    const done = keep.filter((e) => e.item.projectId === id && e.item.kind === 'done')
    const plan = keep.filter((e) => e.item.projectId === id && e.item.kind === 'plan')
    if (!done.length && !plan.length) continue
    const head = done[0]?.item.content
    const more = done.length > 1 ? ` 외 ${done.length - 1}건` : ''
    const next = plan[0] ? ` 다음 주에는 ${eul(plan[0].item.content + (plan.length > 1 ? ' 등' : ''))} 이어 갑니다.` : ''
    lines.push(head ? `· ${name(id)}: ${eul(head + more)} 진행했습니다.${next}` : `· ${name(id)}:${next}`)
  }
  const risks = keep.filter((e) => e.item.kind === 'etc')
  if (risks.length) {
    lines.push(`· 살펴볼 점 ${risks.length}건 — ${risks.slice(0, 2).map((e) => `${e.item.content}(${name(e.item.projectId)})`).join(', ')}${risks.length > 2 ? ' 등' : ''}.`)
  }
  if (c.missing.length) lines.push(`· 미제출 ${c.missing.length}명은 마감 전 제출을 요청할 예정입니다.`)
  return lines.join('\n')
}

export function AiSummary({ text }: { text: string }) {
  const toast = useToast()
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  const timer = useRef<number | null>(null)
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), [])

  const run = () => {
    setState('busy')
    timer.current = window.setTimeout(() => setState('done'), 1600)
  }

  return (
    <div className="ai-box">
      <div className="pick-head">
        <p className="pick-title">
          AI 요약
        </p>
        <button className="btn btn-sub btn-sm" disabled={state === 'busy'} onClick={run}>
          {state === 'done' ? '다시 요약' : 'AI 요약'}
        </button>
      </div>
      {state === 'idle' && <p className="hint">위 보고용 텍스트를 상위 보고용 몇 줄로 줄여요</p>}
      {state === 'busy' && (
        // 뼈대 로딩 — 요약이 들어갈 자리에 줄 모양을 먼저 깔고 빛이 지나간다
        <div className="skeleton" role="status" aria-label="요약을 만드는 중이에요">
          {[92, 100, 84, 96, 58].map((w, i) => (
            <span key={i} className="sk-line" style={{ width: `${w}%`, animationDelay: `${i * 60}ms` }} />
          ))}
        </div>
      )}
      {state === 'done' && (
        <div className="ai-result">
          <pre className="out ai-text">{text}</pre>
          <div className="row end">
            <button className="btn btn-sub2 btn-sm" onClick={async () => toast((await copyText(text)) ? '요약을 복사했어요' : '복사하지 못했어요')}>
              요약 복사
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
