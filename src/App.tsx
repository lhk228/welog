import { useCallback, useEffect, useRef, useState } from 'react'
import { canManageProjects, canRollup, isAdmin, roleLabel, useSession, useStore } from './store'
import { getAccounts, type Account } from './api/welog'
import { errorText } from './api/client'
import { onBeforePathChange, useRoute } from './route'
import { useToast } from './toast'
import { ClockCalendar } from './ui/ClockCalendar'
import { Select } from './ui/Select'
import { SettingsDialog } from './ui/SettingsDialog'
import { Gear } from './ui/Icons'
import { LoadNotice } from './components'
import { originOf, type Origin } from './ui/Modal'
import LoginPage from './pages/LoginPage'
import { resetDemo } from './api/mockServer'
import WritePage from './pages/WritePage'
import BrowsePage from './pages/BrowsePage'
import RollupPage from './pages/RollupPage'
import ProjectsPage from './pages/ProjectsPage'
import MembersPage from './pages/MembersPage'
import DesignPage from './pages/DesignPage'

const NAV = [
  { path: '/write', label: '보고 작성', need: 'writer' },
  { path: '/browse', label: '보고 조회', need: null },
  { path: '/rollup', label: '보고 취합', need: 'lead' },
  { path: '/projects', label: '프로젝트 관리', need: 'manager' },
  { path: '/members', label: '구성원 관리', need: 'admin' },
  { path: '/design', label: '디자인시스템', need: 'admin' },
] as const

const DISSOLVE_MS = 450
// 공개본은 예시 사용자를 바꿔 가며 눌러 보는 것이 목적이라 사용자 바꾸기를 늘 보여 준다
const SHOW_USER_SWITCH: boolean = true

export default function App() {
  const { state, actions } = useSession()
  if (state.status === 'anon') return <LoginPage />
  if (state.status !== 'ready')
    return (
      <div className="login">
        <div className="login-card">
          <LoadNotice state={state} onRetry={actions.retry} />
        </div>
      </div>
    )
  return <Shell />
}

function Shell() {
  const { db, me, switchUser, signOut } = useStore()
  const { path, go } = useRoute()
  const toast = useToast()
  // 예시 계정 목록
  const [accounts, setAccounts] = useState<Account[]>([])
  useEffect(() => {
    if (!SHOW_USER_SWITCH) return
    let live = true
    getAccounts().then(
      (list) => live && setAccounts(list),
      () => undefined,
    )
    return () => {
      live = false
    }
  }, [])
  const [settingsFrom, setSettingsFrom] = useState<Origin>(null)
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

  // 권한에 맞는 메뉴만. 볼 수 없는 화면 주소로 들어오면 첫 화면으로 돌려보낸다
  const can = { writer: me.roles.includes('writer'), lead: canRollup(db, me), manager: canManageProjects(me), admin: isAdmin(me) }
  const nav = NAV.filter((n) => n.need === null || can[n.need])
  const allowed = nav.some((n) => n.path === path)
  const current = allowed ? path : nav[0].path
  useEffect(() => {
    if (!allowed) location.replace(`#${nav[0].path}`)
  }, [allowed, nav])

  // 작성자는 대부분이라 따로 적지 않는다
  const role = roleLabel(me)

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
            <div className="me-text">
              <span className="me-name">{[me.name, me.position].filter(Boolean).join(' ')}</span>
              <span className="me-desc">{role}</span>
            </div>
            <button type="button" className="btn btn-sub btn-icon" aria-label="설정" title="설정" onClick={(e) => setSettingsFrom(originOf(e.currentTarget))}>
              <Gear />
            </button>
          </div>
          {SHOW_USER_SWITCH && accounts.length > 0 && (
            <>
              <label className="side-label" htmlFor="who">
                예시 사용자 바꾸기
              </label>
              <Select
                id="who"
                size="sm"
                aria-label="예시 사용자 바꾸기"
                value={me.id}
                options={accounts.map((u) => ({ value: u.id, label: [u.name, u.position].filter(Boolean).join(' '), description: roleLabel(u) }))}
                onChange={(v) => void switchUser(v, snap).catch((e: unknown) => toast(errorText(e), 'bad'))}
              />
            </>
          )}
        </div>
      </aside>
      <main className="main">
        {/* 오른쪽 위 시계 — 공통 자리. 각 화면 머리(첫 줄은 위에서 32px 아래부터)와 겹치지 않게 맨 위 좁은 띠에 둔다 */}
        <div className="topbar-clock">
          <ClockCalendar />
        </div>
        <div className="stage-wrap">
          <div className="stage" ref={stage}>
          <div className="page-wrap" key={`${current}-${me.id}`}>
            {current === '/write' && <WritePage />}
            {current === '/browse' && <BrowsePage />}
            {current === '/rollup' && <RollupPage />}
            {current === '/projects' && <ProjectsPage />}
            {current === '/members' && <MembersPage />}
            {current === '/design' && <DesignPage />}
          </div>
        </div>
        <div className="ghost" ref={ghost} aria-hidden />
        </div>
      </main>
      {settingsFrom && (
        <SettingsDialog
          origin={settingsFrom}
          onClose={() => setSettingsFrom(null)}
          onReset={() => {
            resetDemo()
            location.reload()
          }}
          onSignOut={() => {
            setSettingsFrom(null)
            signOut()
          }}
        />
      )}
    </div>
  )
}
