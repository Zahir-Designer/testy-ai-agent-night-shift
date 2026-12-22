import { describeChecks, runChecks } from './check.mjs'

const { text, ok } = describeChecks(await runChecks())
console.log(text)
process.exitCode = ok ? 0 : 1
