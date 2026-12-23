// The one request for a star: a line at the end of a finished result, never a pop-up and never before a result exists.
import { h } from './dom.js'
import { starLink } from './links.js'

export const STAR_LINE = 'Found this useful? A star helps other people find TESTY.'

export const starLineWanted = ({ finished = false, hasResult = false }) => finished === true && hasResult === true

export const starLine = () => h('div', { class: 'thanks' }, h('span', null, STAR_LINE), starLink())
