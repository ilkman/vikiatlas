import type { Article } from './data'
import type { Page } from './networkData'

export type Edition = 'enwiki' | 'dewiki'
export type Reference = {
  section: number
  template?: string
  title?: string
  date?: string
  doi?: string
  isbn?: string
  reuse?: number
  duplicate?: number
  call?: boolean
  archive?: boolean
  dead?: boolean
  missing_title?: boolean
  unchecked?: boolean
}
type Tagged = Article & { revision: number; tags: string[] }
type Stamp = { fetched_at: string; project: 'trwiki' | Edition }
export type Report = Tagged &
  Stamp & {
    timestamp: string
    item: string | null
    redirected_from: string | null
    partial: boolean
    sections: { level: number; title: string; refs: number }[]
    markers: { template: string; spelling: string; section: number }[]
    section_count: number
    ref_count: number
    references: Reference[]
    categories: string[]
    links: string[]
    images: string[]
    clipped: string[]
  }
export type Comparison = Stamp & {
  title: string
  revision: number
  item: string
  edition: Edition
  other: Report | null
  commons: string | null
  sitelink: string | null
  images: string[] | null
  images_at: string | null
}
export type Survey = Stamp & { pages: Tagged[]; partial: boolean }

const count = (n: number) => Number.isSafeInteger(n) && n >= 0
const positive = (n: number) => count(n) && n > 0
const string = (v: unknown) => typeof v === 'string' && v.length > 0 && v.length <= 510
const strings = (a: string[], max = 24) => Array.isArray(a) && a.length <= max && a.every(string)
const time = (s: string) =>
  string(s) &&
  s.endsWith('Z') &&
  Number.isFinite(Date.parse(s)) &&
  Date.parse(s) <= Date.now() + 60000
const tagged = (p: Tagged) =>
  positive(p.id) && positive(p.revision) && string(p.title) && strings(p.tags, 11)
export function validReport(r: Report, project: Stamp['project'] = 'trwiki') {
  return (
    tagged(r) &&
    r.project === project &&
    time(r.fetched_at) &&
    time(r.timestamp) &&
    (r.item === null || /^Q[1-9]\d{0,18}$/.test(r.item)) &&
    (r.redirected_from === null || string(r.redirected_from)) &&
    typeof r.partial === 'boolean' &&
    strings(r.categories) &&
    strings(r.links) &&
    strings(r.images) &&
    strings(r.clipped, 4) &&
    count(r.section_count) &&
    count(r.ref_count) &&
    Array.isArray(r.sections) &&
    r.sections.length === Math.min(60, r.section_count + 1) &&
    r.sections.every(
      (s) => typeof s.title === 'string' && count(s.refs) && positive(s.level) && s.level <= 6,
    ) &&
    (r.section_count >= 60 || r.sections.reduce((sum, s) => sum + s.refs, 0) === r.ref_count) &&
    Array.isArray(r.markers) &&
    r.markers.length <= 40 &&
    r.markers.every(
      (m) =>
        string(m.spelling) &&
        r.tags.includes(m.template) &&
        count(m.section) &&
        m.section <= r.section_count,
    ) &&
    Array.isArray(r.references) &&
    r.references.length === Math.min(100, r.ref_count) &&
    r.references.every(
      (ref, i) =>
        count(ref.section) &&
        ref.section <= r.section_count &&
        [ref.title, ref.template, ref.doi, ref.isbn, ref.date].every(
          (v) => v === undefined || string(v),
        ) &&
        [ref.call, ref.archive, ref.dead, ref.missing_title, ref.unchecked].every(
          (v) => v === undefined || typeof v === 'boolean',
        ) &&
        (ref.duplicate === undefined || (positive(ref.duplicate) && ref.duplicate <= i)) &&
        (!ref.missing_title || (!!ref.template && !ref.title && !ref.call)) &&
        (!ref.call || (!ref.template && !ref.duplicate && !ref.doi && !ref.isbn)) &&
        (ref.reuse === undefined ||
          (positive(ref.reuse) &&
            ref.reuse <= r.references.length &&
            ref.reuse !== i + 1 &&
            ref.call &&
            !r.references[ref.reuse - 1].call &&
            !r.references[ref.reuse - 1].unchecked)) &&
        (!ref.dead || r.tags.includes('Ölü bağlantı')),
    )
  )
}
export async function read<T extends Stamp>(
  path: string,
  signal: AbortSignal,
  valid: (data: T) => boolean,
) {
  const res = await fetch('/api/article' + path, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
  })
  if (!res.ok) {
    const code = (await res.json()).error
    throw new Error(['missing', 'invalid', 'large', 'busy'].includes(code) ? code : 'failed')
  }
  const data: T = await res.json()
  if (data.project !== 'trwiki' || !time(data.fetched_at) || !valid(data)) throw Error()
  return data
}
export function matches(r: Report, c: Comparison, edition: Edition) {
  return (
    c.item === r.item &&
    c.title === r.title &&
    positive(c.revision) &&
    c.edition === edition &&
    (c.commons === null || string(c.commons)) &&
    (c.images === null
      ? c.images_at === null
      : !!c.images_at && time(c.images_at) && strings(c.images, 5)) &&
    (c.other === null
      ? c.sitelink === null || string(c.sitelink)
      : c.other.item === r.item && c.other.title === c.sitelink && validReport(c.other, edition))
  )
}
export function joinSurvey(s: Survey, pages: Page[]) {
  if (
    !Array.isArray(s.pages) ||
    typeof s.partial !== 'boolean' ||
    s.pages.length > pages.length ||
    !s.pages.every((p) => tagged(p) && pages.some((row) => row.id === p.id)) ||
    new Set(s.pages.map((p) => p.id)).size !== s.pages.length
  )
    throw Error()
  return s.pages.flatMap((p) => {
    const match = pages.find((row) => row.id === p.id && row.title === p.title)
    return match ? [{ ...p, old: match.revision }] : []
  })
}

export const identifier = (r: Reference) => r.doi || r.isbn
export function shared(ref: Reference, rows: Reference[]) {
  if (ref.unchecked) return -1
  return rows.findIndex(
    (r) =>
      !r.unchecked && ((!!ref.doi && ref.doi === r.doi) || (!!ref.isbn && ref.isbn === r.isbn)),
  )
}
export function flags(ref: Reference) {
  return ref.missing_title || ref.dead || ref.duplicate || ref.unchecked
}
