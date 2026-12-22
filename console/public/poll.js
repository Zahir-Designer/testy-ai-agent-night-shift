// Loads data, draws it, and (while `keepGoing` says so) loads it again. Returns a function that stops it.
// A page drawn again keeps keyboard focus on the same element id, so a person using the keyboard is not thrown out.
// A failed load is drawn as the real error and tried again later. A screen that cannot draw is reported in the
// browser's console and the polling carries on, so no failure ever ends as an unhandled promise.

function drawKeepingFocus(render, data, error) {
  const focusedId = document.activeElement?.id
  render(data, error)
  if (focusedId) document.getElementById(focusedId)?.focus()
}

export function poll({ load, render, keepGoing = () => false, intervalMs = 2000 }) {
  let stopped = false
  let timer = null
  let previous = null

  const later = ms => {
    timer = setTimeout(run, ms)
  }
  const showData = data => {
    const text = JSON.stringify(data)
    if (keepGoing(data)) later(intervalMs)
    if (text !== previous) drawKeepingFocus(render, data, null)
    previous = text
  }
  const showFailure = error => {
    previous = null
    later(intervalMs * 2)
    drawKeepingFocus(render, null, error)
  }
  const attempt = async () => {
    let data
    try {
      data = await load()
    } catch (error) {
      if (!stopped) showFailure(error)
      return
    }
    if (!stopped) showData(data)
  }
  function run() {
    attempt().catch(error => console.error('TESTY could not draw this screen:', error))
  }

  run()
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}
