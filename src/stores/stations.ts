// The server's radio stations: the list, and changing it, which only admins can. They're shared by
// everyone on the server, and can be edited elsewhere too (Navidrome's own UI).

import { ApiError, ErrorCode, type Id, type RadioStation, type RadioStationInput } from "@/api";
import { invalidate, peekCached, setCached } from "@/composables/useApi";
import { describeError } from "@/errors";
import { useRadio } from "./radio";
import { notAdmin } from "./role";
import { useSession } from "./session";

/** The list's cache key (useApi). */
export const STATIONS = "radio:stations";

const { client } = useSession();
const radio = useRadio();

/** Look for changes made elsewhere. The list we have stays on screen meanwhile. */
export async function refreshStations() {
  const before = peekCached<RadioStation[]>(STATIONS);
  if (!before || !client.value) return;
  try {
    const list = await client.value.getRadioStations();
    if (JSON.stringify(list) !== JSON.stringify(before)) setCached(STATIONS, list);
  } catch {
    // Not now: the list we have will do.
  }
}

/** Make a change and load the list again; rejects with a message to show when it's refused. */
async function change(call: (c: NonNullable<typeof client.value>) => Promise<void>) {
  const c = client.value;
  if (!c) throw new Error("Not logged in.");
  try {
    await call(c);
  } catch (e) {
    throw new Error(whyRefused(e), { cause: e });
  }
  try {
    const list = await c.getRadioStations();
    setCached(STATIONS, list);
    return list;
  } catch {
    invalidate(STATIONS); // it's done, only not on screen yet
    return [];
  }
}

function whyRefused(e: unknown) {
  if (e instanceof ApiError) {
    if (e.kind === "network") return "Can't reach your server. Try again later.";
    if (e.kind === "subsonic" && e.code === ErrorCode.NotAuthorized) {
      notAdmin();
      return "Only admins can change the stations.";
    }
    if (e.kind === "subsonic" && e.code === ErrorCode.NotFound) {
      return "This station no longer exists.";
    }
  }
  return describeError(e);
}

/** Add a station, or replace the details of `id`. A new one gets tuned in, unless the radio's on. */
export async function saveStation(input: RadioStationInput, id?: Id) {
  if (id !== undefined) {
    await change((c) => c.updateRadioStation(id, input));
    return;
  }
  const known = new Set(peekCached<RadioStation[]>(STATIONS)?.map((s) => s.id));
  const list = await change((c) => c.createRadioStation(input));
  const added = list.find((s) => !known.has(s.id) && s.name === input.name);
  if (added && !radio.on.value) radio.dial(added);
}

export async function deleteStation(id: Id) {
  await change(async (c) => {
    await c.deleteRadioStation(id);
    // Off before the new list arrives, which then tunes in to another one.
    if (radio.station.value?.id === id) radio.powered.value = false;
  });
}
