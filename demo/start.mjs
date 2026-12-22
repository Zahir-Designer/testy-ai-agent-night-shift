import { createExpenseServer } from './server.mjs'

const port = Number(process.env.PORT ?? '4173')
const server = createExpenseServer({
  brokenReject: process.env.TESTY_DEMO_BROKEN_REJECT === '1',
})

server.listen(port, '127.0.0.1', () => {
  console.log(`Expense demo running at http://127.0.0.1:${server.address().port}`)
})
