// Turns the app's own ordered record of views and decisions into plain observations.
// Every marker below is read from events the app logged, never inferred from a test's name.

const isDecision = event => event.kind === 'decide'
const isView = event => event.kind === 'view'

export function claimIds(events) {
  return [...new Set(events.filter(event => event.claimId !== undefined).map(event => event.claimId))]
}

export function actionOrder(events) {
  return events.filter(isDecision).map(({ claimId, action, before, after }) => ({ claimId, action, before, after }))
}

// A decision the app received but did not apply to a pending claim.
function leftPending(events) {
  return events.some(event => isDecision(event) && event.before === 'Pending' && event.after === 'Pending')
}

// The test looked at a claim that was still Pending, and the decision landed afterwards.
function lateSave(events) {
  return claimIds(events).some(claimId => {
    const views = events.filter(event => isView(event) && event.claimId === claimId)
    const lastView = views.at(-1)
    if (!lastView || lastView.status !== 'Pending') return false
    return events.some(event => isDecision(event) && event.claimId === claimId &&
      event.before === 'Pending' && event.after !== 'Pending' && event.seq > lastView.seq)
  })
}

// The test's first look at a claim found it already decided by another test in the same run.
function sharedClaim(row, siblings) {
  for (const view of row.events.filter(isView)) {
    if (view.status === 'Pending') continue
    const decision = siblings
      .filter(other => other !== row)
      .flatMap(other => other.events.filter(isDecision).map(event => ({ ...event, test: other.test })))
      .find(event => event.claimId === view.claimId && event.before === 'Pending' && event.seq < view.seq)
    if (decision) return { claimId: view.claimId, seenStatus: view.status, decidedBy: decision.test, action: decision.action }
  }
  return null
}

// Adds `markers` to every row of one Playwright run (rows that shared one app and one data set).
export function markRows(rows) {
  return rows.map(row => ({
    ...row,
    claimIds: claimIds(row.events),
    actions: actionOrder(row.events),
    markers: {
      leftPending: leftPending(row.events),
      lateSave: lateSave(row.events),
      sharedClaim: sharedClaim(row, rows)
    }
  }))
}
