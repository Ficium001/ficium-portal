/** The open tab of a page, kept in the address so it can be linked to and survives a reload. */
import { useSearchParams } from 'react-router-dom'

export function useUrlTab<K extends string>(keys: readonly K[], param = 'tab'): [K, (k: K) => void] {
  const [params, setParams] = useSearchParams()
  const first = keys[0]!
  const tab = keys.find((k) => k === params.get(param)) ?? first
  const set = (k: K) => setParams((now) => {
    const next = new URLSearchParams(now)
    if (k === first) next.delete(param); else next.set(param, k)
    return next
  }, { replace: true })
  return [tab, set]
}
