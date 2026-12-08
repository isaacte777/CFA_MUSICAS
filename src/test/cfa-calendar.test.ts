import { describe, expect, it } from 'vitest';
import { dateKey, weekendDays, exampleServices, isInCurrentOrFutureMonth, serviceSongs } from '@/lib/cfa-data';
describe('Imported calendar behavior', () => {
  it('preserves all nine November 2026 weekend dates', () => {
    expect(weekendDays(2026,10).map(dateKey)).toEqual(['2026-11-01','2026-11-07','2026-11-08','2026-11-14','2026-11-15','2026-11-21','2026-11-22','2026-11-28','2026-11-29']);
  });
  it('preserves the included sample services and November 22 song assignments', () => {
    expect(Object.keys(exampleServices)).toHaveLength(8);
    expect(serviceSongs(exampleServices['2026-11-22'])).toHaveLength(7);
    expect(serviceSongs(exampleServices['2026-11-22'])[0]).toEqual({name:'Júbilo',source:'MSM',lead:'',note:''});
  });
  it('only includes sample services from the current month onward', () => {
    const currentDate = new Date(2026, 11, 8);
    expect(isInCurrentOrFutureMonth('2026-11-22', currentDate)).toBe(false);
    expect(isInCurrentOrFutureMonth('2026-12-06', currentDate)).toBe(true);
    expect(isInCurrentOrFutureMonth('2027-01-03', currentDate)).toBe(true);
  });
  it('keeps missing services empty instead of creating a record during viewing', () => {
    expect(serviceSongs(exampleServices['2026-11-01'])).toEqual([]);
    expect(exampleServices['2026-11-01']).toBeUndefined();
  });
});
