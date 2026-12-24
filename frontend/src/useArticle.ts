import { useEffect, useState } from 'react'
import { failure, fetchData, hashTitle, HOME, type Article, type GraphData } from './data'
import type { Copy } from './i18n'

type State = { data: GraphData; snapshot: boolean }

export function useArticle() {
  const [title, setTitle] = useState(hashTitle)
  const [version, setVersion] = useState(0)
  const [state, setState] = useState<State>()
  const [error, setError] = useState<keyof Copy>()
  const [loading, setLoading] = useState(true)
  const [history, setHistory] = useState<Article[]>([])
  useEffect(() => {
    const navigate = () => setTitle(hashTitle())
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    setLoading(true)
    setError(undefined)
    async function load() {
      try {
        let data: GraphData
        let snapshot = false
        try {
          data = await fetchData<GraphData>('/api/graph?' + new URLSearchParams({ title }), signal)
        } catch (e) {
          if (signal.aborted || title !== HOME) throw e
          data = await fetchData<GraphData>('/data/istanbul.json', signal)
          snapshot = true
        }
        if (signal.aborted) return
        setState({ data, snapshot })
        setHistory((pages) =>
          [data.center, ...pages.filter((p) => p.id !== data.center.id)].slice(0, 30),
        )
      } catch (e) {
        if (!signal.aborted) setError(failure(e))
      } finally {
        if (!signal.aborted) setLoading(false)
      }
    }
    void load()
    return () => controller.abort()
  }, [title, version])
  const retry = () => setVersion((v) => v + 1)
  function navigate(name: string) {
    if (name === title) retry()
    else location.hash = encodeURIComponent(name)
  }
  return { state, loading, error, retry, navigate, history, clear: () => setHistory([]) }
}
