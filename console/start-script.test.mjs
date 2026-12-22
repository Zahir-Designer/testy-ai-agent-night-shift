import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const rootScripts = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).scripts
const consoleScripts = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).scripts

test('npm start loads the settings file the same way npm run shift and npm run check do', () => {
  const flag = '--env-file-if-exists=.env'
  assert.ok(rootScripts.shift.includes(flag) && rootScripts.check.includes(flag), 'the reference scripts use the flag')
  assert.ok(rootScripts.start.includes(flag), rootScripts.start)
  assert.match(rootScripts.start, /console\/server\.mjs$/)
})

test('starting from the console folder loads the same settings file from the project folder', () => {
  assert.match(consoleScripts.start, /--env-file-if-exists=\.\.\/\.env server\.mjs$/)
})
