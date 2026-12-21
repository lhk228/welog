// 해시 주소 라우팅 — #/browse?mode=person&user=u_kim. 필터를 주소에 남겨 새로고침·공유해도 유지한다.
// 주소 변화는 한 곳에서 듣고, 메뉴(경로)가 바뀌기 직전에 화면 전환용 신호를 보낸다.
import { useCallback, useSyncExternalStore } from 'react'

function read() {
  const raw = location.hash.replace(/^#/, '') || '/write'
  const [path, qs = ''] = raw.split('?')
  return { raw, path, params: new URLSearchParams(qs) }
}

let current = read()
const subs = new Set<() => void>()
let beforePathChange: (() => void) | null = null

/** 메뉴가 바뀌기 직전(새 화면을 그리기 전)에 불린다 — 지금 화면을 떠 두는 데 쓴다 */
export function onBeforePathChange(fn: (() => void) | null) {
  beforePathChange = fn
}

window.addEventListener('hashchange', () => {
  const next = read()
  if (next.raw === current.raw) return
  if (next.path !== current.path) beforePathChange?.()
  current = next
  subs.forEach((f) => f())
})

const subscribe = (f: () => void) => {
  subs.add(f)
  return () => subs.delete(f)
}

export function useRoute() {
  const route = useSyncExternalStore(subscribe, () => current)

  const go = useCallback((path: string, params?: Record<string, string | undefined>) => {
    const p = new URLSearchParams()
    for (const [k, v] of Object.entries(params ?? {})) if (v) p.set(k, v)
    const qs = p.toString()
    location.hash = qs ? `${path}?${qs}` : path
  }, [])

  /** 지금 화면의 필터 일부만 바꾼다 */
  const setParams = useCallback(
    (patch: Record<string, string | undefined>) => {
      const next: Record<string, string | undefined> = Object.fromEntries(current.params.entries())
      go(current.path, { ...next, ...patch })
    },
    [go],
  )

  return { path: route.path, params: route.params, go, setParams }
}
