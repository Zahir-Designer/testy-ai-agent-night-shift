// The line that says when a shift started. The folder name stays on it, small and in the mono font, so a developer
// can find the files; the heading above it carries the friendly name from the server (`shiftTitle`).
import { h } from './dom.js'
import { dateTime } from './format.js'

export const startedLine = ({ startedAt, id }) => h('span', { class: 'started' }, `Started ${dateTime(startedAt)} \u00b7 `, h('code', null, id))
