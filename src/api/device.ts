// Device identity in the client name (`c`), so the play queue's `changedBy` tells which
// device saved it: "melomane/ab12cd34 (Android · Chrome)".

export const APP_NAME = "melomane";

/** A readable label from the user agent: "Android · Chrome", "Mac · Safari". */
export function deviceLabel(userAgent: string): string {
  const ua = userAgent;
  const platform = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /Mac OS X|Macintosh/.test(ua)
            ? "Mac"
            : /CrOS/.test(ua)
              ? "ChromeOS"
              : /Linux/.test(ua)
                ? "Linux"
                : "";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Firefox\/|FxiOS/.test(ua)
      ? "Firefox"
      : /Chrome\/|CriOS/.test(ua)
        ? "Chrome"
        : /Safari\//.test(ua)
          ? "Safari"
          : "";
  return [platform, browser].filter(Boolean).join(" · ") || "Browser";
}

export function clientName(deviceId: string, label?: string): string {
  return label ? `${APP_NAME}/${deviceId} (${label})` : `${APP_NAME}/${deviceId}`;
}

/** Who saved a play queue: this app on some device, or another Subsonic client. */
export function parseClientName(name: string): { deviceId?: string; label: string } {
  const m = new RegExp(`^${APP_NAME}/([\\w-]+)(?: \\((.+)\\))?$`).exec(name);
  if (!m) return { label: name || "another app" };
  return { deviceId: m[1], label: m[2] ?? "another device" };
}
