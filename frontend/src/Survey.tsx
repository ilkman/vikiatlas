import { useState } from 'react'
import { Button } from './ui/button'
import { type Page } from './networkData'
import { joinSurvey, type Survey } from './healthData'
import { healthCopy } from './healthCopy'
import { useEvidence } from './useEvidence'
import { healthLink } from './routes'
import { revisionUrl, timestamp } from './data'
import type { Copy, Language } from './i18n'

export function useSurvey(pages: Page[]) {
  const [query, request] = useState('')
  const [selected, filter] = useState('')
  const path = '/survey?' + new URLSearchParams(pages.map((p) => ['ids', String(p.id)]))
  const active = pages.length > 0 && path === query
  const state = useEvidence<Survey>(active ? path : '', (s) => {
    joinSurvey(s, pages)
    return true
  })
  const matched = state.data ? joinSurvey(state.data, pages) : []
  const options = [...new Set(matched.flatMap((p) => p.tags))]
  const tag = options.includes(selected) ? selected : ''
  const hits = matched.filter((p) => (tag ? p.tags.includes(tag) : p.tags.length))
  return {
    state,
    matched,
    hits,
    active,
    tag,
    filter,
    options,
    toggle: () => {
      request(active ? '' : path)
      filter('')
      state.retry()
    },
  }
}
export function SurveyLayer({
  t,
  lang,
  pages,
  date,
  model,
}: {
  t: Copy
  lang: Language
  pages: Page[]
  date: string
  model: ReturnType<typeof useSurvey>
}) {
  const { state, matched, hits, active, tag, filter, options, toggle } = model
  const c = healthCopy[lang]
  return (
    <div className="survey">
      <Button size="sm" variant="outline" aria-expanded={active} onClick={toggle}>
        {active ? c.hide : c.map} · {pages.length}
      </Button>
      {active && (
        <>
          <p>
            {c.base} · {date} · {c.mapNote}
          </p>
          {state.data ? (
            <>
              <p role="status">
                {timestamp(state.data.fetched_at, lang)} · {c.coverage} {matched.length}/
                {pages.length} {(state.data.partial || matched.length < pages.length) && t.partial}
              </p>
              <div className="survey-tools">
                {options.length > 0 &&
                  ['', ...options].map((name) => (
                    <button key={name} aria-pressed={name === tag} onClick={() => filter(name)}>
                      {name || t.all} ·{' '}
                      {matched.filter((p) => (name ? p.tags.includes(name) : p.tags.length)).length}
                    </button>
                  ))}
              </div>
              {hits.length === 0 && <p>{c.mapEmpty}</p>}
              {hits.map((p) => (
                <div key={p.id}>
                  □ <a href={healthLink(p.title, p.id)}>{p.title}</a> · {p.tags.join(' · ')} ·{' '}
                  <a href={revisionUrl(p.revision)} target="_blank" rel="noreferrer">
                    {t.revision} {p.revision} ↗
                  </a>
                  {p.old !== p.revision && (
                    <>
                      {' '}
                      · {c.changed} ({p.old})
                    </>
                  )}
                </div>
              ))}
            </>
          ) : (
            <p role="status">
              {state.expired ? c.stale : t[state.error ?? 'loading']}{' '}
              {(state.expired || state.error) && (
                <Button size="sm" onClick={state.retry}>
                  {t.retry}
                </Button>
              )}
            </p>
          )}
        </>
      )}
    </div>
  )
}
