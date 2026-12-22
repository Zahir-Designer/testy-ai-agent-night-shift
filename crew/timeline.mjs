// Honest time accounting. A session is one process run; its end is the moment it stopped cleanly or,
// when it was killed, its last heartbeat. The gap between sessions is downtime and is never work.

export function formatDuration(ms) {
  const seconds = Math.max(0, Math.round(ms / 1000))
  const [hours, minutes, rest] = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, '0')}m`
  return minutes > 0 ? `${minutes}m ${String(rest).padStart(2, '0')}s` : `${rest}s`
}

// The one session without an end is the running process.
const durationOf = (session, now) => Math.max(0, (session.endedAt ? Date.parse(session.endedAt) : now) - Date.parse(session.startedAt))

export function activeMs(state, now = Date.now()) {
  return state.sessions.reduce((total, session) => total + durationOf(session, now), 0)
}

// Every closed session whose process vanished, with the downtime until the next session began.
export function interruptions(state) {
  return state.sessions.flatMap((session, index) => {
    if (session.endReason !== 'interrupted') return []
    const next = state.sessions[index + 1]
    return [{ stoppedAt: session.endedAt, resumedAt: next?.startedAt ?? null, downtimeMs: next ? Date.parse(next.startedAt) - Date.parse(session.endedAt) : null }]
  })
}

export function summarizeTime(state, now = Date.now()) {
  const first = state.sessions[0]
  const downtime = interruptions(state).reduce((total, item) => total + (item.downtimeMs ?? 0), 0)
  return {
    wallMs: first ? now - Date.parse(first.startedAt) : 0,
    activeMs: activeMs(state, now),
    longestMs: Math.max(0, ...state.sessions.map(session => durationOf(session, now))),
    downtimeMs: downtime,
    sessions: state.sessions.length,
    interruptions: interruptions(state)
  }
}
