import { describe, expect, it } from "vitest";

import {
  isAndroidVersionNewer,
  parseAndroidRelease,
  parseLatestAndroidRelease,
} from "@/lib/android-updates";

describe("Android release updates", () => {
  it("accepts a published release only when its APK is attached", () => {
    expect(
      parseAndroidRelease({
        tag_name: "android-v1.2.0",
        html_url: "https://github.com/isaacte777/CFA_MUSICAS/releases/tag/android-v1.2.0",
        draft: false,
        prerelease: false,
        assets: [{ name: "cfa-musicas-android.apk" }],
      }),
    ).toEqual({
      version: "1.2.0",
      url: "https://github.com/isaacte777/CFA_MUSICAS/releases/tag/android-v1.2.0",
    });
  });

  it("rejects releases without the expected APK asset", () => {
    expect(() =>
      parseAndroidRelease({
        tag_name: "android-v1.2.0",
        html_url: "https://github.com/isaacte777/CFA_MUSICAS/releases/tag/android-v1.2.0",
        draft: false,
        prerelease: false,
        assets: [],
      }),
    ).toThrow("not a valid CFA Músicas Android release");
  });

  it("finds Android releases among other repository releases", () => {
    expect(
      parseLatestAndroidRelease([
        {
          tag_name: "website-v2",
          draft: false,
          prerelease: false,
        },
        {
          tag_name: "android-v1.2.0",
          html_url: "https://github.com/isaacte777/CFA_MUSICAS/releases/tag/android-v1.2.0",
          draft: false,
          prerelease: false,
          assets: [{ name: "cfa-musicas-android.apk" }],
        },
      ]),
    ).toEqual({
      version: "1.2.0",
      url: "https://github.com/isaacte777/CFA_MUSICAS/releases/tag/android-v1.2.0",
    });
    expect(parseLatestAndroidRelease([])).toBeNull();
  });

  it("compares Android version segments numerically", () => {
    expect(isAndroidVersionNewer("1.10.0", "1.9.9")).toBe(true);
    expect(isAndroidVersionNewer("1.0.1", "1.0")).toBe(true);
    expect(isAndroidVersionNewer("1.0.0", "1")).toBe(false);
  });
});
