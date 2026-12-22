import { createExpenseServer } from './server.mjs'

const port = Number(process.env.PORT ?? '4173')
// Optional save latency, for example TESTY_DEMO_LATENCY_MS=60-420. Unset keeps the original behavior.
const [minMs, maxMs] = (process.env.TESTY_DEMO_LATENCY_MS ?? '').split('-').map(Number)
const server = createExpenseServer({
  brokenReject: process.env.TESTY_DEMO_BROKEN_REJECT === '1',
  latency: maxMs >= minMs ? { minMs, maxMs, seed: Number(process.env.TESTY_DEMO_LATENCY_SEED ?? '1') } : null,
})

server.listen(port, '127.0.0.1', () => {
  console.log(`Expense demo running at http://127.0.0.1:${server.address().port}`)
})
