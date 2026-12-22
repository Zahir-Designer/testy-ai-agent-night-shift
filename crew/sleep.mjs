// Waits `ms`, or less when `signal` is aborted: a stop request must never be held up by a wait.
export function sleep(ms, signal) {
  return new Promise(resolve => {
    const timer = setTimeout(done, ms)
    function done() {
      clearTimeout(timer)
      signal?.removeEventListener('abort', done)
      resolve()
    }
    signal?.addEventListener('abort', done, { once: true })
  })
}
