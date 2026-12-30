// 임시 저장 — 이 브라우저에만 남긴다. 서버의 보고는 제출할 때만 바뀌어, 고치는 동안에도 다른 사람은 전에 제출한 내용을 본다.
export interface DraftBlock {
  projectId: string
  done: string
  plan: string
  etc: string
}

export interface Draft {
  blocks: DraftBlock[]
  savedAt: string
}

// 같은 브라우저를 여럿이 써도 섞이지 않게 사람·주차마다 따로 둔다
const keyOf = (userId: string, weekId: string) => `welog-draft:${userId}:${weekId}`

export function loadDraft(userId: string, weekId: string): Draft | null {
  try {
    const d = JSON.parse(localStorage.getItem(keyOf(userId, weekId)) ?? 'null') as Draft | null
    return d && Array.isArray(d.blocks) && d.blocks.length ? d : null
  } catch {
    return null
  }
}

/** 브라우저 저장소가 꽉 찼거나 막혀 있으면 null */
export function saveDraft(userId: string, weekId: string, blocks: DraftBlock[]): Draft | null {
  const draft: Draft = { blocks: blocks.map(({ projectId, done, plan, etc }) => ({ projectId, done, plan, etc })), savedAt: new Date().toISOString() }
  try {
    localStorage.setItem(keyOf(userId, weekId), JSON.stringify(draft))
    return draft
  } catch {
    return null
  }
}

export function clearDraft(userId: string, weekId: string) {
  localStorage.removeItem(keyOf(userId, weekId))
}
