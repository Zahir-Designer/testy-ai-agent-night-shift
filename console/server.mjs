// The TESTY console: a loopback-only web server for one person on this computer.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join, resolve } from 'node:path'
import { HtmlPage, createApi } from './api.mjs'
import { listenOnPort, readPort } from './port.mjs'
import { HttpError, allowedWrite, expectedHost, homeAddress, hostAllowed, isHomePage, readJsonBody, sendBytes, sendRedirect, sendResponse, viaLocalhost } from './guard.mjs'

export { allowedWrite } from './guard.mjs'

const PUBLIC_DIR = fileURLToPath(new URL('./public/', import.meta.url))
// The whole Content-Type value. Text says its charset; fonts and pictures are bytes and do not.
const TYPES = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  json: 'application/json; charset=utf-8',
  svg: 'image/svg+xml; charset=utf-8',
  png: 'image/png',
  woff2: 'font/woff2'
}
// Lower-case words, dashes and one extension: no dots, so no way out of the public folder.
const STATIC_PATH = /^\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.(?:html|css|js|json|svg|png|woff2)$/
// A folder that happens to be named like a file is not a file.
const NOT_A_FILE = new Set(['ENOENT', 'EISDIR', 'ENOTDIR'])

async function serveStatic(response, pathname, publicDir) {
  const name = pathname === '/' ? 'index.html' : pathname.slice(1)
  if (!STATIC_PATH.test(`/${name}`)) throw new HttpError(404, 'Not found.')
  const path = resolve(publicDir, name)
  if (!path.startsWith(publicDir)) throw new HttpError(404, 'Not found.')
  let bytes
  try {
    bytes = await readFile(path)
  } catch (error) {
    if (NOT_A_FILE.has(error.code)) throw new HttpError(404, 'Not found.')
    throw error
  }
  sendBytes(response, 200, bytes, TYPES[name.split('.').pop()])
}

// JSON, except for the one page that comes with a content policy of its own.
function sendResult(response, result) {
  if (result instanceof HtmlPage) return sendBytes(response, 200, result.html, 'text/html; charset=utf-8', result.policy)
  sendResponse(response, 200, result)
}

const refuseHost = request => new HttpError(403, `Use the loopback address ${expectedHost(request)}.`)

async function route({ api, publicDir }, request, response) {
  const localhost = viaLocalhost(request)
  if (!localhost && !hostAllowed(request)) throw refuseHost(request)
  if (localhost) {
    // The redirect is one fixed address from the socket's own port: nothing in the request can steer it elsewhere.
    if (!isHomePage(request)) throw refuseHost(request)
    return sendRedirect(response, homeAddress(request))
  }
  const { pathname, searchParams } = new URL(request.url, `http://${request.headers.host}`)
  const isApi = pathname.startsWith('/api/')
  if (request.method === 'GET' && !isApi) return serveStatic(response, pathname, publicDir)
  if (!isApi) throw new HttpError(404, 'Not found.')
  if (request.method === 'GET') return sendResult(response, await api.handle('GET', pathname, {}, Object.fromEntries(searchParams)))
  if (request.method !== 'POST') throw new HttpError(405, 'Method not allowed.')
  if (!allowedWrite(request)) throw new HttpError(403, 'Same-origin JSON requests only.')
  sendResponse(response, 200, await api.handle('POST', pathname, await readJsonBody(request)))
}

// `publicDir` is where the screens live; only tests give another one.
export function createConsoleServer({ publicDir = PUBLIC_DIR, ...options } = {}) {
  const api = createApi(options)
  const site = { api, publicDir: join(resolve(publicDir), '/') }
  const server = createServer(async (request, response) => {
    try {
      await route(site, request, response)
    } catch (error) {
      const known = error instanceof HttpError
      if (!known) console.error('Console error:', error)
      sendResponse(response, known ? error.status : 500, { error: known ? error.message : 'Something went wrong inside TESTY. The terminal has the details.' })
    }
  })
  server.api = api
  return server
}

// A problem starting the console is one plain sentence and a non-zero exit, never a stack trace.
async function startFromCommandLine() {
  const port = readPort()
  const server = createConsoleServer({ runsDir: join(fileURLToPath(new URL('..', import.meta.url)), 'runs') })
  await listenOnPort(server, port)
  console.log(`TESTY console: http://127.0.0.1:${port}/`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    await startFromCommandLine()
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
