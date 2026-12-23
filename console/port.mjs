// Which port the console listens on, and what to say when it cannot have it.
export const DEFAULT_PORT = 4180
const LOWEST_PORT = 1024
const HIGHEST_PORT = 65_535
const WHOLE_NUMBER = /^[0-9]{1,5}$/

// TESTY_PORT, or the usual port when it is not set. Anything but a whole number in range is refused, never rounded.
export function readPort(env = process.env) {
  const text = env.TESTY_PORT
  if (text === undefined || text === '') return DEFAULT_PORT
  const port = WHOLE_NUMBER.test(text) ? Number(text) : Number.NaN
  if (!(port >= LOWEST_PORT && port <= HIGHEST_PORT)) throw new Error(`TESTY_PORT must be a whole number from ${LOWEST_PORT} to ${HIGHEST_PORT}.`)
  return port
}

export const portInUseMessage = port => `Port ${port} is already in use, so close the program that uses it or start TESTY on another port, for example TESTY_PORT=${port === HIGHEST_PORT ? LOWEST_PORT : port + 1} npm start.`

// Listens on the loopback address only. A busy port is turned into one sentence a person can act on.
export function listenOnPort(server, port, host = '127.0.0.1') {
  return new Promise((done, fail) => {
    server.once('error', error => fail(error.code === 'EADDRINUSE' ? new Error(portInUseMessage(port)) : error))
    server.listen(port, host, done)
  })
}
