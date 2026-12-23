// Phosphor icons drawn as CSS masks from icons/<name>.svg, so they take the colour of the text around them.
// The address is set through the style object, which the content policy allows (an inline style attribute is not).
export function setIcon(element, name) {
  element.style.setProperty('--i', `url(/icons/${name}.svg)`)
}

export function icon(name) {
  const element = document.createElement('i')
  element.className = 'i'
  element.setAttribute('aria-hidden', 'true')
  setIcon(element, name)
  return element
}
