// 서버 호출 공통부 — 공개본은 서버가 없어서, 모든 요청을 브라우저 안 가짜 서버(mockServer.ts)가 받는다.
// 화면과 api/welog.ts 는 사내 버전과 같고, 이 파일과 mockServer.ts 만 다르다.
import { handle } from './mockServer'

const TOKEN_KEY = 'welog-poc-token'

export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(message: string, status: number, code: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

export function errorText(e: unknown) {
  return e instanceof ApiError ? e.message : '문제가 생겼어요. 잠시 뒤 다시 시도해 주세요'
}

// 이 브라우저에 로그인 상태를 남긴다 — 예전 공개본처럼 새로고침해도 이어진다
let token: string | null = null
try {
  token = localStorage.getItem(TOKEN_KEY)
} catch {
  token = null
}

export const currentToken = () => token

export function setToken(next: string | null) {
  token = next
  try {
    if (next) localStorage.setItem(TOKEN_KEY, next)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* 저장소를 못 쓰면 이 탭에서만 유지 */
  }
}

let unauthorized: (() => void) | null = null

/** 지금 쓰는 토큰이 만료됐을 때 불린다 */
export function onUnauthorized(fn: (() => void) | null) {
  unauthorized = fn
}

interface Options {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  /** 파일(Blob)은 CSV 그대로, 나머지는 JSON 으로 보낸다 */
  body?: unknown
  /** 아직 로그인을 마치지 않은 토큰으로 부를 때만 넘긴다 */
  token?: string | null
}

export async function request<T>(path: string, { method = 'GET', body, token: given }: Options = {}): Promise<T> {
  const auth = given === undefined ? token : given
  const csv = body instanceof Blob ? await body.text() : undefined
  const res = await handle(method, path, auth, csv ?? body)
  if (res.ok) return res.data as T
  if (res.status === 401 && auth && auth === token) unauthorized?.()
  throw new ApiError(res.message, res.status, res.code)
}
