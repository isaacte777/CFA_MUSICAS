import { describe, expect, it } from 'vitest';
import { recordView, shouldShow, viewCount, type Announcement } from '@/lib/announcements';

const base: Announcement = { id: 'a', title: 't', body: 'b', display_mode: 'once', max_views: 3, active: true, updated_at: '1' };
const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };

describe('announcement display rules', () => {
  it('once: shows on first visit only', () => {
    const s = store();
    expect(shouldShow(base, viewCount(s, base))).toBe(true);
    recordView(s, base);
    expect(shouldShow(base, viewCount(s, base))).toBe(false);
  });
  it('times: shows exactly max_views visits', () => {
    const a = { ...base, display_mode: 'times' as const, max_views: 2 };
    expect(shouldShow(a, 1)).toBe(true);
    expect(shouldShow(a, 2)).toBe(false);
  });
  it('always: shows every visit', () => {
    expect(shouldShow({ ...base, display_mode: 'always' }, 999)).toBe(true);
  });
  it('inactive never shows', () => {
    expect(shouldShow({ ...base, active: false }, 0)).toBe(false);
  });
  it('editing an announcement resets its count', () => {
    const s = store(); recordView(s, base);
    expect(viewCount(s, { ...base, updated_at: '2' })).toBe(0);
  });
});
