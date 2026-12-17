import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AndroidUpdatePrompt } from '@/components/AndroidUpdatePrompt';

const native = vi.hoisted(() => ({
  getInfo: vi.fn(), addListener: vi.fn(), open: vi.fn(),
}));
vi.mock('@capacitor/app', () => ({ App: native }));
vi.mock('@capacitor/browser', () => ({ Browser: { open: native.open } }));
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'android' } }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it('offers the new signed APK release when the user returns to the installed app', async () => {
  let resume: (() => void) | undefined;
  let now = 100_000;
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  native.getInfo.mockResolvedValue({ version: '1.0.1' });
  native.addListener.mockImplementation(async (_event, callback) => {
    resume = callback;
    return { remove: vi.fn().mockResolvedValue(undefined) };
  });
  native.open.mockResolvedValue(undefined);
  const url = 'https://github.com/isaacte777/CFA_MUSICAS/releases/tag/android-v1.0.2';
  const read = vi.fn().mockResolvedValueOnce(Response.json([])).mockResolvedValueOnce(
    Response.json([{ tag_name: 'android-v1.0.2', draft: false, prerelease: false, html_url: url,
      assets: [{ name: 'cfa-musicas-android.apk' }] }]),
  );
  vi.stubGlobal('fetch', read);

  render(<AndroidUpdatePrompt />);
  await waitFor(() => expect(read).toHaveBeenCalledTimes(1));
  await act(async () => {});
  expect(screen.queryByRole('alertdialog')).toBeNull();
  now += 31_000;
  await act(async () => resume?.());
  await screen.findByText(/La versión 1.0.2 está lista/);
  fireEvent.click(screen.getByRole('button', { name: 'Descargar actualización' }));
  expect(native.open).toHaveBeenCalledWith({ url });
});
