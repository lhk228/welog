// 화면이 열리거나 조건(key)이 바뀔 때 서버에서 불러온다. 한 번 불러온 key 는 화면을 그대로 두고 뒤에서 새로 고친다.
import { useEffect, useRef, useState } from 'react'
import { errorText } from './api/client'

export type LoadState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready' }

interface Options {
  /** 이미 불러온 key 는 다시 부르지 않는다 — 입력 중인 자료를 덮어쓰지 않게 */
  once?: boolean
}

export function useLoad(key: string, load: () => Promise<unknown>, { once = false }: Options = {}) {
  const [done, setDone] = useState<ReadonlySet<string>>(new Set())
  const [error, setError] = useState<{ key: string; message: string } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const latest = useRef({ load, done })
  useEffect(() => {
    latest.current = { load, done }
  })

  useEffect(() => {
    if (once && latest.current.done.has(key)) return
    let live = true
    latest.current.load().then(
      () => live && (setError(null), setDone((s) => new Set(s).add(key))),
      (e: unknown) => live && setError({ key, message: errorText(e) }),
    )
    return () => {
      live = false
    }
  }, [key, once, attempt])

  const state: LoadState = error?.key === key ? { status: 'error', message: error.message } : done.has(key) ? { status: 'ready' } : { status: 'loading' }
  const retry = () => {
    setError(null)
    setAttempt((n) => n + 1)
  }
  /** 화면을 옮기기 전에 미리 불러 둔 key 를 알린다 */
  const markReady = (k: string) => setDone((s) => new Set(s).add(k))
  return { state, retry, markReady }
}
