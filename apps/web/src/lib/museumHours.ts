/**
 * Single source of truth for Grand Egyptian Museum operating hours in the web client.
 * Published schedule: daily 08:30–19:00, extended to 21:00 on Wednesday & Saturday,
 * with last ticket entry 1 hour before closing.
 */

export const MUSEUM_HOURS = {
  openHour: 8,
  openMinute: 30,
  openMinutes: 8 * 60 + 30, // 08:30
  standardCloseHour: 19,
  standardCloseMinute: 0,
  standardCloseMinutes: 19 * 60, // 19:00
  extendedCloseHour: 21,
  extendedCloseMinute: 0,
  extendedCloseMinutes: 21 * 60, // 21:00 (Wed & Sat)
  extendedDays: [3, 6] as readonly number[], // 3 = Wednesday, 6 = Saturday
  lastEntryOffsetMinutes: 60,
  summaryEn:
    'Open daily 08:30–19:00 (Wed & Sat until 21:00); last entry 1 hour before closing.',
  summaryAr:
    'مفتوح يومياً 08:30–19:00 (الأربعاء والسبت حتى 21:00)؛ آخر دخول قبل الإغلاق بساعة.',
} as const;

export function getClosingMinutesForDay(dayOfWeek?: number): number {
  const day = dayOfWeek ?? new Date().getDay();
  return MUSEUM_HOURS.extendedDays.includes(day)
    ? MUSEUM_HOURS.extendedCloseMinutes
    : MUSEUM_HOURS.standardCloseMinutes;
}

export function formatMinutesAsClock(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hh = Math.floor(normalized / 60);
  const mm = normalized % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
