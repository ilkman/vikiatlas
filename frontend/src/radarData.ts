export const eventKinds = [
  'edit',
  'new',
  'delete',
  'restore',
  'move',
  'protect',
  'modify',
  'unprotect',
] as const
export const namespaces = [0, 1, 4, 10, 14] as const
export type Change = {
  rcid: number
  ns: (typeof namespaces)[number]
  kind: (typeof eventKinds)[number]
  page: number | null
  title: string
  timestamp: string
  bot: boolean
  log: number | null
  revision: number | null
  parent: number | null
  minor: boolean | null
  redirect: boolean | null
  before: number | null
  after: number | null
}
export type Sample = {
  project: 'trwiki'
  fetched_at: string
  start: string
  end: string
  partial: boolean
  items: Change[]
}
export type Inspection = Pick<Change, 'rcid' | 'revision' | 'parent' | 'timestamp'> & {
  project: 'trwiki'
  fetched_at: string
  previous_at: string | null
  comment: string | null
  added: string | null
  removed: string | null
}

const positive = (n: unknown) => Number.isSafeInteger(n) && Number(n) > 0
const instant = (s: string) =>
  typeof s === 'string' && s.endsWith('Z') && Number.isFinite(Date.parse(s))
function validEvent(row: Change) {
  if (
    !row ||
    !positive(row.rcid) ||
    !namespaces.includes(row.ns) ||
    !eventKinds.includes(row.kind) ||
    typeof row.title !== 'string' ||
    !row.title.trim() ||
    row.title.length > 1024 ||
    !instant(row.timestamp) ||
    typeof row.bot !== 'boolean'
  )
    return false
  if (row.kind !== 'new' && row.kind !== 'edit')
    return (
      positive(row.log) &&
      (row.page === null || positive(row.page)) &&
      [row.revision, row.parent, row.before, row.after, row.minor, row.redirect].every(
        (x) => x === null,
      )
    )
  return (
    positive(row.page) &&
    positive(row.revision) &&
    row.log === null &&
    (row.kind === 'edit'
      ? positive(row.parent) && row.parent !== row.revision
      : row.parent === null) &&
    typeof row.minor === 'boolean' &&
    typeof row.redirect === 'boolean' &&
    [row.before, row.after].every((n) => n !== null && Number.isSafeInteger(n) && n >= 0)
  )
}
export function validateSample(s: Sample) {
  if (
    s.project !== 'trwiki' ||
    !instant(s.fetched_at) ||
    !instant(s.start) ||
    !instant(s.end) ||
    Date.parse(s.end) - Date.parse(s.start) !== 900000 ||
    Date.parse(s.end) > Date.parse(s.fetched_at) ||
    typeof s.partial !== 'boolean' ||
    !Array.isArray(s.items) ||
    s.items.length > 200 ||
    !s.items.every(
      (e) =>
        validEvent(e) &&
        Date.parse(e.timestamp) >= Date.parse(s.start) &&
        Date.parse(e.timestamp) <= Date.parse(s.end),
    ) ||
    new Set(s.items.map((e) => e.rcid)).size !== s.items.length
  )
    throw new Error()
  return s
}

export class ReadError extends Error {
  constructor(
    public status: number,
    public wait: number,
  ) {
    super()
  }
}
async function read(path: string, signal: AbortSignal) {
  const response = await fetch('/api/radar' + path, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
    cache: 'no-store',
  })
  if (!response.ok)
    throw new ReadError(response.status, Number(response.headers.get('Retry-After')) || 0)
  return response.json()
}
export async function readSample(signal: AbortSignal) {
  return validateSample(await read('', signal))
}
export async function inspect(event: Change, signal: AbortSignal) {
  const data: Inspection = await read('/revision?rcid=' + event.rcid, signal)
  if (
    data.project !== 'trwiki' ||
    data.rcid !== event.rcid ||
    data.revision !== event.revision ||
    data.parent !== event.parent ||
    data.timestamp !== event.timestamp ||
    !instant(data.fetched_at) ||
    (data.parent ? !data.previous_at || !instant(data.previous_at) : data.previous_at !== null) ||
    ![data.comment, data.added, data.removed].every(
      (x) => x === null || (typeof x === 'string' && x.length <= 1000),
    )
  )
    throw new Error()
  return data
}

export function recordUrl(row: Change) {
  if (row.log) return 'https://tr.wikipedia.org/w/index.php?title=Special:Log&logid=' + row.log
  return (
    'https://tr.wikipedia.org/w/index.php?' +
    (row.parent ? 'oldid=' + row.parent + '&diff=' + row.revision : 'oldid=' + row.revision)
  )
}
