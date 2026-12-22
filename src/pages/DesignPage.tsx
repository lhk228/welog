// 디자인시스템 — 관리자만. 외형만 보여 준다(코드·태그·토큰 이름 없이). 큰 제목 없이, 박스 속 박스 없이 바닥에 바로 놓는다.
import { useState, type ReactNode } from 'react'
import { Select } from '../ui/Select'
import { Segmented } from '../ui/Segmented'
import { ListEditor } from '../ui/ListEditor'
import { useToast } from '../toast'
import { FONT_LABEL, applyFont, currentFont, type FontChoice } from '../font'
import { ProjectName } from '../ui/ProjectName'
import { MorphButton } from '../ui/MorphButton'
import { RollingNumber } from '../ui/RollingNumber'
import { Modal, originOf, type Origin } from '../ui/Modal'

const COLORS = [
  { name: '바탕', role: '화면 바닥', color: '#f3f6f9' },
  { name: '면', role: '글을 올리는 흰 면', color: '#ffffff' },
  { name: '남색', role: '글자·제목·선택 표시', color: '#142443' },
  { name: '메인', role: '주요 버튼에만', color: '#1a7f9c' },
  { name: '위험', role: '삭제·종료·미제출·오류', color: '#c8423b' },
]

const SIZES = [
  { label: '화면 안 묶음 제목', size: 15, weight: 700 },
  { label: '본문', size: 14, weight: 400 },
  { label: '작성 칸·목록', size: 13, weight: 400 },
  { label: '칸 이름·보조 설명', size: 12, weight: 600 },
]

const SEG_EXAMPLE = [
  { value: 'person', label: '개인별' },
  { value: 'project', label: '프로젝트별' },
  { value: 'period', label: '주차별' },
] as const
const SEG_SMALL = [
  { value: 'project', label: '프로젝트별' },
  { value: 'person', label: '사람별' },
] as const

function Row({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return (
    <section className="ds-row">
      <div className="ds-label">
        <p className="ds-title">{title}</p>
        {desc && <p className="hint">{desc}</p>}
      </div>
      <div className="ds-body">{children}</div>
    </section>
  )
}

export default function DesignPage() {
  const toast = useToast()
  const [pick, setPick] = useState('b')
  const [font, setFont] = useState<FontChoice>(currentFont)
  const [checks, setChecks] = useState({ a: true, b: false })
  const [segPick, setSegPick] = useState<(typeof SEG_EXAMPLE)[number]['value']>('person')
  const [segSm, setSegSm] = useState<(typeof SEG_SMALL)[number]['value']>('project')
  const [ease, setEase] = useState(false)
  const [skel, setSkel] = useState(false)
  const [count, setCount] = useState(128)
  const [dlg, setDlg] = useState<Origin | 'center' | false>(false)
  const [list, setList] = useState('- 경보 상세 창 개발\n  - 경보 목록에서 바로 열기\n    - 닫을 때 목록 위치 유지\n- 고객사 중간 점검 자료 준비\n과제가 아닌 메모 한 줄')

  return (
    <div className="page">
      <div className="page-body ds">
      <Row title="색" desc="다섯 색만 쓰고 나머지는 섞어서 만들어요">
        <div className="ds-swatches">
          {COLORS.map((c) => (
            <div key={c.name} className="ds-swatch">
              <span className="ds-chip" style={{ background: c.color }} />
              <span className="strong">{c.name}</span>
              <span className="hint">{c.role}</span>
            </div>
          ))}
        </div>
      </Row>

      <Row title="글자" desc="앱 전체 기본 글꼴을 골라 보고 의견을 주세요. 고른 글꼴은 다시 들어와도 그대로예요">
        <div className="ds-stack">
          <Segmented
            aria-label="기본 글꼴"
            value={font}
            options={(['dream', 'pretendard'] as const).map((f) => ({ value: f, label: FONT_LABEL[f] }))}
            onChange={(f) => {
              applyFont(f)
              setFont(f)
              toast(`기본 글꼴을 ${FONT_LABEL[f]}로 바꿨어요`)
            }}
          />
          <p className="hint">{font === 'dream' ? '에스코어 드림 · 본문 Regular, 버튼·칸 이름 Medium, 제목 Bold' : '프리텐다드 · 본문 Regular, 버튼·칸 이름 SemiBold, 제목 Bold'}</p>
          {SIZES.map((t) => (
            <p key={t.label} style={{ fontSize: t.size, fontWeight: t.weight }}>
              {t.label} <span className="faint small">{t.size}</span>
            </p>
          ))}
        </div>
      </Row>

      <Row title="버튼" desc="네 단계만 사용해요. 메인은 화면마다 하나, 회색은 못 누를 때만">
        <div className="ds-stack">
          <div className="ds-grid">
            <span className="hint">메인</span>
            <button className="btn btn-main">제출</button>
            <button className="btn btn-main" disabled>
              제출
            </button>
            <span className="faint small">남색 채움, 화면의 핵심 행동 하나</span>
            <span className="hint">서브</span>
            <button className="btn btn-sub">임시 저장</button>
            <button className="btn btn-sub" disabled>
              임시 저장
            </button>
            <span className="faint small">민트 옅은 면, 메인 옆 보조</span>
            <span className="hint">서브2</span>
            <button className="btn btn-sub2">엑셀 형식으로 복사</button>
            <button className="btn btn-sub2" disabled>
              엑셀 형식으로 복사
            </button>
            <span className="faint small">흰 바탕에 남색 테두리, 미리보기·복사·취소 같은 가벼운 행동</span>
            <span className="hint">위험</span>
            <button className="btn btn-danger">삭제</button>
            <button className="btn btn-danger" disabled>
              삭제
            </button>
            <span className="faint small">삭제·종료</span>
            <span className="hint">완료</span>
            <MorphButton className="btn btn-main" label="제출함" doneLabel="제출함" finished action={() => undefined} />
            <span />
            <span className="faint small">이미 끝난 상태는 체크와 민트 테두리로, 회색으로 죽이지 않아요</span>
          </div>
          <div className="row ds-btn-line">
            <span className="hint">한 줄에 있을 때</span>
            <button className="btn btn-sub2">미리보기</button>
            <button className="btn btn-sub2">엑셀 형식으로 복사</button>
            <button className="btn btn-sub">임시 저장</button>
            <button className="btn btn-main">제출</button>
          </div>
        </div>
      </Row>

      <Row title="체크박스" desc="눌러서 켜고 끄고, 탭으로 옮겨 스페이스로도 바꿔요">
        <div className="row ds-checks">
          <label className="check">
            <input type="checkbox" checked={checks.a} onChange={(e) => setChecks({ ...checks, a: e.target.checked })} />
            켜진 상자
          </label>
          <label className="check">
            <input type="checkbox" checked={checks.b} onChange={(e) => setChecks({ ...checks, b: e.target.checked })} />
            꺼진 상자
          </label>
          <label className="check">
            <input type="checkbox" checked disabled readOnly />
            못 바꾸는 상자
          </label>
        </div>
      </Row>

      <Row title="세그먼트 메뉴" desc="테두리 하나 안에서 하나를 골라요. 좌우 화살표로도 옮겨요">
        <div className="ds-stack">
          <Segmented aria-label="세그먼트 메뉴 예시" value={segPick} options={SEG_EXAMPLE} onChange={setSegPick} />
          <Segmented size="sm" aria-label="작은 세그먼트 메뉴 예시" value={segSm} options={SEG_SMALL} onChange={setSegSm} />
        </div>
      </Row>

      <Row title="선택 상자" desc="위아래·엔터·Esc 로도 고를 수 있어요">
        <div className="row">
          <Select
            aria-label="선택 상자 예시"
            value={pick}
            onChange={setPick}
            options={[
              { value: 'a', label: '[한빛물류공사] 스마트물류 관제 플랫폼 구축' },
              { value: 'b', label: '[사내] 업무보고 서비스 위로그' },
              { value: 'c', label: '공통 업무', description: '과제가 아닌 일' },
            ]}
          />
          <Select aria-label="못 고르는 선택 상자 예시" value="" disabled placeholder="고를 수 없음" onChange={() => {}} options={[]} />
        </div>
      </Row>

      <Row title="목록 불릿" desc="'- '로 시작, 탭으로 한 단계 안쪽. 안쪽은 사각 불릿">
        <div className="ds-narrow">
          <ListEditor aria-label="목록 예시" value={list} onChange={setList} />
        </div>
      </Row>

      <Row title="프로젝트 카드" desc="손잡이를 끌어 순서를 바꾸고, 삭제로 빼요">
        <ol className="sortable cards ds-narrow">
          <li className="sort-item card">
            <span className="sort-handle" aria-hidden>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                <circle cx="9" cy="6" r="1.6" /><circle cx="15" cy="6" r="1.6" /><circle cx="9" cy="12" r="1.6" /><circle cx="15" cy="12" r="1.6" /><circle cx="9" cy="18" r="1.6" /><circle cx="15" cy="18" r="1.6" />
              </svg>
            </span>
            <div className="sort-body">
              <div className="block-head">
                <span className="block-no">1</span>
                <span className="strong">[한빛물류공사] 스마트물류 관제 플랫폼 구축</span>
                <button className="btn btn-danger btn-sm card-delete" onClick={() => toast('보기용 카드라 지우지 않아요')}>
                  삭제
                </button>
              </div>
              <div className="block-body">
                <div className="field">
                  <span className="field-label">금주 실적</span>
                  <ListEditor aria-label="카드 예시 금주 실적" readOnly minLines={1} value={'- 경보 상세 창 개발'} onChange={() => {}} />
                </div>
                <div className="field">
                  <span className="field-label">차주 계획</span>
                  <ListEditor aria-label="카드 예시 차주 계획" readOnly minLines={1} value={'- 중간 점검 지적 사항 반영'} onChange={() => {}} />
                </div>
              </div>
            </div>
          </li>
        </ol>
      </Row>

      <Row title="프로젝트 정보 패널" desc="프로젝트 이름에 마우스를 올리거나 탭으로 고르면 떠요">
        <div className="ds-stack">
          <p>
            <ProjectName id="p_welog" />
          </p>
          <p>
            <ProjectName id="p_common" />
          </p>
        </div>
      </Row>

      <Row title="움직임" desc="눌러 보세요. 움직임 줄이기 설정이면 투명도만 바뀌어요">
        <div className="ds-motion">
          <div className="ds-mrow">
            <span className="hint">속도 곡선</span>
            <div className="ds-track">
              <span className={`ds-dot linear${ease ? ' go' : ''}`} />
              <span className={`ds-dot eased${ease ? ' go' : ''}`} />
            </div>
            <button className="btn btn-sub btn-sm" onClick={() => setEase((v) => !v)}>
              움직이기
            </button>
            <span className="faint small">위 일정한 속도, 아래 빠르게 출발해 부드럽게 멈춤</span>
          </div>
          <div className="ds-mrow">
            <span className="hint">누르기</span>
            <button className="btn btn-main">꾹 눌러 보기</button>
            <span className="faint small">누르면 살짝 줄었다가 용수철로 돌아와요</span>
          </div>
          <div className="ds-mrow">
            <span className="hint">상태 바뀜</span>
            <MorphButton label="저장" doneLabel="저장함" action={() => toast('저장했어요')} />
            <MorphButton className="btn btn-main" label="제출" doneLabel="제출함" action={() => undefined} />
          </div>
          <div className="ds-mrow">
            <span className="hint">뼈대 로딩</span>
            <button className="btn btn-sub btn-sm" onClick={() => setSkel((v) => !v)}>
              {skel ? '끄기' : '켜기'}
            </button>
            {skel && (
              <div className="skeleton ds-skel">
                {[92, 100, 70].map((w, i) => (
                  <span key={i} className="sk-line" style={{ width: `${w}%`, animationDelay: `${i * 60}ms` }} />
                ))}
              </div>
            )}
          </div>
          <div className="ds-mrow">
            <span className="hint">용수철 창</span>
            <button className="btn btn-sub btn-sm" onClick={() => setDlg('center')}>
              가운데서 열기
            </button>
            <span className="hint">이어지는 전환</span>
            <button className="btn btn-sub btn-sm" onClick={(e) => setDlg(originOf(e.currentTarget))}>
              이 버튼에서 열기
            </button>
          </div>
          <div className="ds-mrow">
            <span className="hint">숫자 굴러가기</span>
            <span className="ds-num">
              <RollingNumber value={count} />건
            </span>
            <button className="btn btn-sub btn-sm" onClick={() => setCount((n) => n + 37)}>
              늘리기
            </button>
            <button className="btn btn-sub2 btn-sm" onClick={() => setCount((n) => Math.max(0, n - 19))}>
              줄이기
            </button>
          </div>
        </div>
      </Row>

      <Row title="토스트" desc="결과 알림은 아래에서 떠올라요">
        <div className="row">
          <button className="btn btn-sub" onClick={() => toast('제출했어요. 마감 전까지 고칠 수 있어요')}>
            알림 띄우기
          </button>
          <button className="btn btn-sub" onClick={() => toast('프로젝트를 고르고 내용을 한 줄 이상 써 주세요', 'bad')}>
            오류 알림 띄우기
          </button>
        </div>
      </Row>
      {dlg && (
        <Modal title={dlg === 'center' ? '용수철로 열린 창' : '누른 버튼에서 커진 창'} origin={dlg === 'center' ? null : dlg} onClose={() => setDlg(false)}>
          <p className="hint">{dlg === 'center' ? '가운데서 살짝 넘었다가 멈춰요' : '닫으면 누른 버튼 자리로 줄어들며 돌아가요'}</p>
        </Modal>
      )}
      </div>
    </div>
  )
}
