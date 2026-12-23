import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { drawing, skyline } from './picture.js'

// picture.js builds elements through dom.js, which needs `document`; a tiny stand-in keeps the structure visible.
function fakeElement(tag) {
  return {
    tag,
    attributes: {},
    children: [],
    className: '',
    setAttribute(name, value) { this.attributes[name] = value },
    addEventListener() {},
    append(...items) { this.children.push(...items) }
  }
}
globalThis.document = { createElement: fakeElement }

test('a picture is one image with its words, and two hidden layers of text drawn grey first', () => {
  const picture = drawing({ alt: 'A large tick.', grey: 'GREY', accent: 'ACCENT' })
  assert.equal(picture.tag, 'div')
  assert.equal(picture.className, 'art')
  assert.equal(picture.attributes.role, 'img')
  assert.equal(picture.attributes['aria-label'], 'A large tick.')
  assert.deepEqual(picture.children.map(layer => layer.children[0]), ['GREY', 'ACCENT'])
  for (const layer of picture.children) {
    assert.equal(layer.tag, 'pre')
    assert.equal(layer.attributes['aria-hidden'], 'true')
  }
})

test('the solid picture only adds a class', () => {
  assert.equal(drawing({ alt: 'x', grey: '', accent: '' }, true).className, 'art solid')
})

test('text that looks like markup stays text', () => {
  const picture = drawing({ alt: 'a <b>b</b>', grey: '<script>x</script>', accent: '&amp;' })
  assert.equal(picture.attributes['aria-label'], 'a <b>b</b>')
  assert.equal(picture.children[0].children[0], '<script>x</script>')
  assert.equal(picture.children[1].children[0], '&amp;')
})

test('every picture in pictures.json has words and both layers', async () => {
  const pictures = JSON.parse(await readFile(new URL('./pictures.json', import.meta.url), 'utf8'))
  assert.ok(Object.keys(pictures).length >= 6)
  for (const [name, picture] of Object.entries(pictures)) {
    assert.ok(picture.alt.length > 10, `${name} has words`)
    assert.ok(picture.grey.length > 0 && picture.accent.length > 0, `${name} has two layers`)
  }
})

test('the skyline is the same every time and fits its size', () => {
  const first = skyline()
  assert.equal(first, skyline())
  const lines = first.split('\n')
  assert.ok(lines.length <= 13)
  assert.ok(lines.every(line => line.length <= 74))
  assert.match(first, /^[ .+:=\n]+$/)
  assert.notEqual(first, skyline({ seed: 8 }))
  assert.equal(first, first.trimEnd())
})
