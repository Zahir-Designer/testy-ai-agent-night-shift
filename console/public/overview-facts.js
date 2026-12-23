// The three facts at the top of the Overview, from the newest shift. A number that was not recorded says so.
export const NOT_RECORDED = 'not recorded'

const isNumber = value => typeof value === 'number' && Number.isFinite(value)

function roundsNote(latest) {
  if (!latest) return 'No shift has run yet'
  if (!isNumber(latest.intervalMs)) return 'Round length not recorded'
  return `a new round every ${Math.round(latest.intervalMs / 60_000)} min`
}

function callsValue(tirion) {
  if (!isNumber(tirion?.calls)) return NOT_RECORDED
  return isNumber(tirion.limit) ? `${tirion.calls} of ${tirion.limit}` : String(tirion.calls)
}

function callsNote(latest) {
  if (!latest) return 'No shift has run yet'
  return isNumber(latest.repaired) ? `${latest.repaired} repaired` : 'Repairs not recorded'
}

const costValue = tirion => (isNumber(tirion?.costUsd) ? `$${tirion.costUsd.toFixed(2)}` : NOT_RECORDED)

function costNote(latest) {
  if (!latest) return 'No shift has run yet'
  const tokens = latest.tirion?.inputTokens
  return isNumber(tokens) ? `${tokens.toLocaleString('en-US')} input tokens` : 'Input tokens not recorded'
}

export function factsOf(latest) {
  const tirion = latest?.tirion
  return [
    { label: 'Rounds finished', value: isNumber(latest?.roundsFinished) ? String(latest.roundsFinished) : NOT_RECORDED, note: roundsNote(latest) },
    { label: 'Tirion calls', value: callsValue(tirion), note: callsNote(latest) },
    { label: 'Tirion cost', value: costValue(tirion), note: costNote(latest) }
  ]
}
