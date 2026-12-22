import { test as base, expect } from '@playwright/test'
import { createExpenseServer } from '../../demo/server.mjs'

export { expect }

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
}

// Environment overrides let the crew replay one test against another app variant or latency seed.
function variantFor(requested) {
  return process.env.TESTY_APP_VARIANT || requested
}

function latencyFor(requested) {
  const seed = Number(process.env.TESTY_LATENCY_SEED ?? '1')
  return requested ? { ...requested, seed } : null
}

export const test = base.extend({
  appVariant: ['normal', { option: true, scope: 'worker' }],
  appLatency: [null, { option: true, scope: 'worker' }],

  // Each worker starts its own app on an ephemeral loopback port, with fresh data.
  app: [async ({ appVariant, appLatency }, use) => {
    const server = createExpenseServer({
      brokenReject: variantFor(appVariant) === 'broken-reject',
      latency: latencyFor(appLatency)
    })
    await listen(server)
    const baseURL = `http://127.0.0.1:${server.address().port}`
    const createClaim = async () => {
      const response = await fetch(`${baseURL}/claims`, { method: 'POST' })
      return (await response.json()).id
    }
    await use({ baseURL, server, createClaim })
    await server.idle()
    await new Promise(resolve => server.close(resolve))
  }, { scope: 'worker' }],

  baseURL: async ({ app }, use) => use(app.baseURL),

  // Every test attaches the app's own record of views and decisions, in order, as evidence.
  evidence: [async ({ app, browser }, use, testInfo) => {
    const first = app.server.events.length
    await use()
    await app.server.idle()
    const events = app.server.events.slice(first)
    await testInfo.attach('app-events', { body: JSON.stringify(events), contentType: 'application/json' })
    await testInfo.attach('browser-version', { body: `${browser.browserType().name()} ${browser.version()}`, contentType: 'text/plain' })
  }, { auto: true }]
})
