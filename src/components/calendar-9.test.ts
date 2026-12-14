import { describe, it, expect } from 'vitest';
import {
  formatDisplayDate,
  formatYMDDate,
  normalizeYMDString,
  parseYMDDate,
} from './calendar-9';

describe('calendar-9 date parsing & formatting (timezone-safe)', () => {
  it('parses YYYY-MM-DD strings into exact local calendar dates without day shift', () => {
    const parsed = parseYMDDate('2024-03-15');
    expect(parsed).toBeDefined();
    expect(parsed!.getFullYear()).toBe(2024);
    expect(parsed!.getMonth()).toBe(2); // March is 0-indexed 2
    expect(parsed!.getDate()).toBe(15);
    expect(formatYMDDate(parsed)).toBe('2024-03-15');
    expect(formatDisplayDate(parsed)).toBe('15 Mar 2024');
  });

  it('normalizes ISO timestamps and DD-MM-YYYY inputs cleanly without resetting to today', () => {
    expect(normalizeYMDString('2023-11-04T00:00:00.000Z')).toBe('2023-11-04');
    expect(normalizeYMDString('2021-01-09T18:30:00Z')).toBe('2021-01-09');
    expect(normalizeYMDString('14-11-2025')).toBe('2025-11-14');
    expect(normalizeYMDString('05/06/2027')).toBe('2027-06-05');
  });

  it('rejects impossible calendar dates instead of overflowing to the next month', () => {
    expect(parseYMDDate('2025-02-31')).toBeUndefined();
    expect(parseYMDDate('2025-13-01')).toBeUndefined();
    expect(parseYMDDate('')).toBeUndefined();
    expect(formatDisplayDate('')).toBe('Select Date');
  });

  it('supports historical dates back to 1970 and future dates (e.g. FD maturity) accurately', () => {
    const past = parseYMDDate('1998-07-22');
    const future = parseYMDDate('2045-12-31');
    expect(formatYMDDate(past)).toBe('1998-07-22');
    expect(formatYMDDate(future)).toBe('2045-12-31');
    expect(past! < future!).toBe(true);
  });
});
