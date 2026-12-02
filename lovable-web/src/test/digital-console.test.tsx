import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { DigitalConsole } from '@/components/DigitalConsole';
afterEach(cleanup);
beforeAll(() => { vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); });
describe('Isolated console rehearsal', () => {
  it('does not allow changing a disconnected console', () => {
    render(<DigitalConsole />);
    expect(screen.getByRole('button', { name: 'Silenciar Drums' })).toBeDisabled();
    expect(screen.getByRole('slider', { name: 'Nivel Drums' })).toHaveAttribute('data-disabled');
  });
  it('updates rehearsal level with a keyboard and resets on exit', () => {
    render(<DigitalConsole />);
    fireEvent.click(screen.getByRole('button', { name: 'Ensayar mezcla' }));
    const slider = screen.getByRole('slider', { name: 'Nivel Drums' });
    fireEvent.keyDown(slider, { key: 'ArrowUp' });
    expect(slider).toHaveAttribute('aria-valuenow', '-11');
    fireEvent.click(screen.getByRole('button', { name: 'Salir del ensayo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ensayar mezcla' }));
    expect(screen.getByRole('slider', { name: 'Nivel Drums' })).toHaveAttribute('aria-valuenow', '-12');
  });
  it('keeps pan independent from level', () => {
    render(<DigitalConsole />);
    fireEvent.click(screen.getByRole('button', { name: 'Ensayar mezcla' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pan' }));
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Pan Drums' }), { key: 'ArrowUp' });
    expect(screen.getByRole('slider', { name: 'Pan Drums' })).toHaveAttribute('aria-valuenow', '1');
    fireEvent.click(screen.getByRole('button', { name: 'Fader' }));
    expect(screen.getByRole('slider', { name: 'Nivel Drums' })).toHaveAttribute('aria-valuenow', '-12');
  });
});
