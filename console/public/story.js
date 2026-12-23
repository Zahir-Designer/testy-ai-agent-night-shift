// A story: three parts one below another, each in its own closed box. The number and label sit above the title and the
// small picture beside it. The pictures are loaded once; a story with no picture still reads in full.
import { h } from './dom.js'
import { icon } from './icons.js'
import { drawing, loadPictures } from './picture.js'

const two = number => String(number).padStart(2, '0')

function tale(part, index, count, spot) {
  return h('article', { class: 'tale' },
    h('div', null,
      h('p', { class: 'mark' }, '[ ', h('b', null, two(index + 1)), ` / ${two(count)} ] `, h('span', null, part.label)),
      h('h2', null, part.title),
      h('p', { class: 'say' }, part.text),
      h('ul', null, part.points.map(point => h('li', null, icon('check'), point)))),
    spot)
}

export function storyBand(parts) {
  const spots = parts.map(() => h('div', { class: 'spot' }))
  const band = h('section', { class: 'band tales' }, parts.map((part, index) => tale(part, index, parts.length, spots[index])))
  loadPictures().then(
    pictures => parts.forEach((part, index) => {
      if (pictures[part.picture]) spots[index].replaceChildren(drawing(pictures[part.picture], part.solid === true))
    }),
    () => band.classList.add('no-art')
  )
  return band
}
