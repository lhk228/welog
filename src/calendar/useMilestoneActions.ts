// 마일스톤 저장·삭제·날짜 옮기기 — 간트·월·목록이 함께 쓴다. 스낵바로 되돌리기를 주고, 실패는 토스트로 알린다.
import { createMilestone, deleteMilestone, restoreMilestone, updateMilestone, type Milestone } from '../api/calendar'
import { ApiError, errorText } from '../api/client'
import { useSnackbar, useToast } from '../toast'
import type { MilestoneDraft } from './MilestoneCard'

export function useMilestoneActions(onDone: () => void) {
  const toast = useToast()
  const snack = useSnackbar()

  /** 추가(ms 없음)·수정. 실패하면 false — 카드를 닫지 않는다 */
  async function save(target: { projectId: string; ms?: Milestone }, d: MilestoneDraft) {
    try {
      if (target.ms) {
        const before = target.ms
        await updateMilestone(before.id, { projectId: before.projectId, ...d })
        snack('마일스톤을 바꿨어요', {
          actionLabel: '되돌리기',
          onAction: async () => {
            try {
              await updateMilestone(before.id, { projectId: before.projectId, name: before.name, date: before.date, done: before.done })
              toast('되돌렸어요')
            } catch (e) {
              toast(errorText(e), 'bad')
            }
          },
        })
      } else {
        const made = await createMilestone({ projectId: target.projectId, ...d })
        snack('마일스톤을 추가했어요', {
          actionLabel: '되돌리기',
          onAction: async () => {
            try {
              await deleteMilestone(made.id)
              toast('되돌렸어요')
            } catch (e) {
              toast(errorText(e), 'bad')
            }
          },
        })
      }
      onDone()
      return true
    } catch (e) {
      toast(e instanceof ApiError && e.status < 500 ? e.message : '저장하지 못했어요. 다시 시도해 주세요', 'bad')
      return false
    }
  }

  async function remove(m: Milestone) {
    try {
      await deleteMilestone(m.id)
    } catch {
      toast('삭제하지 못했어요. 다시 시도해 주세요', 'bad')
      return false
    }
    onDone()
    snack('마일스톤을 삭제했어요', {
      actionLabel: '되돌리기',
      onAction: async () => {
        try {
          await restoreMilestone(m.id)
          toast('되돌렸어요')
        } catch (e) {
          toast(errorText(e), 'bad')
        }
      },
    })
    return true
  }

  return { save, remove }
}
