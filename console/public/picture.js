// Pictures made of typed characters. The grey layer is drawn first and the accent layer over it; the words in `alt`
// describe the picture once, and the characters themselves are hidden from screen readers.
import { api } from './api.js'
import { h } from './dom.js'

// A small seeded random generator, so a picture is the same on every visit.
function seeded(seed) {
  let state = seed
  return () => {
    state = (state * 16807) % 2147483647
    return state / 2147483647
  }
}

function buildingHeights(random, width, height) {
  const heights = []
  while (heights.length < width) {
    const span = 3 + Math.floor(random() * 7)
    const rise = (heights.length / width) ** 1.5 * height * (0.55 + random() * 0.6)
    const top = Math.min(height, Math.max(1, Math.round(rise)))
    for (let step = 0; step < span && heights.length < width; step++) heights.push(top)
  }
  return heights
}

function wall(random) {
  if (random() < 0.3) return '+'
  return random() < 0.5 ? ':' : '='
}

// The skyline behind the page titles: columns of buildings, rows drawn from the top down.
export function skyline({ width = 74, height = 13, seed = 7 } = {}) {
  const random = seeded(seed)
  const heights = buildingHeights(random, width, height)
  const rows = []
  for (let row = height; row > 0; row--) {
    let line = ''
    for (const top of heights) {
      if (top < row) line += ' '
      else line += top === row ? '.' : wall(random)
    }
    rows.push(line)
  }
  return rows.join('\n').trimEnd()
}

// One picture from pictures.json: { alt, grey, accent }. The text is added as text, never as markup.
export function drawing(picture, solid = false) {
  return h('div', { class: solid ? 'art solid' : 'art', role: 'img', 'aria-label': picture.alt },
    h('pre', { 'aria-hidden': 'true' }, picture.grey),
    h('pre', { 'aria-hidden': 'true' }, picture.accent))
}

let pictures = null

// The pictures are loaded once. A failed load is forgotten, so the next screen asks again.
export function loadPictures() {
  pictures ??= api('/pictures.json').catch(error => {
    pictures = null
    throw error
  })
  return pictures
}
