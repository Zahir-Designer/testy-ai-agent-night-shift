// A scope collects the things a screen starts (watchers, polls) so that leaving the screen, or drawing it again,
// stops them all.
export function createScope() {
  let stops = []
  return {
    add(stop) {
      stops.push(stop)
      return stop
    },
    clear() {
      const all = stops
      stops = []
      for (const stop of all) stop()
    }
  }
}
