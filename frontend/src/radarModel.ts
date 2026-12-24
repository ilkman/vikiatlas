import type { Change, Sample } from './radarData'
export type Board = {
  shown?: Sample
  latest?: Sample
  gap?: string
  resumeAfter?: string
  until?: string
}
export function interrupted(board: Board): Board {
  return {
    ...board,
    gap: board.gap ?? board.latest?.end ?? new Date().toISOString(),
    resumeAfter: board.latest?.end ?? new Date().toISOString(),
    until: undefined,
  }
}

// Each read reconciles the complete bounded selection. Retire missing rows immediately,
// but defer insertions and sorting until the reader accepts the new observation.
export function reconcile(board: Board, next: Sample): Board {
  const { shown, latest } = board
  if (latest && Date.parse(next.end) < Date.parse(latest.end)) return interrupted(board)
  const interruptedRead =
    latest &&
    (Date.parse(next.end) - Date.parse(latest.end) > 60000 ||
      (next.partial &&
        !next.items.some(
          (row) =>
            Date.parse(row.timestamp) < Date.parse(latest.end) ||
            latest.items.some((prev) => prev.rcid === row.rcid),
        )))
  const gap = board.gap ?? (interruptedRead ? latest?.end : undefined)
  const advances = gap && Date.parse(next.end) > Date.parse(board.resumeAfter ?? gap)
  const until = advances && (!board.until || interruptedRead) ? next.end : board.until
  const byId = new Map(next.items.map((e) => [e.rcid, e]))
  const retained =
    shown?.items.filter((row) => {
      const current = byId.get(row.rcid)
      return (
        current &&
        current.title === row.title &&
        current.revision === row.revision &&
        current.log === row.log &&
        current.timestamp === row.timestamp &&
        current.ns === row.ns &&
        current.kind === row.kind &&
        current.page === row.page &&
        current.parent === row.parent
      )
    }) ?? []
  const changed =
    shown && (retained.length !== next.items.length || retained.length !== shown.items.length)
  return {
    latest: next,
    gap,
    until,
    resumeAfter: until ? undefined : board.resumeAfter,
    shown:
      changed && retained.length
        ? {
            ...shown,
            items: retained.map((row) => byId.get(row.rcid)!),
            partial: shown.partial || retained.length !== shown.items.length,
          }
        : next,
  }
}

export const queues = ['articles', 'newArticles', 'repeated', 'logs', 'everything'] as const
export type Queue = (typeof queues)[number]
export const initial = {
  queue: 'articles' as Queue,
  title: '',
  kind: '',
  ns: '0',
  bot: '',
  minor: '',
  minutes: '15',
  order: 'newest',
}
export type Filters = typeof initial
const article = (e: Change) => e.ns === 0 && e.revision !== null && !e.redirect
const lower = (s: string) => s.normalize('NFC').replaceAll('_', ' ').trim().toLocaleLowerCase('tr')
export function select(sample: Sample, filters: Filters) {
  const articles = sample.items.filter(article)
  const counts = new Map<number, number>()
  for (const row of articles) counts.set(row.page!, (counts.get(row.page!) ?? 0) + 1)
  const lists = {
    articles,
    newArticles: articles.filter((e) => e.kind === 'new'),
    repeated: articles.filter((e) => counts.get(e.page!)! > 1),
    logs: sample.items.filter((e) => e.log !== null),
    everything: sample.items,
  }
  const start = Date.parse(sample.end) - Number(filters.minutes) * 60000
  const title = lower(filters.title)
  const rows = lists[filters.queue].filter(
    (e) =>
      (!filters.kind || filters.kind === e.kind) &&
      (!filters.ns || filters.ns === String(e.ns)) &&
      (!filters.bot || filters.bot === String(e.bot)) &&
      (!filters.minor || filters.minor === String(e.minor)) &&
      Date.parse(e.timestamp) >= start &&
      lower(e.title).includes(title),
  )
  if (filters.order === 'oldest') rows.reverse()
  if (filters.order === 'title') rows.sort((a, b) => a.title.localeCompare(b.title, 'tr'))
  return { rows, lists, start }
}
