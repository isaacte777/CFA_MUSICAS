import { describe, expect, it } from 'vitest';
import { validDM3Command } from '@/lib/dm3-console';
describe('Yamaha DM3 command limits', () => {
  it('has 16 input channels and ST1 only in this adapter', () => {
    expect(validDM3Command({ group: 'InCh', channel: 16, parameter: 'level', value: -1200 })).toBe(true);
    expect(validDM3Command({ group: 'InCh', channel: 17, parameter: 'level', value: -1200 })).toBe(false);
    expect(validDM3Command({ group: 'St', channel: 1, parameter: 'on', value: 1 })).toBe(true);
    expect(validDM3Command({ group: 'St', channel: 2, parameter: 'on', value: 1 })).toBe(false);
  });
  it('allows -infinity and +10 dB, but not higher', () => {
    expect(validDM3Command({ group: 'InCh', channel: 1, parameter: 'level', value: -32768 })).toBe(true);
    expect(validDM3Command({ group: 'InCh', channel: 1, parameter: 'level', value: 1000 })).toBe(true);
    expect(validDM3Command({ group: 'InCh', channel: 1, parameter: 'level', value: 1001 })).toBe(false);
  });
  it('bounds pan to -63 through +63 and on/off to 0 or 1', () => {
    for (const value of [-63, 63]) expect(validDM3Command({ group: 'InCh', channel: 1, parameter: 'pan', value })).toBe(true);
    expect(validDM3Command({ group: 'InCh', channel: 1, parameter: 'pan', value: 64 })).toBe(false);
    expect(validDM3Command({ group: 'InCh', channel: 1, parameter: 'on', value: 2 })).toBe(false);
  });
});