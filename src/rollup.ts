// 취합 — 제출된 보고를 모으고 상위 보고용 텍스트를 만든다.
// 텍스트는 지금 엑셀 칸 형식을 따른다: [금주실적]·[차주계획]·[기타] 구획, '1. [발주처] 사업명', '   - 세부'. 기획서 6장.
import type { Db, GroupBy, ItemKind, Report, ReportItem, User } from './types'
import { itemsOf, membersOf, orgName, orgTree, projectLabel, projectOrder, userName } from './store'
import { weekLabel } from './week'
import { depthOf, excelLine } from './listText'

/** 바깥 항목 아래 매달린 항목 — depth 1 이 바로 아래 */
export type Child = ReportItem & { depth: number }

export interface Entry {
  item: ReportItem
  children: Child[]
  userId: string
}

export interface Collected {
  reports: Report[]
  members: User[]
  missing: User[]
  entries: Entry[]
}

export const KINDS: { kind: ItemKind; title: string; label: string }[] = [
  { kind: 'done', title: '[금주실적]', label: '금주 실적' },
  { kind: 'plan', title: '[차주계획]', label: '차주 계획' },
  { kind: 'etc', title: '[기타]', label: '기타' },
]

const I1 = '   '
const I2 = '      '

/** 바깥 항목 하나와 그 아래 모든 깊이의 항목 (순서대로) */
function descendants(items: ReportItem[], id: string): Child[] {
  const out: Child[] = []
  const walk = (pid: string) => {
    for (const c of items.filter((x) => x.parentItemId === pid)) {
      out.push({ ...c, depth: depthOf(c, items) })
      walk(c.id)
    }
  }
  walk(id)
  return out
}

function entriesOf(db: Db, r: Report): Entry[] {
  const items = itemsOf(db, r.id)
  return items.filter((i) => !i.parentItemId).map((it) => ({ item: it, children: descendants(items, it.id), userId: r.userId }))
}

export function collect(db: Db, orgId: string, weekId: string): Collected {
  const orgs = new Set(orgTree(db, orgId))
  const reports = db.reports.filter((r) => r.weekId === weekId && r.status === 'submitted' && orgs.has(r.orgId))
  const done = new Set(reports.map((r) => r.userId))
  // 그룹장이면서 작성자인 사람은 그 주 보고를 쓴 경우에만 분모·미제출에 든다
  const members = membersOf(db, orgId).filter((u) => !u.roles.includes('groupLead') || done.has(u.id))
  const missing = members.filter((u) => !done.has(u.id))
  return { reports, members, missing, entries: reports.flatMap((r) => entriesOf(db, r)) }
}

/** 원본이 취합 저장 뒤 바뀌었는지 */
export function changedSince(c: Collected, savedAt: string) {
  return c.reports.some((r) => r.updatedAt > savedAt)
}

function personLabel(db: Db, userId: string) {
  const u = db.users.find((x) => x.id === userId)
  return u ? `${u.name} ${u.position}` : '알 수 없는 사람'
}

/** 한 구획을 '1. 과제 / - 세부 / · 하위' 로 쓴다 */
function projectLines(db: Db, list: Entry[], order: Map<string, number>, tag: (e: Entry) => string) {
  const out: string[] = []
  const pids = [...new Set(list.map((e) => e.item.projectId))].sort((a, b) => (order.get(a) ?? 99) - (order.get(b) ?? 99))
  pids.forEach((pid, i) => {
    out.push(`${i + 1}. ${projectLabel(db, pid)}`)
    for (const e of list.filter((x) => x.item.projectId === pid)) {
      out.push(`${excelLine(0, !!e.item.plain, e.item.content)}${tag(e)}`)
      for (const ch of e.children) out.push(excelLine(ch.depth, false, ch.content))
    }
  })
  return out
}

/** 한 사람 보고 안의 과제 순서 — 작성 화면·미리보기에서 정한 묶음 순서(항목 순번)를 따른다 */
export function reportOrder(db: Db, report: Report) {
  const order = new Map<string, number>()
  for (const it of itemsOf(db, report.id)) if (!order.has(it.projectId)) order.set(it.projectId, order.size)
  return order
}

/** 앞에 둔 순서를 먼저, 나머지는 목록 순서로 */
export function mergedOrder(db: Db, first: string[] = []) {
  const base = projectOrder(db)
  const order = new Map<string, number>()
  first.forEach((id, i) => order.set(id, i))
  for (const [id, i] of base) if (!order.has(id)) order.set(id, first.length + i)
  return order
}

/** 한 사람의 한 주 보고를 엑셀 칸에 쓰던 모양 그대로 — 병행 기간에 엑셀에 붙여 넣을 수 있게 */
export function reportText(db: Db, report: Report) {
  const order = reportOrder(db, report)
  const entries = entriesOf(db, report)
  const lines: string[] = []
  for (const k of KINDS) {
    const list = entries.filter((e) => e.item.kind === k.kind)
    if (k.kind === 'etc' && !list.length) continue
    if (lines.length) lines.push('')
    lines.push(k.title)
    lines.push(...(list.length ? projectLines(db, list, order, () => '') : [`${I1}- 없음`]))
  }
  return lines.join('\n')
}

interface Opts {
  orgId: string
  weekId: string
  author: User
  groupBy: GroupBy
  showNames: boolean
  excludedItemIds: Set<string>
  /** 미리보기에서 정한 과제 순서 */
  projectOrder?: string[]
}

export function buildText(db: Db, c: Collected, o: Opts) {
  const order = mergedOrder(db, o.projectOrder)
  const memberOrder = new Map(c.members.map((u, i) => [u.id, i]))
  const keep = c.entries.filter((e) => !o.excludedItemIds.has(e.item.id))
  const missing = c.missing.map((u) => u.name).join(', ')

  const lines: string[] = []
  lines.push(`[${orgName(db, o.orgId)} 주간업무보고] ${weekLabel(o.weekId)}`)
  lines.push(
    `작성: ${orgName(db, o.orgId)} ${o.author.name} ${o.author.position} / 제출 ${c.reports.length}/${c.members.length}명` + (missing ? ` (미제출: ${missing})` : ''),
  )

  for (const k of KINDS) {
    const list = keep.filter((e) => e.item.kind === k.kind)
    lines.push('', k.title)
    if (!list.length) {
      lines.push(`${I1}- 없음`)
      continue
    }
    if (o.groupBy === 'project') {
      // 기타는 누가 쓴 내용인지 늘 붙인다
      lines.push(...projectLines(db, list, order, (e) => (o.showNames || k.kind === 'etc' ? ` (${userName(db, e.userId)})` : '')))
    } else {
      const people = [...new Set(list.map((e) => e.userId))].sort((a, b) => (memberOrder.get(a) ?? 99) - (memberOrder.get(b) ?? 99))
      people.forEach((uid, i) => {
        lines.push(`${i + 1}. ${personLabel(db, uid)}`)
        const mine = list.filter((e) => e.userId === uid)
        // 사람별로 묶을 땐 그 사람이 보고에서 정한 과제 순서를 따른다
        const r = c.reports.find((x) => x.userId === uid)
        const own = r ? reportOrder(db, r) : order
        const pids = [...new Set(mine.map((e) => e.item.projectId))].sort((a, b) => (own.get(a) ?? 99) - (own.get(b) ?? 99))
        for (const pid of pids) {
          lines.push(`${I1}- ${projectLabel(db, pid)}`)
          for (const e of mine.filter((x) => x.item.projectId === pid)) {
            // 사람별은 과제가 한 단계 더 들어가므로 항목도 한 단계씩 안쪽으로
            lines.push(e.item.plain ? `${I2}${e.item.content}` : `${I2}· ${e.item.content}`)
            for (const ch of e.children) lines.push(`${'   '.repeat(ch.depth + 2)}· ${ch.content}`)
          }
        }
      })
    }
  }
  return lines.join('\n')
}

/** 엑셀 한 칸에 그대로 들어가게 복사 — 칸을 고르고 붙여도 줄이 여러 칸으로 갈라지지 않도록
 *  같은 칸 줄바꿈(<br mso-data-placement:same-cell>)을 쓴 HTML 한 칸과, 칸 안 편집용 일반 글자를 함께 넣는다 */
export async function copyExcelCell(text: string) {
  const esc = (l: string) => l.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/^ +/, (m) => '&nbsp;'.repeat(m.length))
  const html =
    '<table><tr><td style="white-space:normal;vertical-align:top">' +
    text.split('\n').map(esc).join('<br style="mso-data-placement:same-cell">') +
    '</td></tr></table>'
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) })])
    return true
  } catch {
    return copyText(text)
  }
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  }
}
