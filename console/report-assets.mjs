// What the report page carries inside itself: both fonts as data, the sunrise picture and the few icons it uses.
// Read once from console/public/. The page function takes these as input, so tests can pass small ones.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PUBLIC = fileURLToPath(new URL('./public/', import.meta.url))
const ICONS = ['bug-bold', 'check-bold', 'x-bold', 'question']

// Only a plain run of `<path d="..."/>` is accepted from an icon file.
const PATHS = /^(?:<path d="[0-9A-Za-z.,\- ]+"\/>)+$/

// The logo file is TESTY's own: plain shapes, each with one fixed colour.
const LOGO_SHAPES = /^(?:<path fill="#[0-9A-Fa-f]{3,6}"(?: fill-rule="evenodd")? d="[0-9A-Za-z., -]+"\/>)+$/

// What is between the first `<svg ...>` and the last `</svg>`.
function innerSvg(svg) {
  const open = svg.indexOf('<svg')
  const start = open === -1 ? -1 : svg.indexOf('>', open)
  const end = svg.lastIndexOf('</svg>')
  return start === -1 || end < start ? '' : svg.slice(start + 1, end).trim()
}

function iconPaths(svg) {
  const inner = innerSvg(svg)
  return PATHS.test(inner) ? inner : ''
}

function logoShapes(svg) {
  const inner = innerSvg(svg)
  return LOGO_SHAPES.test(inner) ? inner : ''
}

let saved = null

export function loadReportAssets(dir = PUBLIC) {
  if (dir === PUBLIC && saved) return saved
  const font = name => readFileSync(join(dir, 'fonts', name)).toString('base64')
  const sunrise = JSON.parse(readFileSync(join(dir, 'sunrise.json'), 'utf8'))
  const assets = {
    interFont: font('inter.woff2'),
    monoFont: font('geist-mono.woff2'),
    sunrise: { grey: String(sunrise.grey ?? ''), accent: String(sunrise.accent ?? '') },
    logo: logoShapes(readFileSync(join(dir, 'logos', 'testy-on-light.svg'), 'utf8')),
    icons: Object.fromEntries(ICONS.map(name => [name, iconPaths(readFileSync(join(dir, 'icons', `${name}.svg`), 'utf8'))]))
  }
  if (dir === PUBLIC) saved = assets
  return assets
}
