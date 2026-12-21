// 앱 기본 글꼴 고르기 (디자인시스템에서 의견 받기용) — 고른 값은 브라우저에 남겨 다시 들어와도 그대로 쓴다
export type FontChoice = 'dream' | 'pretendard'

const KEY = 'welog-font'

export const FONT_LABEL: Record<FontChoice, string> = { dream: '에스코어 드림', pretendard: '프리텐다드' }

export function currentFont(): FontChoice {
  return localStorage.getItem(KEY) === 'pretendard' ? 'pretendard' : 'dream'
}

export function applyFont(f: FontChoice) {
  document.documentElement.dataset.font = f
  localStorage.setItem(KEY, f)
}
