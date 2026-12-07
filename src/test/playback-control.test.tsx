import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlaybackControl } from '@/components/PlaybackControl';
const mocks = vi.hoisted(() => ({ sendTrigger: vi.fn(), sendMidi: vi.fn(), connect: vi.fn(), disconnect: vi.fn() }));
vi.mock('@/hooks/use-playback-bridge', () => ({ usePlaybackBridge: () => ({ status: 'connected', midiReady: true, midiPortName: 'Session 1', lastMessage: '', lastSent: null, ...mocks }) }));
describe('Playback MIDI mapping', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); vi.clearAllMocks(); });
  afterEach(cleanup);
  it('sends the edited note and velocity from the panel rather than bridge defaults', () => {
    render(<PlaybackControl />);
    fireEvent.click(screen.getByRole('button', { name: 'Mapeo MIDI' }));
    fireEvent.change(screen.getByLabelText('Nº Nota (0-127)'), { target: { value: '65' } });
    fireEvent.change(screen.getByLabelText('Velocidad (0-127)'), { target: { value: '91' } });
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(mocks.sendTrigger).toHaveBeenCalledWith('play', { channel: 0, kind: 'note', number: 65, velocity: 91 });
  });
  it('displays channel 16 and sends wire channel 15', () => {
    render(<PlaybackControl />);
    fireEvent.click(screen.getByRole('button', { name: 'Mapeo MIDI' }));
    fireEvent.change(screen.getByLabelText('Canal (1-16)'), { target: { value: '16' } });
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(mocks.sendTrigger.mock.calls[0]?.[1].channel).toBe(15);
  });
  it('sends configured CC value, not a fixed velocity', () => {
    render(<PlaybackControl />);
    fireEvent.click(screen.getByRole('button', { name: 'Mapeo MIDI' }));
    fireEvent.change(screen.getByLabelText('Tipo'), { target: { value: 'cc' } });
    fireEvent.change(screen.getByLabelText('Nº CC (0-127)'), { target: { value: '7' } });
    fireEvent.change(screen.getByLabelText('Valor CC (0-127)'), { target: { value: '45' } });
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(mocks.sendTrigger).toHaveBeenCalledWith('play', { channel: 0, kind: 'cc', number: 7, velocity: 45 });
  });
  it('restores saved mappings after mount without overwriting them with defaults', () => {
    localStorage.setItem('playback-midi-map', JSON.stringify({ play: { channel: 2, kind: 'cc', number: 10, velocity: 63 } }));
    render(<PlaybackControl />);
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(mocks.sendTrigger).toHaveBeenCalledWith('play', { channel: 2, kind: 'cc', number: 10, velocity: 63 });
    expect(JSON.parse(localStorage.getItem('playback-midi-map') ?? '{}').play.velocity).toBe(63);
  });
  it('hides connection and MIDI configuration from musicians', () => {
    render(<PlaybackControl mode="musician" />);
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Dirección del puente')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Modo prueba' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mapeo MIDI' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Desconectar' })).not.toBeInTheDocument();
  });
  it('reconnects musicians using the administrator configuration in this browser session', async () => {
    localStorage.setItem('playback-bridge-url', 'wss://bridge.example:8787');
    sessionStorage.setItem('playback-bridge-token', 'pairing-token-for-test');
    render(<PlaybackControl mode="musician" />);
    await waitFor(() => expect(mocks.connect).toHaveBeenCalledWith('wss://bridge.example:8787', 'pairing-token-for-test'));
  });
});
