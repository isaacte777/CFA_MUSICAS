import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DigitalConsole } from '@/components/DigitalConsole';
class TestSocket {
  static OPEN = 1;
  static instances: TestSocket[] = [];
  readyState = 1;
  writes: Record<string, unknown>[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() { TestSocket.instances.push(this); }
  send(raw: string) { this.writes.push(JSON.parse(raw) as Record<string, unknown>); }
  receive(value: unknown) { this.onmessage?.({ data: JSON.stringify(value) }); }
  close() { this.readyState = 3; this.onclose?.(); }
}
beforeEach(() => {
  TestSocket.instances = [];
  vi.stubGlobal('WebSocket', TestSocket);
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it('pairs without writes, requires explicit arming, reflects transmitted commands and disconnects for rehearsal', async () => {
  render(<DigitalConsole />);
  fireEvent.click(screen.getByRole('button', { name: 'Conexión de consola' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Dirección del puente DM3' }), { target: { value: 'ws://localhost:8787' } });
  fireEvent.change(screen.getByLabelText('Código de emparejamiento DM3'), { target: { value: 'test-dm3-pairing-token-123456' } });
  fireEvent.click(screen.getByRole('button', { name: 'Conectar puente' }));
  const socket = TestSocket.instances[0]; if (!socket) throw new Error('No connection opened');
  act(() => { socket.onopen?.(); socket.receive({ type: 'status', dm3Configured: true, dm3Host: '192.168.1.100', dm3LastCommands: [] }); });
  expect(socket.writes).toHaveLength(1);
  expect(socket.writes[0]?.['type']).toBe('auth');
  expect(screen.getByRole('button', { name: 'Silenciar CH 01' })).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Habilitar envío de cambios a la DM3' }));
  expect(socket.writes).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Silenciar CH 01' }));
  expect(socket.writes[1]).toMatchObject({ type: 'dm3:set', group: 'InCh', channel: 1, parameter: 'on', value: 0 });
  const id = socket.writes[1]?.['id'];
  act(() => { socket.receive({ type: 'dm3:ack', id }); socket.receive({ type: 'dm3:sent', command: { group: 'InCh', channel: 1, parameter: 'on', value: 0 } }); });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Silenciar CH 01' })).toHaveAttribute('aria-pressed', 'true'));
  fireEvent.click(screen.getByRole('button', { name: 'Activar CH 01' }));
  expect(socket.writes[2]).toMatchObject({ parameter: 'on', value: 1 });
  act(() => { socket.receive({ type: 'dm3:ack', id: socket.writes[2]?.['id'] }); socket.receive({ type: 'dm3:sent', command: { group: 'InCh', channel: 1, parameter: 'level', value: -1200 } }); });
  fireEvent.keyDown(screen.getByRole('slider', { name: 'Nivel CH 01' }), { key: 'ArrowUp' });
  expect(socket.writes[3]).toMatchObject({ type: 'dm3:set', parameter: 'level', value: -1100 });
  act(() => socket.receive({ type: 'dm3:ack', id: socket.writes[3]?.['id'] }));
  fireEvent.click(screen.getByRole('button', { name: 'Pan' }));
  fireEvent.keyDown(screen.getByRole('slider', { name: 'Pan CH 01' }), { key: 'ArrowUp' });
  expect(socket.writes[4]).toMatchObject({ type: 'dm3:set', parameter: 'pan', value: 1 });
  fireEvent.click(screen.getByRole('button', { name: 'Ensayar mezcla' }));
  expect(socket.readyState).toBe(3);
  fireEvent.click(screen.getByRole('button', { name: 'Silenciar Drums' }));
  fireEvent.keyDown(screen.getByRole('slider', { name: 'Pan Drums' }), { key: 'ArrowUp' });
  expect(socket.writes).toHaveLength(5);
});