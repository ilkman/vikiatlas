import { useEffect, useState } from 'react'
import { failure } from './data'
import type { Copy } from './i18n'
import { useExpired } from './useDiscovery'
import { read, type Report, type Comparison, type Survey } from './healthData'

export function useEvidence<T extends Report | Comparison | Survey>(
  path: string,
  validate: (v: T) => boolean,
) {
  const [version, reload] = useState(0)
  const [result, set] = useState<{ key: string; data?: T; error?: keyof Copy }>()
  const key = path + '#' + version
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    read<T>(path, controller.signal, validate)
      .then((data) => {
        if (!controller.signal.aborted) set({ key, data })
      })
      .catch((e) => {
        if (!controller.signal.aborted) set({ key, error: failure(e) })
      })
    return () => controller.abort()
  }, [key])
  const current = result?.key === key ? result : undefined
  const expired = useExpired(current?.data?.fetched_at, 2)
  return {
    data: expired ? undefined : current?.data,
    error: current?.error,
    expired,
    retry: () => reload((v) => v + 1),
  }
}
