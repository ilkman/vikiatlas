import { useEffect, useState } from 'react'
import { fetchNetwork, type Result } from './networkData'

export function useNetwork(params: URLSearchParams) {
  const [attempt, set] = useState(0)
  const [state, update] = useState<{ params: URLSearchParams; data?: Result; error?: string }>()
  useEffect(() => {
    const c = new AbortController()
    update({ params })
    fetchNetwork(params, c.signal)
      .then((data) => {
        if (!c.signal.aborted) update({ params, data })
      })
      .catch((e: unknown) => {
        if (!c.signal.aborted)
          update({ params, error: (e instanceof Error && e.message) || 'failed' })
      })
    return () => c.abort()
  }, [params, attempt])
  return { ...(state?.params === params ? state : {}), retry: () => set((n) => n + 1) }
}
