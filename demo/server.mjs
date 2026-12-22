import { createServer } from 'node:http'

// Small seeded generator (mulberry32) so a latency setting is repeatable from its seed.
function seededRandom(seed) {
  let state = Math.imul(seed + 1, 0x9e3779b1) >>> 0
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let mixed = Math.imul(state ^ (state >>> 15), state | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
  for (let skipped = 0; skipped < 3; skipped++) next()
  return next
}

// Optional save latency: `{ minMs, maxMs, seed }`. Off by default, so the app behaves as before.
function latencySource(latency) {
  if (!latency) return null
  const random = seededRandom(latency.seed ?? 1)
  return () => Math.round(latency.minMs + random() * (latency.maxMs - latency.minMs))
}

function decide(claim, action, brokenReject) {
  const before = claim.status
  if (before === 'Pending') {
    if (action === 'approve') claim.status = 'Approved'
    else if (!brokenReject) claim.status = 'Rejected'
  }
  return before
}

export function createExpenseServer({ brokenReject = false, latency = null } = {}) {
  const claims = new Map()
  const events = []
  const origin = performance.now()
  const nextDelay = latencySource(latency)
  const idleWaiters = []
  let nextClaimId = 1
  let pendingSaves = 0

  const record = event => events.push({ seq: events.length + 1, at: Math.round(performance.now() - origin), ...event })
  const saveFinished = () => {
    pendingSaves--
    if (pendingSaves === 0) idleWaiters.splice(0).forEach(resolve => resolve())
  }
  const save = (claim, action) => {
    const before = decide(claim, action, brokenReject)
    record({ kind: 'decide', claimId: claim.id, action, before, after: claim.status })
  }
  // With latency on, the request is accepted at once and the decision is saved a moment later.
  const saveLater = (claim, action) => {
    pendingSaves++
    setTimeout(() => {
      try { save(claim, action) } finally { saveFinished() }
    }, nextDelay())
  }

  const server = createServer((request, response) => {
    const { method, url } = request

    if (method === 'GET' && url === '/health') {
      response.writeHead(200).end('OK')
      return
    }

    if (method === 'POST' && url === '/claims') {
      const claim = { id: nextClaimId++, status: 'Pending' }
      claims.set(claim.id, claim)
      record({ kind: 'create', claimId: claim.id })
      response.writeHead(201, { 'Content-Type': 'application/json' })
        .end(JSON.stringify(claim))
      return
    }

    const route = /^\/claims\/(\d+)(?:\/(approve|reject))?$/.exec(url ?? '')
    const claim = route && claims.get(Number(route[1]))
    if (!claim) {
      response.writeHead(404).end('Claim not found')
      return
    }

    const action = route[2]
    if (method === 'POST' && action) {
      if (nextDelay) saveLater(claim, action)
      else save(claim, action)
      response.writeHead(303, { Location: `/claims/${claim.id}` }).end()
      return
    }

    if (method === 'GET' && !action) {
      record({ kind: 'view', claimId: claim.id, status: claim.status })
      const actions = claim.status === 'Pending'
        ? `<form method="post">
            <button formaction="/claims/${claim.id}/approve">Approve</button>
            <button formaction="/claims/${claim.id}/reject">Reject</button>
          </form>`
        : ''

      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(`
        <!doctype html>
        <html lang="en">
          <head>
            <meta charset="utf-8">
            <title>Expense claim ${claim.id}</title>
          </head>
          <body>
            <main>
              <h1>Claim #${claim.id}</h1>
              <p>Taxi expense · $25.00</p>
              <p role="status">${claim.status}</p>
              ${actions}
            </main>
          </body>
        </html>
      `)
      return
    }

    response.writeHead(405).end('Method not allowed')
  })

  // Read-only evidence for tests: every view and decision in order, and a way to wait for delayed saves.
  server.events = events
  server.idle = () => pendingSaves === 0 ? Promise.resolve() : new Promise(resolve => idleWaiters.push(resolve))
  return server
}
