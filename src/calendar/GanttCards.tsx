// 간트 정보 카드 — 막대(행)에 올리면 프로젝트 정보, 깃발에 올리면 마일스톤 정보. 작은 달력 말풍선과 같은 유리 카드(.day-card)를 쓴다.
import type { Milestone } from '../api/calendar'
import type { Project } from '../types'
import { FlagIcon } from '../ui/Icons'
import { md, projectState, projectTitle } from './util'

interface Common {
  style?: React.CSSProperties
  shown?: boolean
  closing?: boolean
  id: string
}

export interface ReportLine {
  weekId: string
  text: string
}

export function ProjectCard({ project: p, today, people, milestones, lines, style, shown, closing, id }: Common & { project: Project; today: string; people: string[]; milestones: Milestone[]; lines: ReportLine[] }) {
  const st = projectState(p, today)
  const period = p.startDate ? `${p.startDate} ~ ${p.endDate ?? '끝 미정'}` : '기간 미입력'
  return (
    <div id={id} className="day-card pj-card" role="tooltip" data-shown={shown || undefined} data-closing={closing || undefined} style={style}>
      <div className="day-card-head pj-head">{projectTitle(p)}</div>
      <dl className="pj-dl">
        <dt>상태</dt>
        <dd>
          <b className="pj-st" data-st={st.state}>
            {st.state}
          </b>
          {st.note && <span className="pj-note">{st.note}</span>}
        </dd>
        <dt>기간</dt>
        <dd>{period}</dd>
        {people.length > 0 && (
          <>
            <dt>참여자</dt>
            <dd>{people.join(' · ')}</dd>
          </>
        )}
      </dl>
      {milestones.length > 0 && (
        <>
          <div className="pj-sec">마일스톤</div>
          {milestones.map((m) => (
            <div key={m.id} className="pj-ms" data-done={m.done || undefined}>
              <FlagIcon />
              <span className="pj-ms-name">{m.name}</span>
              <span className="pj-ms-date">{md(m.date)}</span>
              <span className="pj-ms-st">{m.done ? '완료' : ''}</span>
            </div>
          ))}
        </>
      )}
      {lines.length > 0 && (
        <>
          <div className="pj-sec">최근 보고</div>
          {lines.map((l, i) => (
            <div key={i} className="pj-line">
              {l.text}
            </div>
          ))}
        </>
      )}
    </div>
  )
}

export function FlagCard({ milestone: m, project, style, shown, closing, id }: Common & { milestone: Milestone; project: Project | undefined }) {
  return (
    <div id={id} className="day-card pj-card pj-flag" role="tooltip" data-shown={shown || undefined} data-closing={closing || undefined} style={style}>
      <div className="day-card-head pj-head">{m.name}</div>
      <div className="pj-ms" data-done={m.done || undefined}>
        <FlagIcon />
        <span className="pj-ms-date">{md(m.date)}</span>
        <span className="pj-ms-st">{m.done ? '완료' : '예정'}</span>
      </div>
      {project && <div className="pj-note pj-proj">{projectTitle(project)}</div>}
    </div>
  )
}
