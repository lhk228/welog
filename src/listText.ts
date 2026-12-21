// 작성 칸의 목록 문법과 저장 형식 사이를 오간다.
// 편집 중 글: 목록 항목은 '- 내용', 한 단계 안쪽은 앞에 띄어쓰기 두 칸씩('  - 내용'), 목록이 아닌 줄은 그냥 '내용'.
// 저장: 줄마다 보고 항목 하나. 안쪽 항목은 parentItemId 로 바깥 항목에 매달고, 목록이 아닌 줄은 plain 을 켠다.
// 옛 글(plain 칸이 없는 항목)은 목록 항목으로 읽는다 — 예전 화면이 '- '를 붙여 내보내던 것과 같은 모양.
import type { ItemKind, ReportItem } from './types'

export const MAX_LEVEL = 2

/** level: -1 은 목록이 아닌 줄, 0 부터 목록 깊이 */
export interface Line {
  level: number
  text: string
}

export function parseText(text: string): Line[] {
  if (!text) return [{ level: -1, text: '' }]
  return text.split('\n').map((raw) => {
    const m = raw.match(/^(\s*)[-·•▪]\s(.*)$/)
    if (m) return { level: Math.min(MAX_LEVEL, Math.floor(m[1].length / 2)), text: m[2] }
    // 예전 작성 칸 문법 — 줄 앞 띄어쓰기는 한 단계 안쪽 항목
    if (/^\s+\S/.test(raw)) return { level: 1, text: raw.trim() }
    return { level: -1, text: raw }
  })
}

export function serialize(lines: Line[]) {
  return lines.map((l) => (l.level < 0 ? l.text : `${'  '.repeat(l.level)}- ${l.text}`)).join('\n')
}

/** 항목 깊이 — 부모를 따라 올라간 횟수 */
export function depthOf(item: ReportItem, all: ReportItem[]) {
  let d = 0
  let p = item.parentItemId
  while (p && d < 5) {
    d++
    p = all.find((x) => x.id === p)?.parentItemId ?? null
  }
  return d
}

/** 저장된 항목 → 편집 중 글 */
export function itemsToText(all: ReportItem[], projectId: string, kind: ItemKind) {
  const lines = all
    .filter((i) => i.projectId === projectId && i.kind === kind)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((i) => ({ level: i.plain ? -1 : depthOf(i, all), text: i.content }))
  return serialize(lines)
}

/** 편집 중 글 → 저장할 항목 (빈 줄은 버린다) */
export function textToItems(text: string, make: (content: string, parentItemId: string | null, plain: boolean) => ReportItem) {
  const out: ReportItem[] = []
  const stack: string[] = [] // stack[level] = 그 깊이의 마지막 항목 id
  for (const l of parseText(text)) {
    const content = l.text.trim()
    if (!content) continue
    if (l.level < 0) {
      const it = make(content, null, true)
      out.push(it)
      stack.length = 0
      continue
    }
    // 바로 위 깊이 항목이 없으면 가능한 깊이까지 끌어올린다
    const level = Math.min(l.level, stack.length)
    const it = make(content, level > 0 ? stack[level - 1] : null, false)
    out.push(it)
    stack.length = level
    stack[level] = it.id
  }
  return out
}

/** 엑셀 칸에서 깨지지 않는 글자 들여쓰기 — 과제 아래 첫 단계 '   - ', 그 안쪽 '      · ', 그다음 '         · ' */
export function excelLine(depth: number, plain: boolean, content: string) {
  if (plain) return `   ${content}`
  return depth === 0 ? `   - ${content}` : `${'   '.repeat(depth + 1)}· ${content}`
}
