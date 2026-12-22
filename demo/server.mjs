import { createServer } from 'node:http'

export function createExpenseServer({ brokenReject = false } = {}) {
  const claims = new Map()
  let nextClaimId = 1

  return createServer((request, response) => {
    const { method, url } = request

    if (method === 'GET' && url === '/health') {
      response.writeHead(200).end('OK')
      return
    }

    if (method === 'POST' && url === '/claims') {
      const claim = { id: nextClaimId++, status: 'Pending' }
      claims.set(claim.id, claim)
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
      if (claim.status === 'Pending') {
        if (action === 'approve') {
          claim.status = 'Approved'
        } else if (!brokenReject) {
          claim.status = 'Rejected'
        }
      }
      response.writeHead(303, { Location: `/claims/${claim.id}` }).end()
      return
    }

    if (method === 'GET' && !action) {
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
}
