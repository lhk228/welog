// 프로젝트 추가·수정 창 — 프로젝트 관리와 보고 작성이 같은 입력 부품·규칙을 쓴다.
import { useState } from 'react'
import { useStore } from '../store'
import type { ProjectDraft } from '../projectDraft'
import { Select } from '../ui/Select'
import { Modal, type Origin } from '../ui/Modal'
import { useFlag } from '../useFlag'

export function ProjectDialog({ draft, origin, onClose, onSave }: { draft: ProjectDraft; origin: Origin; onClose: () => void; onSave: (d: ProjectDraft) => Promise<string | null> }) {
  const { db } = useStore()
  const [d, setD] = useState(draft)
  const [saving, setSaving] = useState(false)
  type Key = 'name' | 'orgId' | 'endDate'
  const { flag, clear, cls } = useFlag<Key>()
  const submit = async () => {
    if (!d.name.trim()) return flag('name', '사업명을 입력해 주세요')
    if (!d.orgId) return flag('orgId', '담당 조직을 선택해 주세요')
    if (d.endDate && d.startDate && d.endDate < d.startDate) return flag('endDate', '종료일을 시작일 뒤로 골라 주세요')
    setSaving(true)
    const problem = await onSave(d)
    setSaving(false)
    if (problem) flag('name', problem)
  }

  return (
    <Modal
      title={d.id ? '프로젝트 수정' : '프로젝트 추가'}
      origin={origin}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-sub" onClick={onClose}>
            닫기
          </button>
          <button className="btn btn-main" disabled={saving} onClick={submit}>
            {d.id ? '저장' : '추가'}
          </button>
        </>
      }
    >
        <label className="field">
          <span className="field-label">발주처</span>
          <input className="input" autoFocus value={d.client} placeholder="예: 한빛물류공사 (사내 과제는 '사내')" onChange={(e) => setD({ ...d, client: e.target.value })} />
        </label>
        <label className="field">
          <span className="field-label">사업명</span>
          <input className={`input${cls('name')}`} value={d.name} placeholder="예: 스마트물류 관제 플랫폼 구축" onChange={(e) => (setD({ ...d, name: e.target.value }), clear('name'))} />
        </label>
        <label className="field">
          <span className="field-label">약칭 (선택)</span>
          <input className="input" value={d.shortName} placeholder="예: 물류관제" onChange={(e) => setD({ ...d, shortName: e.target.value })} />
        </label>
        <label className="field">
          <span className="field-label">담당 조직</span>
          <Select
            aria-label="담당 조직"
            className={cls('orgId')}
            value={d.orgId}
            placeholder="조직 선택"
            options={db.orgs.map((o) => ({ value: o.id, label: o.name }))}
            onChange={(v) => (setD({ ...d, orgId: v }), clear('orgId'))}
          />
        </label>
        <div className="two-col">
          <label className="field">
            <span className="field-label">시작일</span>
            <input className="input" type="date" value={d.startDate} onChange={(e) => (setD({ ...d, startDate: e.target.value }), clear('endDate'))} />
          </label>
          <label className="field">
            <span className="field-label">종료일 (선택)</span>
            <input className={`input${cls('endDate')}`} type="date" value={d.endDate ?? ''} onChange={(e) => (setD({ ...d, endDate: e.target.value || null }), clear('endDate'))} />
          </label>
        </div>
    </Modal>
  )
}
