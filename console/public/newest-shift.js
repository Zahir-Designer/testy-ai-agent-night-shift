// The newest shift's result, one click away from every page: the link the bottom left card offers.
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/

// A running shift has no report yet, so its live screen is the result; any other shift has a report to read.
export function newestShiftLink(shifts) {
  const newest = [...(shifts ?? [])]
    .filter(shift => SAFE_ID.test(shift.id))
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))[0]
  if (!newest) return null
  if (newest.status === 'running') return { href: `#/shift/${newest.id}`, label: 'See the live shift' }
  return { href: `#/shift/${newest.id}/report`, label: 'Read the latest report' }
}
