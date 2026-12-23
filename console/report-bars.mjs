// The bars: one for each real run, in the order they happened. A failure is tall and orange, a pass is short and green,
// so the picture also works without colour. Before and after use the same scale. With many runs, neighbours are grouped.
export const MOST_BARS = 240
const WIDTH = 1000

// How many runs one bar stands for, so that neither strip needs more than MOST_BARS bars.
export const groupSize = (...totals) => Math.max(1, Math.ceil(Math.max(0, ...totals) / MOST_BARS))

// runs: [{ ok }] in order. A group fails when any run in it failed.
export function grouped(runs, size) {
  const bars = []
  for (let start = 0; start < runs.length; start += size) bars.push({ ok: runs.slice(start, start + size).every(run => run.ok) })
  return bars
}

// `scaleBars` is the number of bars of the longer strip, so both strips draw a bar with the same width and distance.
export function barsSvg(runs, { size, scaleBars, label }) {
  const pitch = WIDTH / Math.max(1, scaleBars)
  const barWidth = Math.max(1, pitch * 0.62).toFixed(2)
  const rects = grouped(runs, size).map((bar, index) => {
    const x = (index * pitch).toFixed(2)
    return bar.ok ? `<rect class="p" x="${x}" y="30" width="${barWidth}" height="10" rx="1"/>` : `<rect class="f" x="${x}" y="4" width="${barWidth}" height="36" rx="1"/>`
  })
  return `<svg class="bars" viewBox="0 0 ${WIDTH} 40" preserveAspectRatio="none" role="img" aria-label="${label}">${rects.join('')}</svg>`
}

// The proof runs were counted, but their order was not recorded: the passes are drawn first.
export const countedRuns = (passed, total) => Array.from({ length: total }, (_, index) => ({ ok: index < passed }))
