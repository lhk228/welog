// CSV로 프로젝트 여러 개 추가 — 파일을 고르면 서버가 먼저 확인해 줄마다 결과를 보여 주고, 잘못된 줄이 없을 때만 추가한다.
import { useRef, useState } from 'react'
import { useStore } from '../store'
import { useToast } from '../toast'
import { checkProjectFile, importProjectFile, type ProjectImport } from '../api/welog'
import { errorText } from '../api/client'
import { Modal, type Origin } from '../ui/Modal'
import { HelpTip } from '../ui/HelpTip'

// 엑셀이 한글을 바로 읽게 BOM 을 붙인다
const TEMPLATE = '\uFEFF발주처,사업명,약칭,담당 조직,시작일,종료일,상태\r\n'

const RESULT = {
  new: { label: '추가', cls: 'chip chip-ok' },
  exists: { label: '건너뜀', cls: 'chip' },
  error: { label: '확인 필요', cls: 'chip chip-bad' },
} as const

function downloadTemplate() {
  const url = URL.createObjectURL(new Blob([TEMPLATE], { type: 'text/csv' }))
  const a = document.createElement('a')
  a.href = url
  a.download = '프로젝트_양식.csv'
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function ProjectImportDialog({ origin, onClose }: { origin: Origin; onClose: () => void }) {
  const { loadProjects } = useStore()
  const toast = useToast()
  const picker = useRef<HTMLInputElement>(null)
  const [picked, setPicked] = useState<{ file: File; result: ProjectImport } | null>(null)
  const [busy, setBusy] = useState(false)
  const count = (r: keyof typeof RESULT) => picked?.result.rows.filter((x) => x.result === r).length ?? 0
  const [added, skipped, wrong] = [count('new'), count('exists'), count('error')]

  async function check(file: File) {
    setBusy(true)
    setPicked(null)
    try {
      // 확인한 내용과 추가하는 내용이 같도록, 고른 순간의 내용을 담아 둔다
      const copy = new File([await file.arrayBuffer()], file.name)
      setPicked({ file: copy, result: await checkProjectFile(copy) })
    } catch (e) {
      toast(errorText(e), 'bad')
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    if (!picked) return
    setBusy(true)
    try {
      await importProjectFile(picked.file)
    } catch (e) {
      setBusy(false)
      return toast(errorText(e), 'bad')
    }
    toast(`프로젝트 ${added}개를 추가했어요`)
    onClose()
    loadProjects().catch(() => toast('추가는 끝났지만 목록을 새로 불러오지 못했어요. 새로고침해 주세요', 'bad'))
  }

  return (
    <Modal
      title="CSV로 프로젝트 추가"
      wide={!!picked}
      origin={origin}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-sub" onClick={onClose}>
            취소
          </button>
          <button className="btn btn-main" disabled={busy || !added || wrong > 0} onClick={save}>
            {added && !wrong ? `${added}개 추가` : '추가'}
          </button>
        </>
      }
    >
      <div className="row">
        <input
          ref={picker}
          type="file"
          accept=".csv,text/csv"
          hidden
          aria-label="CSV 파일"
          onChange={(e) => {
            const file = e.target.files?.[0]
            // 같은 파일을 고쳐서 다시 골라도 확인하게 비운다
            e.target.value = ''
            if (file) void check(file)
          }}
        />
        <button className="btn btn-sub" disabled={busy} onClick={() => picker.current?.click()}>
          {picked ? '다른 파일 선택' : 'CSV 파일 선택'}
        </button>
        <button className="btn btn-black" onClick={downloadTemplate}>
          빈 양식 받기
        </button>
        <HelpTip label="CSV 추가 도움말" text="사업명만 꼭 적으면 돼요. 담당 조직을 비우면 최상위 조직으로, 상태를 비우면 진행 중으로 들어가요. 이미 있는 프로젝트는 바꾸지 않고 건너뛰어요" />
      </div>
      {picked && (
        <>
          <p className={`notice${wrong ? ' notice-warn' : ''}`} role="status">
            {wrong
              ? `${wrong}줄을 고쳐야 추가할 수 있어요. 파일을 고친 뒤 다시 선택해 주세요`
              : added
                ? `${added}개를 추가해요${skipped ? `. 이미 있는 ${skipped}개는 건너뛰어요` : ''}`
                : '모두 이미 있는 프로젝트예요. 추가할 것이 없어요'}
          </p>
          <table className="table">
            <thead>
              <tr>
                <th>줄</th>
                <th>발주처</th>
                <th>사업명</th>
                <th>결과</th>
              </tr>
            </thead>
            <tbody>
              {/* 고칠 줄을 맨 위에 */}
              {[...picked.result.rows]
                .sort((a, b) => Number(b.result === 'error') - Number(a.result === 'error'))
                .map((r) => (
                  <tr key={r.line}>
                    <td>{r.line}</td>
                    <td>{r.client || '-'}</td>
                    <td className="strong">{r.name || '-'}</td>
                    <td>
                      <span className={RESULT[r.result].cls}>{RESULT[r.result].label}</span>
                      {r.message && <span className="import-why">{r.message}</span>}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </>
      )}
    </Modal>
  )
}
