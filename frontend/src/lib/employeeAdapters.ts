/** Maps Prisma/API enums to UI labels used by Badge and copy. */

export function formatTimeHm(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** 12-hour clock with AM/PM, e.g. `12:32 PM` (locale-aware). */
export function formatTime12h(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

/**
 * Worked duration for attendance rows: derived from clock-in/out so it matches the stamps.
 * Shows total minutes only.
 */
export function formatWorkedFromClocks(
  clockIn: string | null | undefined,
  clockOut: string | null | undefined,
  hoursFallback?: number | null
): string {
  if (clockIn && clockOut) {
    const a = new Date(clockIn).getTime();
    const b = new Date(clockOut).getTime();
    if (!Number.isNaN(a) && !Number.isNaN(b) && b >= a) {
      const ms = b - a;
      const totalMins = Math.round(ms / 60000);
      return `${totalMins} min`;
    }
  }
  if (hoursFallback != null && Number.isFinite(hoursFallback)) {
    const mins = Math.round(hoursFallback * 60);
    return `${mins} min`;
  }
  return '—';
}

export function formatShortDate(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  let d: Date;
  if (typeof iso === 'string') {
    // Plain "YYYY-MM-DD" and Prisma @db.Date ("YYYY-MM-DDT00:00:00.000Z") must be treated
    // as calendar dates, not UTC moments — strip the time and parse as local midnight.
    const m = iso.match(/^(\d{4}-\d{2}-\d{2})(T00:00:00|$)/);
    d = m ? new Date(`${m[1]}T00:00:00`) : new Date(iso);
  } else {
    d = iso;
  }
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatYmd(iso: string | Date): string {
  let d: Date;
  if (typeof iso === 'string') {
    const m = iso.match(/^(\d{4}-\d{2}-\d{2})(T00:00:00|$)/);
    d = m ? new Date(`${m[1]}T00:00:00`) : new Date(iso);
  } else {
    d = iso;
  }
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function attendanceRecordDayKey(record: {
  date?: string | Date | null;
  clockIn?: string | null;
  clockOut?: string | null;
}): string {
  const source = record.clockIn ?? record.clockOut ?? record.date;
  return source ? formatYmd(source) : '';
}

export function attendanceDisplayDate(record: {
  date?: string | Date | null;
  clockIn?: string | null;
  clockOut?: string | null;
}): string {
  const source = record.clockIn ?? record.clockOut ?? record.date;
  return formatShortDate(source);
}

export function attendanceStatusLabel(api: string): 'Present' | 'Absent' | 'Late' | 'Half Day' {
  switch (api) {
    case 'PRESENT':
      return 'Present';
    case 'ABSENT':
      return 'Absent';
    case 'LATE':
      return 'Late';
    case 'HALF_DAY':
      return 'Half Day';
    default:
      return 'Absent';
  }
}

export function leaveTypeLabel(api: string): string {
  const map: Record<string, string> = {
    ANNUAL_LEAVE: 'Annual Leave',
    SICK_LEAVE: 'Sick Leave',
    PERSONAL_LEAVE: 'Personal Leave',
    MATERNITY_PATERNITY: 'Maternity/Paternity',
  };
  return map[api] ?? api;
}

export function leaveTypeApiFromLabel(label: string): string {
  const map: Record<string, string> = {
    'Annual Leave': 'ANNUAL_LEAVE',
    'Sick Leave': 'SICK_LEAVE',
    'Personal Leave': 'PERSONAL_LEAVE',
    'Maternity/Paternity': 'MATERNITY_PATERNITY',
  };
  return map[label] ?? 'ANNUAL_LEAVE';
}

export function leaveStatusLabel(api: string): 'Approved' | 'Pending' | 'Rejected' {
  switch (api) {
    case 'APPROVED':
      return 'Approved';
    case 'REJECTED':
      return 'Rejected';
    default:
      return 'Pending';
  }
}

export function docCategoryLabel(api: string): string {
  const map: Record<string, string> = {
    CONTRACTS: 'Contracts',
    TAX_FORMS: 'Tax Forms',
    IDENTITY: 'Identity',
    LEGAL: 'Legal',
    REVIEWS: 'Reviews',
    POLICIES: 'Policies',
  };
  return map[api] ?? api;
}

export function employeeStatusLabel(api: string): 'Active' | 'Inactive' | 'On Leave' {
  switch (api) {
    case 'ACTIVE':
      return 'Active';
    case 'INACTIVE':
      return 'Inactive';
    case 'ON_LEAVE':
      return 'On Leave';
    default:
      return 'Active';
  }
}

export function payrollStatusLabel(api: string): 'Processed' | 'Pending' | 'Failed' {
  switch (api) {
    case 'PROCESSED':
      return 'Processed';
    case 'FAILED':
      return 'Failed';
    default:
      return 'Pending';
  }
}

/** 12-hour clock with seconds and AM/PM, e.g. `09:04:32 AM`. */
export function formatTimeFull(timestamp: string | Date): string {
  const d = typeof timestamp === 'string' ? new Date(timestamp) : timestamp;
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

/** Converts decimal hours to Xh Ym Zs, e.g. `7h 32m 14s`. */
export function formatDurationHMS(hours: number): string {
  const totalSeconds = Math.max(0, Math.round(hours * 3600));
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return `${h}h ${m}m ${s}s`;
}
