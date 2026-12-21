// 입력 중 '->' 를 화살표 기호로 바꾼다. 커서는 줄어든 글자 수만큼 앞으로 당긴다
export function withArrows(text: string, caret: number) {
  if (!text.includes('->')) return { text, caret }
  const before = text.slice(0, caret)
  const shift = before.split('->').length - 1
  return { text: text.replaceAll('->', '→'), caret: caret - shift }
}
