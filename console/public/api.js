// Talks to the console's own JSON API. Every failure becomes an Error whose message a person can read.

export async function api(path, body) {
  const options = body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
  let response
  try {
    response = await fetch(path, options)
  } catch {
    throw new Error('TESTY cannot reach its console. Check that `npm start` is still running in your terminal.')
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error ?? `The console answered with an error (${response.status}).`)
  return data
}
