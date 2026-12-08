import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { servicesOptions } from '@/lib/services-query';

const capacitor = JSON.parse(readFileSync(resolve(process.cwd(), 'capacitor.config.json'), 'utf8')) as {
  appId: string;
  webDir: string;
  server: { url: string; cleartext: boolean };
};
const packageJson = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8')) as {
  scripts: Record<string, string>;
  dependencies: Record<string, string>;
};

describe('Native app synchronization', () => {
  it('opens the same published website on iPhone and Android', () => {
    expect(capacitor.appId).toBe('com.cfamusicas.app');
    expect(capacitor.server.url).toBe('https://cfa-musicas.pages.dev/');
    expect(capacitor.server.cleartext).toBe(false);
    expect(capacitor.webDir).toBe('gh-pages-dist');
  });

  it('prepares iOS from the exact web build used by Android', () => {
    expect(packageJson.dependencies['@capacitor/ios']).toBe('^9.0.0');
    expect(packageJson.scripts['build:ios']).toBe('npm run build:pages && npx cap sync ios');
    expect(packageJson.scripts['sync:apps']).toBe('npm run build:pages && npx cap sync android && npx cap sync ios');
  });
});

describe('Shared service-list synchronization', () => {
  it('checks the same shared lists every fifteen seconds', () => {
    const options = servicesOptions(2026);
    expect(options.queryKey).toEqual(['services', 2026]);
    expect(options.refetchInterval).toBe(15_000);
  });

  it('keeps administrator schedule data in a separate cache from public data', () => {
    expect(servicesOptions(2026, null, true).queryKey).toEqual(['services', 2026, 'admin']);
    expect(servicesOptions(2026, 'church-id', true).queryKey).toEqual(['services', 'church-id', 2026, 'admin']);
  });

  it('refreshes shared lists when returning to the app or reconnecting', () => {
    const options = servicesOptions(2026);
    expect(options.refetchOnWindowFocus).toBe(true);
    expect(options.refetchOnReconnect).toBe(true);
  });
});
