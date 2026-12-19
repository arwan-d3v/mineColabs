const DEFAULT_SITE_TIMEZONE = 'Asia/Makassar';

export function getSiteTimezone(): string {
  return process.env.SITE_TIMEZONE?.trim() || DEFAULT_SITE_TIMEZONE;
}

export interface SiteDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hour: number; // 0-23
  minute: number; // 0-59
  second: number; // 0-59
}

export function getSiteDateParts(date: Date, timeZone = getSiteTimezone()): SiteDateParts {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const map: Record<string, number> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== 'literal') {
      map[part.type] = Number.parseInt(part.value, 10);
    }
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour,
    minute: map.minute,
    second: map.second,
  };
}

export function toSiteDateKey(date: Date, timeZone = getSiteTimezone()): string {
  const { year, month, day } = getSiteDateParts(date, timeZone);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function toSiteMidnightUtc(
  input?: Date | string,
  timeZone = getSiteTimezone(),
): Date {
  if (typeof input === 'string') {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.trim());
    if (match) {
      return new Date(
        Date.UTC(
          Number.parseInt(match[1], 10),
          Number.parseInt(match[2], 10) - 1,
          Number.parseInt(match[3], 10),
        ),
      );
    }
    const parsed = new Date(input);
    const { year, month, day } = getSiteDateParts(parsed, timeZone);
    return new Date(Date.UTC(year, month - 1, day));
  }
  const target = input ?? new Date();
  const { year, month, day } = getSiteDateParts(target, timeZone);
  return new Date(Date.UTC(year, month - 1, day));
}

export function formatSiteHhMm(date: Date, timeZone = getSiteTimezone()): string {
  const { hour, minute } = getSiteDateParts(date, timeZone);
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/**
 * Returns the UTC timestamp corresponding to a wall-clock HH:mm time on the given
 * calendar date (year/month/day read from workDate's UTC date parts) in `timeZone`.
 */
export function siteLocalTimeToUtc(
  workDate: Date,
  hhmm: string,
  timeZone = getSiteTimezone(),
): Date {
  const [hRaw, mRaw] = hhmm.split(':');
  const h = Number.parseInt(hRaw ?? '0', 10) || 0;
  const m = Number.parseInt(mRaw ?? '0', 10) || 0;
  const y = workDate.getUTCFullYear();
  const mo = workDate.getUTCMonth();
  const d = workDate.getUTCDate();

  // Approximate UTC moment assuming UTC+0, then adjust by the timezone's offset at that moment.
  const guessUtcMs = Date.UTC(y, mo, d, h, m, 0, 0);
  const parts = getSiteDateParts(new Date(guessUtcMs), timeZone);
  const asUtcMs = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
    0,
  );
  const offsetMs = asUtcMs - guessUtcMs;
  return new Date(guessUtcMs - offsetMs);
}
