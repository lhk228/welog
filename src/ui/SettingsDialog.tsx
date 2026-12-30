// 설정 창 — 사이드바 톱니바퀴를 누르면 그 자리에서 커져 열린다. 화면 모드(라이트·다크)·예시 데이터 되돌리기·로그아웃.
import { Modal, type Origin } from './Modal'
import { ThemeSwitch } from './ThemeSwitch'

export function SettingsDialog({ origin, onClose, onReset, onSignOut }: { origin: Origin; onClose: () => void; onReset: () => void; onSignOut: () => void }) {
  return (
    <Modal title="설정" origin={origin} onClose={onClose}>
      <div className="set-list">
        <div className="set-row">
          <div className="set-text">
            <span className="strong">
              다크 모드
            </span>
          </div>
          <ThemeSwitch />
        </div>
        <div className="set-row">
          <div className="set-text">
            <span className="strong">
              예시 데이터
            </span>
          </div>
          <button type="button" className="btn btn-sub btn-sm" onClick={onReset}>
            되돌리기
          </button>
        </div>
        <div className="set-row">
          <div className="set-text">
            <span className="strong">
              로그아웃
            </span>
          </div>
          <button type="button" className="btn btn-danger btn-sm" onClick={onSignOut}>
            로그아웃
          </button>
        </div>
      </div>
    </Modal>
  )
}
