// 디자인시스템 > 배색안 — 회사 색(짙은 슬레이트·시안)을 기준으로 한 세 가지 배색을 같은 보고 조회 내용에 입혀 본다.
import { WEEKS, WeekBlock } from './DesignReportDemo'

const PALETTES = [
  {
    key: 'a',
    name: 'A. 슬레이트 글자 + 시안 길잡이',
    desc: '지금 구조 그대로, 남색만 회사 슬레이트로 바꾼다. 가장 안전하다',
    colors: [
      ['바탕', '#f1f4f6'],
      ['면', '#ffffff'],
      ['슬레이트', '#37444f'],
      ['시안', '#1fa6d4'],
      ['위험', '#c8423b'],
    ],
  },
  {
    key: 'b',
    name: 'B. 슬레이트 머리띠 + 시안 길잡이',
    desc: '회사 상단 메뉴처럼 주차 머리만 짙은 슬레이트 면에 흰 글자. 위계가 한눈에 보인다',
    colors: [
      ['바탕', '#f1f4f6'],
      ['면', '#ffffff'],
      ['슬레이트', '#37444f'],
      ['시안', '#1fa6d4'],
      ['위험', '#c8423b'],
    ],
  },
  {
    key: 'c',
    name: 'C. 시안빛 바탕 + 슬레이트 글자',
    desc: '화면 바탕과 사람 머리에 옅은 시안을 깔아 흰 바탕의 단조로움을 줄인다',
    colors: [
      ['바탕', '#e6f2f8'],
      ['면', '#ffffff'],
      ['슬레이트', '#37444f'],
      ['시안', '#1fa6d4'],
      ['위험', '#c8423b'],
    ],
  },
]

// 회사 누리집 스타일에서 찾은 색으로 만든 다크·라이트 안. 대비값은 WCAG 상대 휘도 식으로 계산했다
const DW = [
  {
    key: 'l',
    name: 'L. 라이트: 연한 회청 바탕 + 시안 길잡이',
    colors: [
      ['바탕', '#eef1f4'],
      ['글자', '#1f1f1f'],
      ['강조', '#00b5db'],
    ],
    rows: [
      ['본문 글자 / 바탕', '14.5', '4.5'],
      ['보조 글자 / 바탕', '5.4', '4.5'],
      ['흐린 글자(날짜·인원) / 바탕', '4.7', '4.5'],
      ['강조 글자(실적·계획 머리·제출 숫자) / 바탕', '5.5', '4.5'],
      ['강조 막대 / 바탕', '3.7', '3'],
      ['메인 버튼 글자 / 버튼 면', '14.5', '4.5'],
      ['서브 버튼 글자 / 버튼 면', '4.9', '4.5'],
    ],
    note: '시안 원색(#00b5db)은 연한 바탕에서 2.2라 글자·막대에 못 쓴다. 글자는 시안 50%에 글자색을, 막대는 시안 70%에 글자색을 섞어 쓴다',
  },
  {
    key: 'd',
    name: 'D. 다크: 회사 진한 남색 바탕 + 시안 길잡이',
    colors: [
      ['바탕', '#101b4c'],
      ['글자', '#eef1f4'],
      ['강조', '#00b5db'],
    ],
    rows: [
      ['본문 글자 / 바탕', '14.4', '4.5'],
      ['보조 글자 / 바탕', '7.3', '4.5'],
      ['흐린 글자(날짜·인원) / 바탕', '5.2', '4.5'],
      ['강조 글자(실적·계획 머리·제출 숫자) / 바탕', '6.7', '4.5'],
      ['강조 막대 / 바탕', '6.7', '3'],
      ['메인 버튼 글자 / 버튼 면', '14.4', '4.5'],
      ['서브 버튼 글자 / 버튼 면', '5.3', '4.5'],
    ],
    note: '시안 원색을 그대로 써도 6.7이라 어디에든 쓸 수 있다',
  },
]

export default function DesignPalette() {
  return (
    <div className="ds-stack">
      <div className="ds-stack">
        <p className="hint">아래 두 안은 회사 누리집에서 찾은 실제 색 코드로 만들었어요. 바탕·글자·강조 세 색만 쓰고, 계층은 굵기·크기에 시안 길잡이를 몇 군데만 더했어요</p>
        <div className="cmp three" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
          {DW.map((p) => (
            <div key={p.key} className="cmp-col">
              <p className="cmp-title">{p.name}</p>
              <div className={`pal2 pal2-${p.key}`}>
                <div className="pal-swatches">
                  {p.colors.map(([n, c]) => (
                    <span key={n} className="pal-sw">
                      <i style={{ background: c }} />
                      {n} {c}
                    </span>
                  ))}
                </div>
                <div className="row">
                  <button className="btn btn-main btn-sm">제출</button>
                  <button className="btn btn-sub btn-sm">임시 저장</button>
                  <button className="btn btn-sub btn-sm">복사</button>
                </div>
                <div className="rp rg">
                  {WEEKS.slice(0, 3).map((w) => (
                    <WeekBlock key={w.nth} w={w} />
                  ))}
                </div>
              </div>
              <div className="ds-contrast">
                {p.rows.map(([n, v, need]) => (
                  <p key={n}>
                    {n} {v} 대 1 (기준 {need} 이상)
                  </p>
                ))}
                <p>{p.note}</p>
              </div>
            </div>
          ))}
        </div>
        <p className="faint small">위험(빨강)은 세 색 규칙 때문에 뺐고, 미제출은 굵은 글씨로 구분했어요</p>
      </div>
      <p className="cmp-title">이전 안 (회사 색 눈대중)</p>
      <p className="hint">회사 사이트 상단 메뉴의 짙은 슬레이트와 시안을 기준으로 잡은 세 가지예요. 같은 보고 조회 내용에 입혔어요</p>
      <div className="cmp three">
        {PALETTES.map((p) => (
          <div key={p.key} className="cmp-col">
            <p className="cmp-title">{p.name}</p>
            <p className="faint small">{p.desc}</p>
            <div className={`pal pal-${p.key}`}>
              <div className="pal-swatches">
                {p.colors.map(([n, c]) => (
                  <span key={n} className="pal-sw">
                    <i style={{ background: c }} />
                    {n}
                  </span>
                ))}
              </div>
              <section className="sheet">
                <div className="row">
                  <button className="btn btn-main btn-sm">제출</button>
                  <button className="btn btn-sub btn-sm">임시 저장</button>
                  <button className="btn btn-sub btn-sm">복사</button>
                </div>
                <div className="rp rg">
                  {WEEKS.slice(0, 3).map((w) => (
                    <WeekBlock key={w.nth} w={w} />
                  ))}
                </div>
              </section>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
