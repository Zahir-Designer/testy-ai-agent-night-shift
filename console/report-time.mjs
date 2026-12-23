// Times on the report page are shown in the time zone of the computer, and the zone is named.
const MISSING = 'not recorded'

function zoneOrDefault(timeZone) {
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone }).resolvedOptions().timeZone
  } catch {
    return new Intl.DateTimeFormat('en-GB').resolvedOptions().timeZone
  }
}

export function createClock(timeZone) {
  const zone = zoneOrDefault(timeZone)
  const formatted = (iso, options, locale = 'en-GB') => {
    const date = new Date(iso ?? Number.NaN)
    return Number.isNaN(date.getTime()) ? null : new Intl.DateTimeFormat(locale, { timeZone: zone, ...options }).format(date)
  }
  return {
    zone,
    time: iso => formatted(iso, { hour: 'numeric', minute: '2-digit', hour12: true }, 'en-US')?.replace(/\s?(AM|PM)$/, (_, half) => ` ${half.toLowerCase()}`) ?? MISSING,
    longDate: iso => formatted(iso, { day: 'numeric', month: 'long', year: 'numeric' }) ?? MISSING,
    shortDate: iso => formatted(iso, { day: 'numeric', month: 'short' }) ?? MISSING,
    dayKey: iso => formatted(iso, { year: 'numeric', month: '2-digit', day: '2-digit' }),
    zoneName: iso => {
      const date = new Date(iso ?? Date.now())
      const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone, timeZoneName: 'long' }).formatToParts(Number.isNaN(date.getTime()) ? new Date() : date)
      return parts.find(part => part.type === 'timeZoneName')?.value ?? zone
    }
  }
}
