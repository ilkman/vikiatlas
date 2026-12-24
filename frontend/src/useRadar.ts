import { useEffect, useState } from 'react'
import { readSample, ReadError } from './radarData'
import { interrupted, reconcile, type Board } from './radarModel'

export function useRadar() {
  const [board, set] = useState<Board>({})
  const [paused, pause] = useState(false)
  const [hidden, hide] = useState(document.hidden)
  const [attempt, retry] = useState(0)
  const [error, fail] = useState<'busy' | 'offline'>()
  const [busy, loading] = useState(false)
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    function visibility() {
      hide(document.hidden)
      tick(Date.now())
      if (document.hidden) set(interrupted)
    }
    const timer = setInterval(() => tick(Date.now()), 5000)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [])
  useEffect(() => {
    if (paused || hidden) return
    const controller = new AbortController()
    const { signal } = controller
    let timer: number
    let failures = 0
    async function poll() {
      loading(true)
      let delay = 20
      try {
        const sample = await readSample(signal)
        if (signal.aborted) return
        set((prev) => reconcile(prev, sample))
        tick(Date.now())
        fail(undefined)
        failures = 0
      } catch (e) {
        if (signal.aborted) return
        const pressured = e instanceof ReadError && [429, 503].includes(e.status)
        fail(pressured ? 'busy' : 'offline')
        set(interrupted)
        delay = Math.max(pressured ? e.wait : 0, Math.min(120, 5 * 2 ** failures++))
      }
      if (!signal.aborted) {
        loading(false)
        timer = window.setTimeout(poll, Math.min(2147483647, delay * 1000))
      }
    }
    poll()
    return () => {
      controller.abort()
      clearTimeout(timer)
      loading(false)
    }
  }, [paused, hidden, attempt])
  const age = board.latest ? now - Date.parse(board.latest.fetched_at) : 0
  useEffect(() => {
    if (age >= 120000)
      set((prev) => ({ ...interrupted(prev), shown: undefined, latest: undefined }))
  }, [age])
  return {
    ...board,
    paused,
    hidden,
    error,
    busy,
    stale: age > 50000,
    toggle: () => {
      if (!paused) set(interrupted)
      pause(!paused)
    },
    refresh: () => retry((n) => n + 1),
    accept: () => set((prev) => ({ ...prev, shown: prev.latest })),
    acknowledge: () => set((prev) => ({ ...prev, gap: undefined, until: undefined })),
  }
}
