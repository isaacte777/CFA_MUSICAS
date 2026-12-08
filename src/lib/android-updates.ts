export interface AndroidRelease {
  version: string;
  url: string;
}

export function parseLatestAndroidRelease(payload: unknown): AndroidRelease | null {
  if (!Array.isArray(payload)) {
    throw new Error("Invalid Android releases response");
  }

  const release = payload.find((item) => {
    if (!item || typeof item !== "object") return false;
    const candidate = item as Record<string, unknown>;
    return (
      typeof candidate['tag_name'] === "string" &&
      /^android-v\d+\.\d+\.\d+$/.test(candidate['tag_name'] as string) &&
      candidate['draft'] === false &&
      candidate['prerelease'] === false
    );
  });

  return release ? parseAndroidRelease(release) : null;
}

export function parseAndroidRelease(payload: unknown): AndroidRelease {
  if (!payload || typeof payload !== "object") {
    throw new Error("Invalid Android release response");
  }

  const release = payload as Record<string, unknown>;
  const tagName = typeof release['tag_name'] === 'string' ? release['tag_name'] : '';
  const versionMatch = tagName.match(/^android-v(\d+\.\d+\.\d+)$/);
  const htmlUrl = typeof release['html_url'] === 'string' ? release['html_url'] : '';

  if (
    !versionMatch ||
    release['draft'] !== false ||
    release['prerelease'] !== false ||
    !htmlUrl.startsWith("https://github.com/isaacte777/CFA_MUSICAS/releases/tag/") ||
    !Array.isArray(release['assets']) ||
    !release['assets'].some(
      (asset) =>
        asset &&
        typeof asset === "object" &&
        (asset as Record<string, unknown>)['name'] === "cfa-musicas-android.apk",
    )
  ) {
    throw new Error("The latest GitHub release is not a valid CFA Músicas Android release");
  }

  return { version: versionMatch[1] ?? '', url: htmlUrl };
}

export function isAndroidVersionNewer(candidate: string, current: string): boolean {
  const parseVersion = (version: string) => {
    if (!/^\d+(?:\.\d+){0,2}$/.test(version)) {
      throw new Error(`Invalid Android version: ${version}`);
    }

    const parts = version.split(".").map(Number);
    if (parts.some((part) => !Number.isSafeInteger(part))) {
      throw new Error(`Invalid Android version: ${version}`);
    }

    return parts;
  };

  const candidateParts = parseVersion(candidate);
  const currentParts = parseVersion(current);

  for (let index = 0; index < 3; index += 1) {
    const candidatePart = candidateParts[index] ?? 0;
    const currentPart = currentParts[index] ?? 0;
    if (candidatePart !== currentPart) return candidatePart > currentPart;
  }

  return false;
}
