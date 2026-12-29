// 첫 화면 — 회사 계정 로그인을 흉내 낸다. 실제 연동은 하지 않고, 고른 예시 사용자로 들어간다.
import { useState } from 'react'
import { orgName, roleLabel, teamOf, useStore } from '../store'

export default function LoginPage({ onLogin }: { onLogin: (userId: string) => void }) {
  const { db } = useStore()
  const [step, setStep] = useState<'start' | 'accounts'>('start')

  return (
    <div className="login">
      <div className="login-card" key={step}>
        {step === 'start' ? (
          <>
            <div className="brand login-brand">
              <span className="brand-mark">W</span>
              <span className="brand-name">서비스사업부 주간보고</span>
            </div>
            <h1 className="login-title">주간업무보고 관리 서비스</h1>
            <p className="login-desc">시연용 시제품이에요. 예시 계정을 골라 들어가요</p>
            <button className="btn btn-main btn-lg btn-login" onClick={() => setStep('accounts')}>
              <span>회사 계정으로 로그인</span>
            </button>
          </>
        ) : (
          <>
            <h1 className="login-title">서비스사업부 주간보고에 로그인할 계정</h1>
            <p className="login-desc">역할에 따라 보이는 메뉴가 달라요</p>
            <ul className="account-list">
              {db.users.map((u) => {
                const team = teamOf(db, u.id)
                return (
                  <li key={u.id}>
                    <button className="btn btn-sub2 account" onClick={() => onLogin(u.id)}>
                      <span className="account-avatar" aria-hidden>
                        {u.name.slice(0, 1)}
                      </span>
                      <span className="account-text">
                        <span className="account-name">{[u.name, u.position].filter(Boolean).join(' ')}</span>
                        <span className="account-desc">
                          {team ? `${orgName(db, team.id)} · ${roleLabel(u)}` : roleLabel(u)}
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
            <button className="btn btn-sub2 btn-sm" onClick={() => setStep('start')}>
              처음으로
            </button>
          </>
        )}
      </div>
    </div>
  )
}
