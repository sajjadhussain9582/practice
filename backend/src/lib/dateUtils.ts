export function yearToDate(year: string): Date {
  if (!/^\d{4}$/.test(year)) throw new Error(`Invalid year: ${year}`);
  return new Date(`${year}-01-01T00:00:00.000Z`);
}
