export function localDateAfterDays(days: number, today = new Date()): string {
  const date = new Date(today.getTime());
  date.setDate(date.getDate() + days);
  return [
    String(date.getFullYear()).padStart(4, '0'),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

function parseDateOnly(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}

export function labelDate(day: string, month: string, year: string): string | null {
  if (!/^\d{1,2}$/.test(day) || !/^\d{1,2}$/.test(month) || !/^\d{4}$/.test(year)) return null;
  const inputYear = Number(year);
  const gregorianYear = inputYear >= 2400 ? inputYear - 543 : inputYear;
  if (gregorianYear < 1900) return null;
  const value = [String(gregorianYear), month.padStart(2, '0'), day.padStart(2, '0')].join('-');
  return parseDateOnly(value) ? value : null;
}

const thaiDateFormatter = new Intl.DateTimeFormat('th-TH', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
});

export function formatThaiDateOnly(value: string): string {
  const date = parseDateOnly(value);
  return date ? thaiDateFormatter.format(date) : '';
}
