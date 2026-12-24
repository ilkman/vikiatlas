import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, Search as Magnifier, X } from 'lucide-react'
import { Button } from './ui/button'
import { failure, fetchData, timestamp, type SearchData } from './data'
import type { Copy, Language } from './i18n'

export function Search({
  t,
  lang,
  open,
}: {
  t: Copy
  lang: Language
  open: (title: string) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [term, setTerm] = useState('')
  const [visible, setVisible] = useState(false)
  const [data, setData] = useState<SearchData>()
  const [offset, setOffset] = useState(0)
  const [index, setIndex] = useState(0)
  const [error, setError] = useState<keyof Copy>()
  const query = term.trim()
  const active = visible && !!query
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        !(e.target instanceof HTMLInputElement) &&
        !document.querySelector('[role=dialog]')
      ) {
        e.preventDefault()
        input.current?.focus()
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])
  useEffect(() => {
    if (!active) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const res = await fetchData<SearchData>(
          '/api/search?' + new URLSearchParams({ q: query, offset: String(offset) }),
          controller.signal,
        )
        if (!controller.signal.aborted) setData(res)
      } catch (e) {
        if (!controller.signal.aborted) setError(failure(e))
      }
    }, 350)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query, term, offset, active])

  function change(value: string, page = 0) {
    setVisible(true)
    setIndex(0)
    setOffset(page)
    setError(undefined)
    setData(undefined)
    setTerm(value)
  }
  function choose(title: string) {
    change('')
    open(title)
    input.current?.blur()
  }

  return (
    <form
      className="search floating"
      role="search"
      onSubmit={(e) => {
        e.preventDefault()
        if (query) choose(data?.hits[index]?.title ?? query)
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setVisible(false)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setVisible(false)
          input.current?.blur()
        }
      }}
    >
      <Magnifier size={20} />
      <input
        ref={input}
        value={term}
        type="text"
        autoComplete="off"
        maxLength={255}
        aria-label={t.search}
        placeholder={t.placeholder}
        onChange={(e) => change(e.target.value)}
        onFocus={() => setVisible(true)}
        role="combobox"
        aria-expanded={active}
        aria-controls={active ? 'matches' : undefined}
        aria-autocomplete="list"
        aria-activedescendant={active && data?.hits[index] ? 'hit-' + index : undefined}
        onKeyDown={(e) => {
          if (!data?.hits.length || !['ArrowUp', 'ArrowDown'].includes(e.key)) return
          e.preventDefault()
          const len = data.hits.length
          const next = (index + (e.key === 'ArrowUp' ? -1 : 1) + len) % len
          setIndex(next)
          document.getElementById('hit-' + next)?.scrollIntoView({ block: 'nearest' })
        }}
      />
      {term ? (
        <Button
          type="button"
          size="icon"
          aria-label={t.resetSearch}
          onClick={() => {
            change('')
            input.current?.focus()
          }}
        >
          <X size={17} />
        </Button>
      ) : (
        <kbd>/</kbd>
      )}
      {active && (
        <div className="results floating">
          <div id="matches" role="listbox" aria-label={t.search}>
            {data?.hits.map((item, i) => (
              <button
                key={item.id}
                id={'hit-' + i}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={i === index}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setIndex(i)}
                onClick={() => choose(item.title)}
              >
                <span>{item.title}</span>
                <ArrowRight size={16} />
              </button>
            ))}
          </div>
          {!data?.hits.length && (
            <div role="status" className="p-3 text-sm">
              {error ? t[error] : data ? t.noHits : t.loading}
            </div>
          )}
          {data && (
            <div className="results-foot">
              <small>
                {t.data} · {timestamp(data.fetched_at, lang)}
              </small>
              {!!offset && (
                <Button
                  size="icon"
                  type="button"
                  aria-label={t.prev}
                  onClick={() => {
                    change(term, offset - 8)
                    input.current?.focus()
                  }}
                >
                  <ChevronLeft size={16} />
                </Button>
              )}
              {data.next_offset !== null && (
                <Button
                  size="icon"
                  type="button"
                  aria-label={t.next}
                  onClick={() => {
                    change(term, data.next_offset!)
                    input.current?.focus()
                  }}
                >
                  <ChevronRight size={16} />
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </form>
  )
}
