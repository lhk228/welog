import { useCallback, useEffect, useRef, useState } from 'react'
import { canRollup, isAdmin, orgName, roleLabel, teamOf, useStore } from './store'
import { onBeforePathChange, useRoute } from './route'
import { useToast } from './toast'
import { Select } from './ui/Select'
import LoginPage from './pages/LoginPage'
import WritePage from './pages/WritePage'
import BrowsePage from './pages/BrowsePage'
import RollupPage from './pages/RollupPage'
import ProjectsPage from './pages/ProjectsPage'
import DesignPage from './pages/DesignPage'

const NAV = [
  { path: '/write', label: '보고 작성', need: 'writer' },
  { path: '/browse', label: '보고 조회', need: null },
  { path: '/rollup', label: '보고 취합', need: 'lead' },
  { path: '/projects', label: '프로젝트 목록', need: null },
  { path: '/design', label: '디자인시스템', need: 'admin' },
] as const

const LOGIN_KEY = 'welog-poc-login'
const DISSOLVE_MS = 380

export default function App() {
  const { db, me, setMe, reset } = useStore()
  const { path, go } = useRoute()
  const toast = useToast()
  const [loggedIn, setLoggedIn] = useState(() => localStorage.getItem(LOGIN_KEY) === '1')
  const stage = useRef<HTMLDivElement>(null)
  const ghost = useRef<HTMLDivElement>(null)

  // 블러 디졸브 — 바뀌기 직전 화면을 떠서 위에 겹쳐 두고, 흐려지며 사라지는 동안 새 화면이 흐림에서 또렷해진다
  const snap = useCallback(() => {
    const from = stage.current?.firstElementChild
    const layer = ghost.current
    if (!from || !layer) return
    const copy = from.cloneNode(true) as HTMLElement
    copy.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'))
    layer.replaceChildren(copy)
    // 복사본은 스크롤이 맨 위로 돌아가 있으니, 원래 화면의 스크롤 위치를 그대로 옮겨 놓는다
    const src = from.querySelectorAll('.page-body, .pane-scroll')
    copy.querySelectorAll('.page-body, .pane-scroll').forEach((n, i) => (n.scrollTop = src[i]?.scrollTop ?? 0))
    layer.classList.remove('out')
    void layer.offsetWidth
    layer.classList.add('out')
    window.setTimeout(() => layer.replaceChildren(), DISSOLVE_MS)
  }, [])

  useEffect(() => {
    onBeforePathChange(snap)
    return () => onBeforePathChange(null)
  }, [snap])

  useEffect(() => {
    localStorage.setItem(LOGIN_KEY, loggedIn ? '1' : '0')
  }, [loggedIn])

  // 권한에 맞는 메뉴만. 볼 수 없는 화면 주소로 들어오면 첫 화면으로 돌려보낸다
  const can = { writer: me.roles.includes('writer'), lead: canRollup(me), admin: isAdmin(me) }
  const nav = NAV.filter((n) => n.need === null || can[n.need])
  const allowed = nav.some((n) => n.path === path)
  const current = allowed ? path : nav[0].path
  useEffect(() => {
    if (loggedIn && !allowed) location.replace(`#${nav[0].path}`)
  }, [loggedIn, allowed, nav])

  if (!loggedIn) {
    return (
      <LoginPage
        onLogin={(userId) => {
          setMe(userId)
          setLoggedIn(true)
          const u = db.users.find((x) => x.id === userId)
          toast(`${u?.name ?? ''} ${u?.position ?? ''}님, 반가워요`)
        }}
      />
    )
  }

  const team = teamOf(db, me.id)

  return (
    <div className="shell">
      <aside className="side">
        <div className="brand">
          <span className="brand-mark">W</span>
          <span className="brand-name">서비스사업부 주간보고</span>
        </div>
        <nav className="nav" aria-label="메뉴">
          {nav.map((n) => (
            <button key={n.path} className={`nav-item${current === n.path ? ' on' : ''}`} aria-current={current === n.path ? 'page' : undefined} onClick={() => go(n.path)}>
              {n.label}
            </button>
          ))}
        </nav>
        <div className="side-foot">
          <div className="me">
            <span className="me-name">{[me.name, me.position].filter(Boolean).join(' ')}</span>
            <span className="me-desc">
              {team ? `${orgName(db, team.id)} · ${roleLabel(me)}` : roleLabel(me)}
            </span>
          </div>
          <label className="side-label" htmlFor="who">
            예시 사용자 바꾸기
          </label>
          <Select
            id="who"
            size="sm"
            aria-label="예시 사용자 바꾸기"
            value={me.id}
            options={db.users.map((u) => ({ value: u.id, label: [u.name, u.position].filter(Boolean).join(' '), description: roleLabel(u) }))}
            onChange={(v) => {
              snap()
              setMe(v)
            }}
          />
          <div className="side-actions">
            <button
              className="btn btn-sub2 btn-sm"
              onClick={() => {
                reset()
                toast('예시 데이터로 되돌렸어요')
              }}
            >
              예시 데이터로 되돌리기
            </button>
            <button className="btn btn-sub2 btn-sm" onClick={() => setLoggedIn(false)}>
              로그아웃
            </button>
          </div>
        </div>
      </aside>
      <main className="main">
        <div className="stage-wrap">
          <div className="stage" ref={stage}>
          <div className="page-wrap" key={`${current}-${me.id}`}>
            {current === '/write' && <WritePage />}
            {current === '/browse' && <BrowsePage />}
            {current === '/rollup' && <RollupPage />}
            {current === '/projects' && <ProjectsPage />}
            {current === '/design' && <DesignPage />}
          </div>
        </div>
        <div className="ghost" ref={ghost} aria-hidden />
        </div>
      </main>
    </div>
  )
}
