// 테마(라이트·다크) — 고른 값은 브라우저에 기억하고 처음엔 라이트. 바꿀 때만 잠깐 전환 클래스를 달아 색이 부드럽게 넘어가게 한다.
export type Theme = 'light' | 'dark'

const KEY = 'welog-theme'
const ANIM_MS = 450

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

/** 첫 화면을 그리기 전에 부른다(index.html 에서도 같은 일을 먼저 해 깜빡임이 없다) */
export function initTheme() {
  let saved: string | null = null
  try {
    saved = localStorage.getItem(KEY)
  } catch {
    /* 저장소를 못 쓰면 라이트 */
  }
  document.documentElement.dataset.theme = saved === 'dark' ? 'dark' : 'light'
}

let timer = 0
export function applyTheme(next: Theme) {
  const root = document.documentElement
  // 움직임 줄이기 설정이면 색 전환 클래스를 붙이지 않아 색이 흐르지 않고 바로 바뀐다
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!still) root.classList.add('theme-anim')
  // 움직임 줄이기면 각 요소가 자기 전환으로 색을 천천히 바꾸지 못하게 이번 한 번은 전환을 끈다
  else root.classList.add('theme-still')
  root.dataset.theme = next
  try {
    localStorage.setItem(KEY, next)
  } catch {
    /* 저장하지 못해도 이번 화면에서는 바뀐다 */
  }
  if (still) {
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('theme-still')))
    return
  }
  window.clearTimeout(timer)
  timer = window.setTimeout(() => root.classList.remove('theme-anim'), ANIM_MS)
}
