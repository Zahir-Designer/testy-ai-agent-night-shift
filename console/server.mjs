// The TESTY console: a loopback-only web server for one person on this computer.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join, resolve } from 'node:path'
import { createApi } from './api.mjs'
import { HttpError, allowedWrite, expectedHost, hostAllowed, readJsonBody, sendRedirect, sendResponse, viaLocalhost } from './guard.mjs'

export { allowedWrite } from './guard.mjs'

export const PORT = 4180
const PUBLIC_DIR = fileURLToPath(new URL('./public/', import.meta.url))
const TYPES = { html: 'text/html', css: 'text/css', js: 'text/javascript' }
// Lower-case words, dashes and one extension: no dots, so no way out of the public folder.
const STATIC_PATH = /^\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.(?:html|css|js)$/

async function serveStatic(response, pathname) {
  const name = pathname === '/' ? 'index.html' : pathname.slice(1)
  if (!STATIC_PATH.test(`/${name}`)) throw new HttpError(404, 'Not found.')
  const path = resolve(PUBLIC_DIR, name)
  if (!path.startsWith(PUBLIC_DIR)) throw new HttpError(404, 'Not found.')
  let text
  try {
    text = await readFile(path, 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') throw new HttpError(404, 'Not found.')
    throw error
  }
  sendResponse(response, 200, text, TYPES[name.split('.').pop()])
}

const refuseHost = request => new HttpError(403, `Use the loopback address ${expectedHost(request)}.`)

async function route(api, request, response) {
  const localhost = viaLocalhost(request)
  if (!localhost && !hostAllowed(request)) throw refuseHost(request)
  const { pathname, search } = new URL(request.url, `http://${request.headers.host}`)
  const isApi = pathname.startsWith('/api/')
  if (localhost) {
    // The redirect is built from the socket's own address and port, so no header can steer it elsewhere.
    if (request.method !== 'GET' || isApi) throw refuseHost(request)
    return sendRedirect(response, `http://${expectedHost(request)}${pathname}${search}`)
  }
  if (request.method === 'GET' && !isApi) return serveStatic(response, pathname)
  if (!isApi) throw new HttpError(404, 'Not found.')
  if (request.method === 'GET') return sendResponse(response, 200, await api.handle('GET', pathname))
  if (request.method !== 'POST') throw new HttpError(405, 'Method not allowed.')
  if (!allowedWrite(request)) throw new HttpError(403, 'Same-origin JSON requests only.')
  sendResponse(response, 200, await api.handle('POST', pathname, await readJsonBody(request)))
}

export function createConsoleServer(options = {}) {
  const api = createApi(options)
  const server = createServer(async (request, response) => {
    try {
      await route(api, request, response)
    } catch (error) {
      const known = error instanceof HttpError
      if (!known) console.error('Console error:', error)
      sendResponse(response, known ? error.status : 500, { error: known ? error.message : 'Something went wrong inside TESTY. The terminal has the details.' })
    }
  })
  server.api = api
  return server
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = createConsoleServer({ runsDir: join(fileURLToPath(new URL('..', import.meta.url)), 'runs') })
  await new Promise((done, fail) => {
    server.once('error', fail)
    server.listen(PORT, '127.0.0.1', done)
  })
  console.log(`TESTY console: http://127.0.0.1:${PORT}/`)
}
