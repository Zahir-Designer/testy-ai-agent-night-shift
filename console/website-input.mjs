// What a person may ask TESTY to test: a web address, what to do, and what should appear. Nothing else, and no secrets.
import { InputError } from './input-error.mjs'

export const WEBSITE_LIMITS = { urlChars: 2000, goalChars: 1000, expectedChars: 500 }

const SECRET_ASSIGNMENT = /\b(?:pass(?:word|code|wd)?|pwd|secret|api[ _-]?key|token|credentials?)\s*(?:is|are|=|:)\s*\S+/i
const SECRET_PARAMETER = /pass|pwd|secret|token|key|auth|session|credential/i
const NO_SECRETS = 'Do not type passwords, keys or tokens here. TESTY never stores them, and it cannot sign in for you. Test a page that needs no sign-in.'

function parseAddress(value) {
  if (typeof value !== 'string' || value.trim() === '') throw new InputError('Write the address of the page to test, such as https://example.com/pricing.')
  if (value.trim().length > WEBSITE_LIMITS.urlChars) throw new InputError('That address is too long.')
  let address
  try {
    address = new URL(value.trim())
  } catch {
    throw new InputError('That is not a web address. Write it in full, such as https://example.com/pricing.')
  }
  if (!['http:', 'https:'].includes(address.protocol)) throw new InputError('Only http and https addresses can be tested.')
  if (address.username || address.password) throw new InputError('Do not put a name or password in the address. TESTY never stores them.')
  if ([...address.searchParams.keys()].some(name => SECRET_PARAMETER.test(name))) throw new InputError(`The address carries something that looks like a key or password. ${NO_SECRETS}`)
  return address
}

function parseSentence(value, { name, max }) {
  const text = typeof value === 'string' ? value.replaceAll('\0', '').trim() : ''
  if (text === '') throw new InputError(`Fill in "${name}".`)
  if (text.length > max) throw new InputError(`"${name}" is too long. Keep it under ${max} characters.`)
  if (SECRET_ASSIGNMENT.test(text)) throw new InputError(NO_SECRETS)
  return text
}

// The person must say they may test this site. A box ticked by default would not count, so only `true` passes.
export function parseWebsiteInput(body) {
  const address = parseAddress(body.url)
  const goal = parseSentence(body.goal, { name: 'What should TESTY do', max: WEBSITE_LIMITS.goalChars })
  const expected = parseSentence(body.expected, { name: 'What should appear when it works', max: WEBSITE_LIMITS.expectedChars })
  if (body.confirmed !== true) throw new InputError('Tick the box to confirm that you are allowed to test this site.')
  return { url: address.href, origin: address.origin, goal, expected }
}
