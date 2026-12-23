// The protections every request passes: loopback Host, same-origin JSON for writes, and strict response headers.
// The expected host comes from the socket the request arrived on, so a request that names another host is refused.

export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.name = 'HttpError'
    this.status = status
  }
}

const MAX_BODY_BYTES = 8192
const CONTENT_SECURITY_POLICY = "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"

const DEFAULT_PORT = 4180

export const expectedHost = request => `127.0.0.1:${request.socket?.localPort ?? DEFAULT_PORT}`

export const hostAllowed = (request, host = expectedHost(request)) => request.headers.host === host

// People type localhost. It is the same computer, so a page opened that way is sent on to the loopback address, whose
// host name is the only one the console answers. Only the console's own port counts; anything else stays refused.
export const viaLocalhost = request => request.headers.host === `localhost:${request.socket?.localPort ?? DEFAULT_PORT}`

// Screens live after `#`, which never reaches the server, so the redirect needs nothing from the request: only a GET for
// the home page is sent on, to one fixed address. The raw target is compared as written, never parsed, so `//host`,
// `/\host` and their encoded forms are plain unknown paths.
const HOME_PATHS = new Set(['/', '/index.html'])

export const isHomePage = request => request.method === 'GET' && HOME_PATHS.has(String(request.url).split('?')[0])

export const homeAddress = request => `http://${expectedHost(request)}/`

export function sendRedirect(response, location) {
  response.writeHead(302, { Location: location, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Content-Length': 0 })
  response.end()
}

export function allowedWrite(request, host = expectedHost(request)) {
  const { headers } = request
  return headers.host === host && headers.origin === `http://${host}` && headers['content-type'] === 'application/json' &&
    (!headers['sec-fetch-site'] || headers['sec-fetch-site'] === 'same-origin')
}

// `contentType` is the whole header value, so binary files can go out without a charset. Only a page with a policy of
// its own (the shared report) names another `policy`; everything else gets the console's.
export function sendBytes(response, status, bytes, contentType, policy = CONTENT_SECURITY_POLICY) {
  response.writeHead(status, {
    'Content-Type': contentType, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': policy
  })
  response.end(bytes)
}

export function sendResponse(response, status, value, type = 'application/json') {
  sendBytes(response, status, type === 'application/json' ? JSON.stringify(value) : value, `${type}; charset=utf-8`)
}

// The body must be a small JSON object. Anything else is refused before any code looks at it.
export async function readJsonBody(request) {
  let raw = ''
  for await (const chunk of request) {
    raw += chunk
    if (raw.length > MAX_BODY_BYTES) throw new HttpError(413, 'That request is too large.')
  }
  let body
  try {
    body = JSON.parse(raw || '{}')
  } catch {
    throw new HttpError(400, 'The request was not valid JSON.')
  }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'The request must be a JSON object.')
  return body
}

// Refuses any field the screen does not send, so a forged request cannot switch on something the person never saw.
export function onlyFields(body, allowed) {
  const unknown = Object.keys(body).filter(name => !allowed.includes(name))
  if (unknown.length > 0) throw new HttpError(400, `TESTY does not accept the setting "${unknown[0]}".`)
  return body
}
