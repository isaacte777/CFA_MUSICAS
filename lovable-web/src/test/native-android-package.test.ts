import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const nativePackage = JSON.parse(readFileSync('native-source/package.json', 'utf8')) as {
  dependencies: Record<string, string>;
};
const lock = JSON.parse(readFileSync('native-source/package-lock.json', 'utf8')) as {
  packages: Record<string, { version?: string }>;
};

describe('Independent Android wrapper dependencies', () => {
  it('locks CLI, runtime and Android adapter to the same version', () => {
    for (const name of ['@capacitor/core', '@capacitor/cli', '@capacitor/android']) {
      expect(nativePackage.dependencies[name]).toBe('9.0.0');
      expect(lock.packages[`node_modules/${name}`]?.version).toBe('9.0.0');
    }
  });
});