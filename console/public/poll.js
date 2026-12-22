// Loads data, draws it, and (while `keepGoing` says so) loads it again. Returns a function that stops it.
// A page drawn again keeps keyboard focus on the same element id, so a person using the keyboard is not thrown out.

function drawKeepingFocus(render, data, error) {
  const focusedId = document.activeElement?.id
  render(data, error)
  if (focusedId) document.getElementById(focusedId)?.focus()
}

export function poll({ load, render, keepGoing = () => false, intervalMs = 2000 }) {
  let stopped = false
  let timer = null
  let previous = null
  const tick = async () => {
    try {
      const data = await load()
      if (stopped) return
      const text = JSON.stringify(data)
      if (text !== previous) drawKeepingFocus(render, data, null)
      previous = text
      if (keepGoing(data)) timer = setTimeout(tick, intervalMs)
    } catch (error) {
      if (stopped) return
      previous = null
      drawKeepingFocus(render, null, error)
      timer = setTimeout(tick, intervalMs * 2)
    }
  }
  tick()
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}
