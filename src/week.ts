// 주차 계산. 월요일~일요일을 한 주로 보고, 그 주 목요일이 속한 달의 몇 번째 주인지로 이름을 붙인다.
// (달을 걸치는 주를 어느 달로 볼지는 기획서 '확인 필요' 8번 — PoC 는 목요일 기준)

const DAY = 86_400_000

function pad(n: number) {
  return String(n).padStart(2, '0')
}

export function toIsoDate(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function mondayOf(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const dow = (x.getDay() + 6) % 7
  return new Date(x.getTime() - dow * DAY)
}

/** 주차 id 는 그 주 월요일 날짜 (예: 2026-12-21) */
export function weekIdOf(d: Date) {
  return toIsoDate(mondayOf(d))
}

export function currentWeekId() {
  return weekIdOf(new Date())
}

export function parseWeek(weekId: string) {
  const [y, m, d] = weekId.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function shiftWeek(weekId: string, n: number) {
  const start = parseWeek(weekId)
  return toIsoDate(new Date(start.getTime() + n * 7 * DAY + 2 * 3_600_000))
}

export function weekRange(weekId: string) {
  const start = parseWeek(weekId)
  const end = new Date(start.getTime() + 6 * DAY)
  return { start, end }
}

const DOW = ['일', '월', '화', '수', '목', '금', '토']

export function shortDate(d: Date) {
  return `${d.getMonth() + 1}/${d.getDate()}`
}

export function weekLabel(weekId: string, withRange = true) {
  const { start, end } = weekRange(weekId)
  const thu = new Date(start.getTime() + 3 * DAY)
  const nth = Math.floor((thu.getDate() - 1) / 7) + 1
  const base = `${thu.getFullYear()}년 ${thu.getMonth() + 1}월 ${nth}주차`
  return withRange ? `${base} (${shortDate(start)}~${shortDate(end)})` : base
}

/** 달을 이미 고른 화면용 짧은 이름 — 연·월 없이 '4주차'와 날짜 범위만. 달이 넘어가는 주는 날짜에 월이 드러난다 */
export function weekShort(weekId: string) {
  const { start, end } = weekRange(weekId)
  const thu = new Date(start.getTime() + 3 * DAY)
  return { nth: `${Math.floor((thu.getDate() - 1) / 7) + 1}주차`, range: `${shortDate(start)}~${shortDate(end)}` }
}

/** 제출 마감 — 목요일 18시. 엑셀 행 날짜가 모두 목요일이라 목요일 보고로 본다(시각은 확인 필요) */
export function dueAt(weekId: string) {
  const { start } = weekRange(weekId)
  return new Date(start.getTime() + 3 * DAY + 18 * 3_600_000)
}

/** 마감까지 남은 시간 — 마감 시각은 서버가 준다 */
export function dueText(due: Date, now = new Date()) {
  const diff = due.getTime() - now.getTime()
  const label = `${shortDate(due)}(${DOW[due.getDay()]}) ${due.getHours()}시`
  if (diff <= 0) return { over: true, text: `마감 지남 · ${label}` }
  const h = Math.floor(diff / 3_600_000)
  const left = h >= 24 ? `${Math.floor(h / 24)}일 ${h % 24}시간` : `${h}시간 ${Math.floor((diff % 3_600_000) / 60_000)}분`
  return { over: false, text: `마감까지 ${left} · ${label}` }
}

/** 최근 n주 (최신 먼저) */
export function recentWeeks(n: number, from = currentWeekId()) {
  return Array.from({ length: n }, (_, i) => shiftWeek(from, -i))
}

export function timeText(iso: string) {
  const d = new Date(iso)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** 주차가 속한 달 (목요일 기준) — 'YYYY-MM' */
export function monthOf(weekId: string) {
  const thu = new Date(parseWeek(weekId).getTime() + 3 * DAY)
  return `${thu.getFullYear()}-${pad(thu.getMonth() + 1)}`
}

export function monthLabel(month: string) {
  const [y, m] = month.split('-').map(Number)
  return `${y}년 ${m}월`
}

/** 최근 n달 (최신 먼저) */
export function recentMonths(n: number, from = currentWeekId()) {
  const out: string[] = []
  for (let w = from; out.length < n; w = shiftWeek(w, -1)) {
    const m = monthOf(w)
    if (!out.includes(m)) out.push(m)
  }
  return out
}

/** 그 달의 모든 주 (최신 먼저, 이번 주 이후는 빼고) */
export function weeksOfMonth(month: string, until = currentWeekId()) {
  const [y, m] = month.split('-').map(Number)
  let w = weekIdOf(new Date(y, m - 1, 1))
  if (monthOf(w) !== month) w = shiftWeek(w, 1)
  const out: string[] = []
  for (; monthOf(w) === month; w = shiftWeek(w, 1)) if (w <= until) out.push(w)
  return out.reverse()
}
