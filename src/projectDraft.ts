// 프로젝트 추가·수정 창의 입력값과 저장 규칙 — 프로젝트 관리와 보고 작성이 함께 쓴다.
import type { Db, Project } from './types'
import { errorText } from './api/client'

export type ProjectDraft = Omit<Project, 'id' | 'isCommon'> & { id?: string }

/** 새 프로젝트 입력값 — 담당 조직은 첫 팀으로 */
export const newProjectDraft = (db: Db): ProjectDraft => ({ client: '', name: '', shortName: '', orgId: (db.orgs.find((t) => t.type === 'team') ?? db.orgs[0])?.id ?? '', startDate: '', endDate: null, status: 'active' })

/** 같은 이름 확인 뒤 서버에 저장한다. 문제가 있으면 문구, 저장했으면 프로젝트 id */
export async function saveProjectDraft(
  db: Db,
  save: (id: string | undefined, body: Pick<Project, 'client' | 'name' | 'shortName' | 'orgId' | 'startDate' | 'endDate'>) => Promise<string>,
  d: ProjectDraft,
): Promise<{ problem: string } | { id: string }> {
  const name = d.name.trim()
  const key = (c: string, n: string) => `${c}|${n}`.replace(/\s/g, '')
  const dup = db.projects.find((p) => p.id !== d.id && key(p.client, p.name) === key(d.client, name))
  if (dup) return { problem: dup.status === 'closed' ? `'${dup.name}'은 종료된 프로젝트로 이미 있어요. 목록에서 다시 진행으로 바꿔 주세요` : `'${dup.name}'이 이미 있어요` }
  try {
    const { client, shortName, orgId, startDate, endDate } = d
    return { id: await save(d.id, { client, name, shortName, orgId, startDate, endDate }) }
  } catch (e) {
    return { problem: errorText(e) }
  }
}
