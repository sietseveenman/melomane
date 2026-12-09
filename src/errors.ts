import { ApiError } from "@/api";

/** A user-facing message for an error from the API client. */
export function describeError(e: unknown, serverUrl?: string): string {
  if (!(e instanceof ApiError)) return e instanceof Error ? e.message : String(e);
  if (e.isAuthError) return "Wrong username or password.";
  if (e.kind === "network") {
    if (location.protocol === "https:" && serverUrl && /^http:/i.test(serverUrl)) {
      return "This page is served over HTTPS, so the browser blocks an http:// server. Use https://.";
    }
    return "Can't reach the server. Check the address.";
  }
  if (e.kind === "subsonic" && e.code === 70) return "Not found.";
  return `${e.message} (${e.kind}${e.code === undefined ? "" : ` ${e.code}`})`;
}
