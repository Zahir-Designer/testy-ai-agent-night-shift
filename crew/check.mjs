// `npm run check`: is this computer ready for a shift? Each tool is reported as ready, or with the one step that is
// needed. Nothing here prints a secret: a token is only ever sent as a header, never shown.
import { accessSync, constants, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createGh, githubSettings } from './github.mjs'
import { getJson, sonarConnection } from './sonar-http.mjs'
import { checkTirionSignIn } from './tirion-sign-in.mjs'
import { tirionSettings } from './tirion.mjs'

const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url))
const MIN_NODE = /^>=(\d+)\.(\d+)\.(\d+)$/

const ready = (name, message, extra) => ({ name, ready: true, message, ...extra })
const needs = (name, step, extra) => ({ name, ready: false, message: `Step: ${step}`, ...extra })

const parts = version => version.split('.').map(Number)
const atLeast = (version, minimum) => {
  const [have, need] = [parts(version), minimum]
  const at = have.findIndex((number, index) => number !== need[index])
  return at === -1 || have[at] > need[at]
}

function nodeCheck(nodeVersion) {
  const required = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8')).engines.node
  const minimum = MIN_NODE.exec(required)?.slice(1).map(Number)
  if (!minimum) return ready('Node', `v${nodeVersion}`)
  return atLeast(nodeVersion, minimum) ? ready('Node', `v${nodeVersion}`) : needs('Node', `install Node.js ${minimum.join('.')} or later (this is v${nodeVersion}).`)
}

export function chromeCandidates(platform, env) {
  if (platform === 'darwin') return ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', join(homedir(), 'Applications/Google Chrome.app/Contents/MacOS/Google Chrome')]
  if (platform === 'win32') return ['LOCALAPPDATA', 'PROGRAMFILES', 'PROGRAMFILES(X86)'].filter(name => env[name]).map(name => join(env[name], 'Google/Chrome/Application/chrome.exe'))
  return ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable']
}

const isExecutable = path => {
  try {
    accessSync(path, constants.X_OK)
    return statSync(path).isFile()
  } catch {
    return false
  }
}

function chromeCheck(platform, env, candidates) {
  const found = (candidates ?? chromeCandidates(platform, env)).find(isExecutable)
  return found ? ready('Chrome', 'installed') : needs('Chrome', 'install Google Chrome (https://www.google.com/chrome/); the tests use the installed Chrome.')
}

// Finding the program is not enough: an expired model sign-in only shows when Tirion is really asked something.
async function tirionCheck(env, tirionSignIn) {
  const bin = env.TESTY_TIRION_BIN
  if (!bin) return needs('Tirion', 'set TESTY_TIRION_BIN in .env to the full path of the Tirion program.')
  if (!isAbsolute(bin)) return needs('Tirion', 'TESTY_TIRION_BIN must be the full path of the Tirion program, not a bare name.')
  if (!isExecutable(bin)) return needs('Tirion', 'TESTY_TIRION_BIN points to a file that is missing or not executable; check the path.')
  const answer = await tirionSignIn(tirionSettings(env))
  return answer.answering ? ready('Tirion', `found, ${answer.message}`) : needs('Tirion', answer.step)
}

async function githubCheck(env, signedIn) {
  const optional = { optional: true }
  const settings = githubSettings(env)
  if (!settings.enabled) return needs('GitHub', `pull requests are off (${settings.reason}). To turn them on, set TESTY_GITHUB_REPO=owner/name in .env, run \`gh auth login\`, and start the shift with --publish.`, optional)
  try {
    return (await signedIn(settings)) ? ready('GitHub', `ready to open draft pull requests in ${settings.repo} (start the shift with --publish)`, optional) : needs('GitHub', 'run `gh auth login`, then check again.', optional)
  } catch (error) {
    return needs('GitHub', `${error.message}`, optional)
  }
}

const STATUS_STEPS = {
  401: 'SONAR_TOKEN is missing or wrong; create a token in SonarQube Cloud and set SONAR_TOKEN in .env.',
  403: 'SONAR_TOKEN is not allowed to read this project; use a token of a member of the organization.',
  404: 'SonarQube does not know this project; check SONAR_PROJECT_KEY in .env.'
}

async function sonarCheck(env, fetchImpl) {
  const connection = sonarConnection(env, fetchImpl)
  if (!connection) return needs('SonarQube', 'set SONAR_PROJECT_KEY (and SONAR_TOKEN for a private project) in .env.')
  try {
    await getJson(fetchImpl, `${connection.host}/api/qualitygates/project_status?projectKey=${connection.key}`, connection.headers)
    return ready('SonarQube', `the project can be read at ${connection.host}`)
  } catch (error) {
    const status = /HTTP (\d+)/.exec(error.message)?.[1]
    return needs('SonarQube', STATUS_STEPS[status] ?? `${connection.host} could not be reached (${error.name}); check your connection and SONAR_HOST_URL.`)
  }
}

const gh = settings => createGh({ repoRoot: REPO_ROOT, settings }).isSignedIn()

const askTirion = settings => checkTirionSignIn({ settings })

// Never throws for a missing tool: that is what the report is for.
export async function runChecks({ env = process.env, fetchImpl = fetch, nodeVersion = process.versions.node, platform = process.platform, chromePaths, signedIn = gh, tirionSignIn = askTirion } = {}) {
  return [nodeCheck(nodeVersion), chromeCheck(platform, env, chromePaths), await tirionCheck(env, tirionSignIn), await githubCheck(env, signedIn), await sonarCheck(env, fetchImpl)]
}

export function describeChecks(results) {
  const lines = results.map(item => `${item.name.padEnd(10)} ${item.ready ? 'ready' : 'NOT READY'}${item.optional ? ' (optional)' : ''}  ${item.message}`)
  const blocking = results.filter(item => !item.ready && !item.optional)
  const summary = blocking.length === 0 ? 'Everything needed for a shift is ready.' : `${blocking.length} thing${blocking.length === 1 ? '' : 's'} to do before a shift can run: ${blocking.map(item => item.name).join(', ')}.`
  return { text: [...lines, '', summary].join('\n'), ok: blocking.length === 0 }
}
