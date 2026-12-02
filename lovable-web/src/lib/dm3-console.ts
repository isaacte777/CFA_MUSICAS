export type DM3Command = { group: 'InCh' | 'St'; channel: number; parameter: 'level' | 'pan' | 'on'; value: number };
export function validDM3Command(value: unknown): value is DM3Command {
  if (!value || typeof value !== 'object') return false;
  const c = value as Partial<DM3Command>;
  if (!['InCh', 'St'].includes(c.group ?? '') || typeof c.channel !== 'number' || !Number.isInteger(c.channel) || c.channel < 1 || c.channel > (c.group === 'InCh' ? 16 : 1) || typeof c.value !== 'number' || !Number.isInteger(c.value)) return false;
  return c.parameter === 'level' ? c.value === -32768 || (c.value >= -13800 && c.value <= 1000) : c.parameter === 'pan' ? c.value >= -63 && c.value <= 63 : c.parameter === 'on' && [0, 1].includes(c.value);
}
export function dm3Key(c: Pick<DM3Command, 'group' | 'channel' | 'parameter'>) { return `${c.group}:${c.channel}:${c.parameter}`; }