// Causes combine and change over time (rule book section 12). When a later round reaches a
// different cause for the same test file, the change is recorded with the finding and shown in the report.

// `previous` and `current` are findings with a `cause` and a `round`; null when nothing changed.
export function causeChange(previous, current) {
  if (!previous?.cause || !current?.cause || previous.cause === current.cause) return null
  return { fromRound: previous.round, from: previous.cause, to: current.cause }
}

export function describeCauseChange(change, round) {
  return `Round ${round} reached a different cause than round ${change.fromRound}: it changed from ${change.from} to ${change.to}.`
}
