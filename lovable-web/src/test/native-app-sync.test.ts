import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { servicesOptions } from '@/lib/services-query';

const capacitor = JSON.parse(readFileSync(resolve(process.cwd(), 'native-source/capacitor.config.json'), 'utf8')) as {
  appId: string;
  webDir: string;
  server: { url: string; cleartext: boolean };
};

describe('Native wrapper configured for shared publication', () => {
  it('keeps app identity and uses the validated shared HTTPS destination', () => {
    expect(capacitor.appId).toBe('com.cfamusicas.app');
    expect(capacitor.server.url).toBe('https://cfa-music-service-diary.lovable.app/');
    expect(capacitor.server.cleartext).toBe(false);
    expect(capacitor.webDir).toBe('gh-pages-dist');
  });

});

describe('Shared service-list synchronization', () => {
  it('checks the same shared lists every fifteen seconds', () => {
    const options = servicesOptions(2026);
    expect(options.queryKey).toEqual(['services', 2026]);
    expect(options.refetchInterval).toBe(15_000);
  });

  it('refreshes shared lists when returning to the app or reconnecting', () => {
    const options = servicesOptions(2026);
    expect(options.refetchOnWindowFocus).toBe(true);
    expect(options.refetchOnReconnect).toBe(true);
  });
});
