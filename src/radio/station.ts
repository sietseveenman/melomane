// What an admin fills in for a station: tidying it up, what's wrong with it, and what a test of
// it says. Without Vue; the form is src/components/StationForm.vue.

import type { RadioStationInput } from "@/api";
import type { RadioState } from "./radio";

/** Without spaces around it, and with https:// before an address that has no scheme. */
export function tidyStation({
  name,
  streamUrl,
  homePageUrl,
}: RadioStationInput): RadioStationInput {
  return { name: name.trim(), streamUrl: tidyUrl(streamUrl), homePageUrl: tidyUrl(homePageUrl) };
}

function tidyUrl(text: string) {
  const url = text.trim();
  return !url || /^[a-z][a-z0-9+.-]*:\/\//i.test(url) ? url : `https://${url}`;
}

function isWebAddress(url: string) {
  try {
    return /^https?:$/.test(new URL(url).protocol);
  } catch {
    return false;
  }
}

export interface StationProblem {
  field: keyof RadioStationInput;
  message: string;
}

/** What's wrong with a stream's address, or undefined. */
export function checkStreamUrl(url: string): string | undefined {
  if (!url) return "Enter the stream's address.";
  if (!isWebAddress(url)) return "The stream needs a web address: https://…";
  if (/\.(pls|m3u)([?#]|$)/i.test(url)) {
    return "That's a playlist file. Open it in a text editor and use the address inside.";
  }
}

/** The first thing wrong with a tidied station; `taken` are the names of the other ones. */
export function checkStation(
  { name, streamUrl, homePageUrl }: RadioStationInput,
  taken: readonly string[],
): StationProblem | undefined {
  if (!name) return { field: "name", message: "Give the station a name." };
  // Navidrome keeps names unique, and answers a second one with a database error.
  if (taken.includes(name)) {
    return { field: "name", message: "There's already a station with this name." };
  }
  const stream = checkStreamUrl(streamUrl);
  if (stream) return { field: "streamUrl", message: stream };
  if (homePageUrl && !isWebAddress(homePageUrl)) {
    return { field: "homePageUrl", message: "The homepage needs a web address: https://…" };
  }
}

/** What a test says so far. `readable`: this browser can read playing audio at all. */
export function testResult(
  { status, plain, error }: Pick<RadioState<unknown>, "status" | "plain" | "error">,
  readable: boolean,
): string | undefined {
  switch (status) {
    case "off":
      return undefined;
    case "connecting":
      return "Looking for a signal…";
    case "live":
      if (plain) {
        const without = readable ? "equaliser and visualizer" : "equaliser";
        return `It plays, but without ${without}: the station doesn't let apps read its sound.`;
      }
      return readable ? "It plays, with equaliser and visualizer." : "It plays, with equaliser.";
    case "retrying":
      return "The signal dropped. Trying again…";
    case "error":
      return error;
  }
}
