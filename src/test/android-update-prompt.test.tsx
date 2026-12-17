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

const release102 = {
  tag_name: 'android-v1.0.2', draft: false, prerelease: false,
  html_url: 'https://github.com/isaacte777/CFA_MUSICAS/releases/tag/android-v1.0.2',
  assets: [{ name: 'cfa-musicas-android.apk' }],
};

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
  const read = vi.fn().mockImplementation(async (resource: string) => {
    if (resource.endsWith('/android-release.json')) return new Response(null, { status: 404 });
    return Response.json(now === 100_000 ? [] : [release102]);
  });
  vi.stubGlobal('fetch', read);

  render(<AndroidUpdatePrompt />);
  await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
  await act(async () => {});
  expect(screen.queryByRole('alertdialog')).toBeNull();
  now += 31_000;
  await act(async () => resume?.());
  await screen.findByText(/La versión 1.0.2 está lista/);
  fireEvent.click(screen.getByRole('button', { name: 'Descargar actualización' }));
  expect(native.open).toHaveBeenCalledWith({ url });
});


it('shows the signed update from CFA Músicas even when the GitHub API is unavailable', async () => {
  native.getInfo.mockResolvedValue({ version: '1.0.1' });
  native.addListener.mockResolvedValue({ remove: vi.fn().mockResolvedValue(undefined) });
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async (resource: string) =>
    resource.endsWith('/android-release.json')
      ? Response.json(release102)
      : new Response(null, { status: 403 }),
  ));
  render(<AndroidUpdatePrompt />);
  expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
  expect(screen.getByText(/La versión 1.0.2 está lista/)).toBeInTheDocument();
});

it('does not offer the same version to an already updated app', async () => {
  native.getInfo.mockResolvedValue({ version: '1.0.2' });
  native.addListener.mockResolvedValue({ remove: vi.fn().mockResolvedValue(undefined) });
  const read = vi.fn().mockImplementation(async (resource: string) =>
    Response.json(resource.endsWith('/android-release.json') ? release102 : [release102]),
  );
  vi.stubGlobal('fetch', read);
  render(<AndroidUpdatePrompt />);
  await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
  await act(async () => {});
  expect(screen.queryByRole('alertdialog')).toBeNull();
});
