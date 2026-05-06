import { parseISO } from 'date-fns';
import { formatInTimeZone, fromZonedTime, toZonedTime } from 'date-fns-tz';

/**
 * Returns the local-date in the given timezone as "yyyy-MM-dd".
 * Used to key daily attendance records correctly across server/device timezones.
 */
export function logicalDateKey(instant: Date, tz: string): string {
  return formatInTimeZone(instant, tz, 'yyyy-MM-dd');
}

/**
 * Combines a local date string ("yyyy-MM-dd") and a local time ("HH:MM") in the given tz,
 * returning the corresponding UTC instant.
 */
export function combineLocal(dateKey: string, time: string, tz: string): Date {
  return fromZonedTime(`${dateKey}T${time}:00`, tz);
}

/**
 * Hours difference (non-negative).
 */
export function diffHours(a: Date, b: Date): number {
  return Math.max(0, (b.getTime() - a.getTime()) / 3_600_000);
}

/**
 * Start-of-day UTC instant for a given local-date in tz.
 * Used to populate AttendanceRecord.date column.
 */
export function localDayStart(dateKey: string, tz: string): Date {
  return combineLocal(dateKey, '00:00', tz);
}

/** Round to 2 decimals. */
export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Returns the next calendar date string (yyyy-MM-dd) after the given dateKey.
 * Used for cross-midnight shift end detection.
 */
export function nextDateKey(dateKey: string, tz: string): string {
  const d = toZonedTime(parseISO(dateKey), tz);
  d.setDate(d.getDate() + 1);
  return formatInTimeZone(d, tz, 'yyyy-MM-dd');
}

/**
 * Returns the previous calendar date string (yyyy-MM-dd) before the given dateKey.
 * Used for shift-epoch session grouping: a log before today's shift start belongs
 * to yesterday's session (e.g., 2 AM clock-out for a 17:00 shift start).
 */
export function previousDateKey(dateKey: string, tz: string): string {
  const d = toZonedTime(parseISO(dateKey), tz);
  d.setDate(d.getDate() - 1);
  return formatInTimeZone(d, tz, 'yyyy-MM-dd');
}
