// Screens that need the overview (limits, presets, what is busy) draw once it has loaded, then stay as they are,
// so nothing a person is typing is ever drawn over. A failed first load is shown as the real error and tried again.
import { showLoadError } from './dom.js'
import { watchOverview } from './feed.js'
import { createScope } from './scope.js'

// `build(data, scope)` draws the screen and adds what it starts to the scope. Returns the function that leaves the screen.
export function whenOverviewLoads(root, build) {
  const scope = createScope()
  let drawn = false
  scope.add(watchOverview((data, error) => {
    if (drawn) return
    if (!data) return showLoadError(root, error)
    drawn = true
    build(data, scope)
  }))
  return scope.clear
}
