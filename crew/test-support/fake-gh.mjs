#!/usr/bin/env node
// A stand-in for the `gh` program, used only by the crew's own tests. It keeps its pull requests in gh-state.json
// and logs every call to gh.log, both next to this file, and it knows no way to merge: any other command fails.
// While a file named die-after-create sits next to this one, `pr create` saves the pull request, removes the file and
// dies without printing the address: a pull request that exists although nobody heard about it.
import { appendFileSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const home = dirname(process.argv[1])
const stateFile = join(home, 'gh-state.json')
const state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : { pullRequests: [] }
const args = process.argv.slice(2)
appendFileSync(join(home, 'gh.log'), `${JSON.stringify(args)}\n`)

const value = name => args[args.indexOf(name) + 1]
const save = () => writeFileSync(stateFile, JSON.stringify(state, null, 2))
const fail = message => {
  console.error(`fake gh: ${message}`)
  process.exit(1)
}

if (args[0] === 'pr' && args[1] === 'list') {
  const found = state.pullRequests.filter(pull => pull.head === value('--head')).map(({ number, url, state: status, isDraft }) => ({ number, url, state: status, isDraft }))
  console.log(JSON.stringify(found))
} else if (args[0] === 'pr' && args[1] === 'create') {
  if (!args.includes('--draft')) fail('a pull request must be opened as a draft')
  if (value('--base') === value('--head')) fail('the head and the base are the same branch')
  const number = state.pullRequests.length + 1
  const url = `https://github.com/${value('--repo')}/pull/${number}`
  state.pullRequests.push({ number, url, state: 'OPEN', isDraft: true, head: value('--head'), base: value('--base'), title: value('--title'), body: readFileSync(value('--body-file'), 'utf8') })
  save()
  const dieMarker = join(home, 'die-after-create')
  if (existsSync(dieMarker)) {
    rmSync(dieMarker)
    fail('connection lost after the pull request was created')
  }
  console.log(url)
} else if (args[0] === 'pr' && args[1] === 'edit') {
  const pull = state.pullRequests.find(item => item.number === Number(args[2]))
  if (!pull) fail('no such pull request')
  pull.body = readFileSync(value('--body-file'), 'utf8')
  save()
} else {
  fail(`unsupported command: ${args.slice(0, 2).join(' ')}`)
}
