// Reads the sentences the crew already wrote in morning-report.md, so the screen and the report never disagree.

// `## Heading` blocks as `{ heading: [lines] }`.
export function sectionsOf(markdown) {
  const sections = {}
  let current = null
  for (const line of markdown.split('\n')) {
    const heading = /^## (.+)$/.exec(line)
    if (heading) {
      current = heading[1]
      sections[current] = []
    } else if (current) sections[current].push(line)
  }
  return sections
}

const NUMBERED = /^\d+\. (.+)$/
const BULLET = /^- (.+)$/

export const numberedItems = lines => lines.map(line => NUMBERED.exec(line)?.[1]).filter(Boolean)
export const bulletItems = lines => lines.map(line => BULLET.exec(line)?.[1]).filter(Boolean)

// "What needs you" lines start with the test file's name, so each one can be matched to its test.
export function needsByFile(lines, files) {
  const needs = {}
  for (const text of numberedItems(lines)) {
    const file = files.find(name => text.startsWith(`${name}:`))
    if (file) needs[file] = text.slice(file.length + 1).trim()
  }
  return needs
}

// Everything in a numbered "What needs you" list that is not about one test file (for example a general warning).
export function generalNeeds(lines, files) {
  return numberedItems(lines).filter(text => !files.some(name => text.startsWith(`${name}:`)))
}
