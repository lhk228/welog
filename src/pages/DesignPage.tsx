// 디자인시스템 — 관리자만. 외형만 보여 준다(코드·태그·토큰 이름 없이). 큰 제목 없이, 박스 속 박스 없이 바닥에 바로 놓는다.
import { useState, type ReactNode } from 'react'
import { Select } from '../ui/Select'
import { Combobox } from '../ui/Combobox'
import { Segmented } from '../ui/Segmented'
import { ListEditor } from '../ui/ListEditor'
import { useToast } from '../toast'
import { FONT_LABEL, applyFont, currentFont, type FontChoice } from '../font'
import { ProjectName } from '../ui/ProjectName'
import { MorphButton } from '../ui/MorphButton'
import { ActiveToggle } from '../ui/ActiveToggle'
import { ClockCalendar } from '../ui/ClockCalendar'
import { RollingNumber } from '../ui/RollingNumber'
import { Modal, originOf, type Origin } from '../ui/Modal'
import { ChevronRight, Copy } from '../ui/Icons'
import DesignReportDemo from './DesignReportDemo'
import DesignPalette from './DesignPalette'
import { HelpTip } from '../ui/HelpTip'

const COLORS = [
  { name: '바탕', role: '라이트 #eef1f4 · 다크 #090d13', color: 'var(--bs)' },
  { name: '글자', role: '라이트 #1f1f1f · 다크 #f4f9fc', color: 'var(--tx)' },
  { name: '네이비', role: '라이트 버튼·선택 표시 #101b4c', color: '#101b4c' },
  { name: '강조', role: '라이트 #00b5db · 다크 #7ec4ec', color: 'var(--ac)' },
  { name: '위험', role: '오류·미제출·삭제만', color: 'var(--danger)' },
]

// 글자 단계 — 크기 넷, 굵기 셋. 13px 같은 사이 값은 쓰지 않는다
const SIZES = [
  { label: '화면 제목', size: 20, weight: 700 },
  { label: '묶음 제목 (주차·프로젝트 묶음)', size: 16, weight: 700 },
  { label: '본문 (이름은 굵게, 과제명은 중간)', size: 14, weight: 400 },
  { label: '보조 (칸 이름·날짜·인원)', size: 12, weight: 600 },
]
const TABS = [
  { value: 'parts', label: '기본 요소' },
  { value: 'report', label: '보고 조회' },
  { value: 'palette', label: '배색안' },
] as const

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
  const [combo, setCombo] = useState('')
  const [chip, setChip] = useState<'a' | 'b' | 'c'>('a')
  const [font, setFont] = useState<FontChoice>(currentFont)
  const [checks, setChecks] = useState({ a: true, b: false })
  const [segPick, setSegPick] = useState<(typeof SEG_EXAMPLE)[number]['value']>('person')
  const [segSm, setSegSm] = useState<(typeof SEG_SMALL)[number]['value']>('project')
  const [toggleOn, setToggleOn] = useState(true)
  const [tab, setTab] = useState<(typeof TABS)[number]['value']>('parts')
  const [ease, setEase] = useState(false)
  const [skel, setSkel] = useState(false)
  const [count, setCount] = useState(128)
  const [dlg, setDlg] = useState<Origin | 'center' | false>(false)
  const [list, setList] = useState('- 경보 상세 창 개발\n  - 경보 목록에서 바로 열기\n    - 닫을 때 목록 위치 유지\n- 고객사 중간 점검 자료 준비\n과제가 아닌 메모 한 줄')

  return (
    <div className="page">
      <div className="page-body ds">
      <div className="ds-tabs">
        <Segmented aria-label="디자인시스템 화면" value={tab} options={TABS} onChange={setTab} />
      </div>
      {tab === 'palette' ? (
        <DesignPalette />
      ) : tab === 'report' ? (
        <div className="ds-stack">
          <p className="hint">지금 화면과 새 규칙으로 그린 같은 내용을 나란히 비교해요</p>
          <DesignReportDemo />
        </div>
      ) : (
      <>
      <Row title="색" desc="회사 색 세 가지로 라이트·다크 두 테마를 만들고 나머지는 섞어서 만들어요. 위험은 의미 색이라 따로 둬요">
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

      <Row title="간격·테두리·카드" desc="구분은 선과 여백과 글자 단계로만 해요">
        <div className="ds-stack">
          <div className="ds-space">
            {[4, 8, 12, 16, 24, 32].map((n) => (
              <div key={n}>
                <i style={{ width: n }} />
                <span className="hint">{n}</span>
              </div>
            ))}
          </div>
          <div className="ds-rule">
            <span className="hint">가깝게</span>
            <span>같은 묶음 안의 줄 4~8, 한 묶음 안의 칸 사이 12~16</span>
            <span className="hint">멀게</span>
            <span>묶음 사이 24~32. 묶음 사이는 가는 선 하나로 나눠요</span>
            <span className="hint">테두리</span>
            <span>가는 선 한 가지. 왼쪽 세로줄·색 띠로 위계를 만들지 않아요</span>
            <span className="hint">카드</span>
            <span>가장 바깥 흰 면 하나만. 그 안은 카드를 또 만들지 않고 선으로 나눠요</span>
            <span className="hint">불릿</span>
            <span>작은 둥근 점 한 가지. 안쪽 단계는 들여쓰기와 옅은 점으로만</span>
            <span className="hint">길잡이 색</span>
            <span>눈이 가야 할 자리 표시 전용 강조색(메인 토큰). 과제명 앞 짧은 막대·칸 머리·숫자에만, 한 화면 10% 안쪽</span>
            <span className="hint">미제출</span>
            <span>빨간 줄·칩 없이 이름표 글자만 위험색</span>
          </div>
        </div>
      </Row>

      <Row title="버튼" desc="색은 다섯 가지고 맡은 역할이 정해져 있어요. 아이콘만 있는 버튼은 배경 없이 두고, 회색 면은 비활성에만 써요">
        <div className="ds-stack">
          <div className="ds-grid">
            <span className="hint">네이비</span>
            <button className="btn btn-main">제출</button>
            <button className="btn btn-main" disabled>
              제출
            </button>
            <span className="faint small">화면의 최종 행동(제출·저장 확정·로그인·확인 창의 확인). 한 화면에 하나만. 라이트는 네이비 채움, 다크는 하늘색 채움</span>
            <span className="hint">민트</span>
            <button className="btn btn-mint">프로젝트 추가</button>
            <button className="btn btn-mint" disabled>
              프로젝트 추가
            </button>
            <span className="faint small">새로 만들기와 추가(프로젝트 추가·새 프로젝트·구성원 추가·지난주 계획 불러오기). 회사 민트 채움에 굵은 흰 글자</span>
            <span className="hint">화이트</span>
            <button className="btn btn-sub">임시 저장</button>
            <button className="btn btn-sub" disabled>
              임시 저장
            </button>
            <span className="faint small">보조와 탐색(미리보기·임시 저장·취소·닫기·수정·모두 펼치기). 거의 흰 면에 진한 글자와 옅은 테두리</span>
            <span className="hint">블랙</span>
            <button className="btn btn-black">엑셀 형식으로 복사</button>
            <button className="btn btn-black" disabled>
              엑셀 형식으로 복사
            </button>
            <span className="faint small">내보내기와 복사(엑셀 형식으로 복사·텍스트 복사·내보내기). 글자색 채움에 밝은 글자</span>
            <span className="hint">레드</span>
            <button className="btn btn-danger">삭제</button>
            <button className="btn btn-danger" disabled>
              삭제
            </button>
            <span className="faint small">되돌리기 어려운 행동(삭제·비활성화·비밀번호 초기화). 위험색 채움에 흰 글자, 올리면 한 단계 진하게</span>
            <span className="hint">완료</span>
            <MorphButton className="btn btn-main" label="제출함" doneLabel="제출함" finished action={() => undefined} />
            <span />
            <span className="faint small">이미 끝난 상태는 화이트와 같은 밝은 면에 체크만 강조색으로, 회색으로 죽이지 않아요</span>
            <span className="hint">아이콘</span>
            <button className="btn btn-sub btn-icon" aria-label="복사 예시">
              <Copy />
            </button>
            <button className="btn btn-sub btn-icon" aria-label="못 누르는 아이콘 예시" disabled>
              <Copy />
            </button>
            <span className="faint small">배경·테두리 없이 아이콘만, 올릴 때만 화이트와 같은 밝은 면</span>
            <span className="hint">접기</span>
            <span className="caret">
              <ChevronRight />
            </span>
            <span className="caret open">
              <ChevronRight />
            </span>
            <span className="faint small">화살표만, 머리 줄을 올리면 화살표 뒤에만 밝은 면</span>
          </div>
          <div className="row ds-btn-line">
            <span className="hint">묶음 예시</span>
            <button className="btn btn-sub">미리보기</button>
            <button className="btn btn-black">엑셀 형식으로 복사</button>
            <button className="btn btn-mint">임시 저장</button>
            <button className="btn btn-main">제출</button>
          </div>
          <p className="faint small">한 묶음에서는 색을 겹치지 않아요. 중요한 순서대로 네이비·민트·블랙·화이트를 나눠 쓰고, 레드는 위험 행동에만, 회색은 비활성에만 써요. 위는 작성 화면 아래 줄 예시예요</p>
        </div>
      </Row>

      <Row title="칩" desc="평소·올림·선택 세 가지예요. 올리면 면과 테두리가 한 단계 밝아지고(라이트는 진하게), 선택은 하늘색 채움(라이트는 진한 채움)이에요. 누르면 리플이 퍼지고 전환은 모두 천천히 이어져요">
        <div className="row ds-fields">
          {(['a', 'b', 'c'] as const).map((k) => (
            <button key={k} type="button" className={`fchip${chip === k ? ' on' : ''}`} aria-pressed={chip === k} data-label={{ a: '평소 칩', b: '올려 보세요', c: '눌러 보세요' }[k]} onClick={() => setChip(k)}>
              {{ a: '평소 칩', b: '올려 보세요', c: '눌러 보세요' }[k]}
            </button>
          ))}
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
              { value: 'b', label: '[사내] 서비스사업부 주간보고' },
              { value: 'c', label: '공통 업무', description: '과제가 아닌 일' },
            ]}
          />
          <Select aria-label="못 고르는 선택 상자 예시" value="" disabled placeholder="고를 수 없음" onChange={() => {}} options={[]} />
        </div>
      </Row>

      <Row title="입력 칸" desc="마우스를 올리면 테두리가 한 단계 진해지고 면이 살짝 밝아지며, 누르면 초점 테두리와 링이 더 또렷해요. 전환은 모두 같은 속도예요">
        <div className="row ds-fields">
          <input className="input" aria-label="입력 칸 예시" placeholder="입력 칸" />
          <Combobox aria-label="콤보박스 예시" placeholder="검색해서 고르기" value={combo} onChange={setCombo} options={[{ value: 'a', label: '[한빛물류공사] 스마트물류 관제 플랫폼 구축' }, { value: 'b', label: '[사내] 서비스사업부 주간보고' }, { value: 'c', label: '공통 업무' }]} />
        </div>
        <textarea className="textarea ds-area" aria-label="여러 줄 입력 예시" placeholder="여러 줄 입력" rows={2} />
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

      <Row title="도움말" desc="설명 글은 화면에 늘어놓지 않고 항목 옆 물음표에 둬요. 올리거나 탭으로 고르면 말풍선이 떠오르고, Esc 로 닫아요">
        <div className="row">
          <span className="strong">
            기타<HelpTip label="기타 도움말" text="이슈·요청·일정 등을 적어요. 없으면 비워 두세요" />
          </span>
          <span className="tool-item">
            <button className="btn btn-mint">프로젝트 추가</button>
            <HelpTip label="프로젝트 추가 도움말" text="목록에 없는 프로젝트를 새로 만들어요" />
          </span>
        </div>
      </Row>

      <Row title="시계·달력" desc="오른쪽 위에 날짜·요일·시간을 보이고, 누르면 시계 자리에서 달력이 커지며 나와요. 이번 주는 옅은 띠로 보여요">
        <div className="row">
          <div className="clock-demo">
            <ClockCalendar />
          </div>
          <span className="faint small">누르면 이번 달이 열려요. 앞뒤 달로 넘기고, 바깥을 누르거나 Esc 로 닫아요. 날짜를 눌러 이동하지는 않아요</span>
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
            <ActiveToggle active={toggleOn} aria-label="견본" onSet={async (n) => (await new Promise((r) => setTimeout(r, 500)), setToggleOn(n))} />
            <span className="faint small">활성/비활성 토글도 같은 움직임이에요. 올리면 눌렀을 때의 모양을 미리 보여 줘요</span>
          </div>
          <div className="ds-mrow">
            <span className="hint">토글 상태</span>
            <ActiveToggle active aria-label="활성 견본" onSet={async () => undefined} />
            <ActiveToggle active={false} aria-label="비활성 견본" onSet={async () => undefined} />
            <ActiveToggle active aria-label="잠금 견본" lockedReason="내 계정은 비활성화할 수 없어요" onSet={async () => undefined} />
            <span className="faint small">활성·비활성, 올리면 비활성화·활성화, 못 바꾸는 상태가 같은 폭과 가운데 정렬로 놓여요</span>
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
            <button className="btn btn-sub btn-sm" onClick={() => setCount((n) => Math.max(0, n - 19))}>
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
      </>
      )}
      {dlg && (
        <Modal title={dlg === 'center' ? '용수철로 열린 창' : '누른 버튼에서 커진 창'} origin={dlg === 'center' ? null : dlg} onClose={() => setDlg(false)}>
          <p className="hint">{dlg === 'center' ? '가운데서 살짝 넘었다가 멈춰요' : '닫으면 누른 버튼 자리로 줄어들며 돌아가요'}</p>
        </Modal>
      )}
      </div>
    </div>
  )
}
