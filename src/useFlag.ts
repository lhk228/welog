// 비운 칸·잘못된 칸만 강조하고 토스트로 알린다. 입력을 시작하면 강조가 서서히 빠진다.
import { useState } from 'react'
import { useToast } from './toast'
import { invalidCls, revealInvalid } from './invalid'

export function useFlag<Key extends string>() {
  const toast = useToast()
  const [bad, setBad] = useState<Key | null>(null)
  const [was, setWas] = useState<ReadonlySet<Key>>(new Set())
  return {
    flag: (k: Key, msg: string) => {
      setBad(k)
      setWas((w) => new Set(w).add(k))
      toast(msg, 'bad')
      revealInvalid()
    },
    clear: (k: Key) => setBad((b) => (b === k ? null : b)),
    cls: (k: Key) => invalidCls(bad === k, was.has(k)),
  }
}
