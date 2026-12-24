import { useState, useEffect } from 'react'
import { failure, fetchData, type Discovery } from './data'
import type { Copy } from './i18n'
import { queryString, type Selection } from './routes'

export function useDiscovery(selection: Selection) {
  const query = queryString(selection)
  const [version, setVersion] = useState(0)
  const [data, setData] = useState<Discovery>()
  const [error, setError] = useState<keyof Copy>()
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    const controller = new AbortController()
    setError(undefined)
    setLoading(true)
    fetchData<Discovery>('/api/discover?' + query, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setData(result)
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(failure(e))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [query, version])
  return { data, error, loading, retry: () => setVersion((v) => v + 1) }
}

export function useExpired(iso: string | undefined, minutes: number) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!iso) return
    const expires = Date.parse(iso) + minutes * 60000
    const tick = () => setNow(Date.now())
    tick()
    const timer = setTimeout(tick, Math.min(2147483647, Math.max(0, expires - Date.now() + 10)))
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [iso, minutes])
  return !!iso && Date.parse(iso) + minutes * 60000 <= now
}
