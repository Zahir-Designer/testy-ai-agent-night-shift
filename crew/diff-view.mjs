// Shows a unified diff as the code before and the code after, for the morning report.
const MAX_LINES = 40

function hunkLines(diff) {
  const lines = diff.split('\n')
  const first = lines.findIndex(line => line.startsWith('@@'))
  return first === -1 ? [] : lines.slice(first).filter(line => !line.startsWith('\\'))
}

function clip(lines) {
  return lines.length > MAX_LINES ? [...lines.slice(0, MAX_LINES), `... (${lines.length - MAX_LINES} more lines in the diff)`] : lines
}

// Context lines appear on both sides; "-" lines only before; "+" lines only after.
export function beforeAfter(diff) {
  const before = []
  const after = []
  for (const line of hunkLines(diff)) {
    if (line.startsWith('@@') || line.startsWith('diff --git')) continue
    if (line.startsWith('-')) before.push(line.slice(1))
    else if (line.startsWith('+')) after.push(line.slice(1))
    else if (line.startsWith(' ')) {
      before.push(line.slice(1))
      after.push(line.slice(1))
    }
  }
  return { before: clip(before), after: clip(after) }
}

export function codeBlock(lines) {
  return ['```js', ...lines, '```']
}
