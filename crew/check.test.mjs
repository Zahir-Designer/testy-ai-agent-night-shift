import test from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describeChecks, runChecks } from './check.mjs'

const SECRETS = { SONAR_TOKEN: 'sonar-secret-value-123', GH_TOKEN: 'gh-secret-value-456' }

function inTemp(body) {
  const dir = mkdtempSync(join(tmpdir(), 'testy-check-'))
  const program = join(dir, 'tirion')
  writeFileSync(program, '#!/bin/sh\n')
  chmodSync(program, 0o755)
  const missing = join(dir, 'missing')
  try {
    return body({ program, missing })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const sonar = status => async () => ({ ok: status === 200, status, json: async () => ({ projectStatus: { status: 'OK' } }) })
const byName = results => Object.fromEntries(results.map(item => [item.name, item]))

test('everything is ready: each tool is reported ready, and no secret is shown', () => inTemp(async ({ program }) => {
  const env = { TESTY_TIRION_BIN: program, SONAR_PROJECT_KEY: 'team_testy', TESTY_GITHUB_REPO: 'acme/expenses', ...SECRETS }
  const results = await runChecks({ env, fetchImpl: sonar(200), chromePaths: [program], signedIn: async () => true })
  assert.deepEqual(results.map(item => [item.name, item.ready]), [['Node', true], ['Chrome', true], ['Tirion', true], ['GitHub', true], ['SonarQube', true]])
  const { text, ok } = describeChecks(results)
  assert.equal(ok, true)
  for (const secret of Object.values(SECRETS)) assert.equal(text.includes(secret), false)
}))

test('each missing piece gets one clear step, and secrets still stay out of the text', () => inTemp(async ({ missing }) => {
  const results = byName(await runChecks({
    env: { TESTY_TIRION_BIN: missing, SONAR_PROJECT_KEY: 'team_testy', TESTY_GITHUB_REPO: 'acme/expenses', ...SECRETS },
    fetchImpl: sonar(401), nodeVersion: '20.1.0', chromePaths: [missing], signedIn: async () => false
  }))
  assert.match(results.Node.message, /Step: install Node\.js 22\.18\.0 or later \(this is v20\.1\.0\)/)
  assert.match(results.Chrome.message, /Step: install Google Chrome/)
  assert.match(results.Tirion.message, /Step: TESTY_TIRION_BIN points to a file that is missing/)
  assert.match(results.GitHub.message, /Step: run `gh auth login`/)
  assert.match(results.SonarQube.message, /Step: SONAR_TOKEN is missing or wrong/)
  const { text, ok } = describeChecks(Object.values(results))
  assert.equal(ok, false)
  assert.match(text, /4 things to do before a shift can run: Node, Chrome, Tirion, SonarQube\./)
  for (const secret of Object.values(SECRETS)) assert.equal(text.includes(secret), false)
}))

test('nothing configured: pull requests are optional, so only the other settings block a shift', async () => {
  const results = byName(await runChecks({ env: {}, fetchImpl: sonar(200), chromePaths: [] }))
  assert.equal(results.Tirion.message, 'Step: set TESTY_TIRION_BIN in .env to the full path of the Tirion program.')
  assert.equal(results.SonarQube.message, 'Step: set SONAR_PROJECT_KEY (and SONAR_TOKEN for a private project) in .env.')
  assert.equal(results.GitHub.optional, true)
  assert.match(results.GitHub.message, /pull requests are off \(TESTY_GITHUB_REPO is not set\)/)
  assert.match(describeChecks(Object.values(results)).text, /3 things to do before a shift can run: Chrome, Tirion, SonarQube\./)
})

test('a bare Tirion name, an unreachable SonarQube and an unusable repository name are explained', async () => {
  const results = byName(await runChecks({
    env: { TESTY_TIRION_BIN: 'tirion', SONAR_PROJECT_KEY: 'k', TESTY_GITHUB_REPO: 'not a repo' },
    fetchImpl: async () => { throw new TypeError('fetch failed') }, chromePaths: []
  }))
  assert.match(results.Tirion.message, /full path of the Tirion program, not a bare name/)
  assert.match(results.SonarQube.message, /could not be reached \(TypeError\)/)
  assert.match(results.GitHub.message, /TESTY_GITHUB_REPO must look like owner\/name/)
})
