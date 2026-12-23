// The "Latest report" link in the top navigation: one click to the newest shift's result.
import { api } from './api.js'

const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/
const REFRESH_MS = 15_000

// A running shift has no report yet, so its live screen is the latest result; any other shift has a report to read.
export function latestReportLink(shifts) {
  const newest = [...(shifts ?? [])].filter(shift => SAFE_ID.test(shift.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  if (!newest) return null
  return { href: newest.status === 'running' ? `#/shift/${newest.id}` : `#/shift/${newest.id}/report` }
}

// Points the link at the newest shift, or hides it when there is none. A console that cannot be reached leaves the link as it was.
export async function refreshLatestReport(link) {
  let overview
  try {
    overview = await api('/api/overview')
  } catch {
    return
  }
  const target = latestReportLink(overview.shifts)
  link.hidden = target === null
  if (target) link.setAttribute('href', target.href)
}

// Keeps the link current while the page stays open, for example when a shift starts or finishes.
export function keepLatestReportCurrent(link) {
  const refresh = () => refreshLatestReport(link)
  refresh()
  setInterval(refresh, REFRESH_MS)
  window.addEventListener('hashchange', refresh)
}
