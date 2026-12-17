import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useChatPanelMascot } from '@/components/ChatPanelMascot';

type Input = Parameters<typeof useChatPanelMascot>[0];
const user = { role: 'user', content: 'Hola' } as const;
const response = { role: 'assistant', content: '¡Hola! Probá en Sol, con calma.' } as const;

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('chat panel mascot', () => {
  it('greets, listens, thinks, articulates a fresh reply and settles', () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook((props: Input) => useChatPanelMascot(props), {
      initialProps: { open: true, sending: false, draft: '' } as Input,
    });
    expect(result.current.pose).toBe('welcome');
    rerender({ open: true, sending: false, draft: 'Hola' });
    expect(result.current.pose).toBe('listening');
    rerender({ open: true, sending: true, draft: '', latest: user });
    expect(result.current.pose).toBe('thinking');
    rerender({ open: true, sending: false, draft: '', latest: response });
    expect(result.current.pose).toBe('speaking');
    const mouths = new Set<string>();
    for (let i = 0; i < 35; i++) {
      act(() => vi.advanceTimersByTime(65));
      mouths.add(result.current.mouth);
    }
    expect(mouths.has('wide')).toBe(true);
    expect(mouths.has('round')).toBe(true);
    expect(mouths.has('rest')).toBe(true);
    act(() => vi.advanceTimersByTime(4200));
    expect(result.current.pose).toBe('idle');
    rerender({ open: false, sending: false, draft: '', latest: response });
    rerender({ open: true, sending: false, draft: '', latest: response });
    expect(result.current.pose).toBe('welcome');
  });

  it('does not animate a restored reply, an error or a reply arriving in a closed panel', () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook((props: Input) => useChatPanelMascot(props), {
      initialProps: { open: false, sending: false, draft: '', latest: response } as Input,
    });
    rerender({ open: true, sending: false, draft: '', latest: response });
    expect(result.current.pose).toBe('welcome');
    act(() => vi.advanceTimersByTime(1100));
    rerender({ open: true, sending: true, draft: '', latest: user });
    rerender({ open: true, sending: false, draft: '', latest: user });
    expect(result.current.pose).toBe('idle');
    rerender({ open: false, sending: true, draft: '', latest: user });
    rerender({ open: false, sending: false, draft: '', latest: response });
    rerender({ open: true, sending: false, draft: '', latest: response });
    expect(result.current.pose).toBe('welcome');
  });

  it('keeps the mouth at rest with reduced motion', () => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { result, rerender } = renderHook((props: Input) => useChatPanelMascot(props), {
      initialProps: { open: true, sending: true, draft: '', latest: user } as Input,
    });
    rerender({ open: true, sending: false, draft: '', latest: response });
    act(() => vi.advanceTimersByTime(700));
    expect(result.current.pose).toBe('speaking');
    expect(result.current.mouth).toBe('rest');
  });
});
